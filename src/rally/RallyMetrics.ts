// No network transport. The caller supplies active driving time only.
type Store = Pick<Storage, 'getItem' | 'setItem'>;
type Kind = 'race' | 'tour' | 'friend' | 'weekly' | 'endless';
type Retry = 'restart' | 'replay' | 'other';
const key = 'block_squad_metrics_v3';
const windowMs = 180_000;
const day = (ms: number) => {
  const d = new Date(ms);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
};

function randomId() {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function stage() {
  return { starts: 0, cleared: 0, unmet: 0, crashed: 0, restarted: 0, quit: 0, gates: 0, missed: 0 };
}
function empty(id: string) {
  return {
    version: 3,
    id,
    revision: 0,
    firstAt: 0,
    firstDay: 0,
    dayMask: 0,
    observedDay: 0,
    quickReady: false,
    firstFinish: null as boolean | null,
    firstGate: null as boolean | null,
    quick: null as Retry | null,
    secondAfterSec: null as number | null,
    starts: 0,
    finished: 0,
    crashed: 0,
    quit: 0,
    restarted: 0,
    replays: 0,
    modes: { race: 0, tour: 0, friend: 0, weekly: 0, endless: 0 },
    activeMs: 0,
    dailyMs: Array<number>(8).fill(0),
    shares: 0,
    // null when idle, -1 for a run without a tour stage.
    running: null as number | null,
    tour: {} as Record<number, ReturnType<typeof stage>>,
  };
}
type Stats = ReturnType<typeof empty>;

const count = (n: number, max = 100_000_000) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const struct = (x: unknown) => !!x && typeof x === 'object' && !Array.isArray(x);
const shape = (x: object, sample: object) =>
  struct(x) &&
  Object.keys(x).length === Object.keys(sample).length &&
  Object.keys(sample).every((k) => Object.prototype.hasOwnProperty.call(x, k));
const sum = (values: number[]) => values.reduce((s, n) => s + n, 0);

// Both the local reader and the offline study tool check the same allow-list.
export function isMetricsSnapshot(value: unknown): value is Stats {
  const v = value as Stats;
  const schema = empty('');
  if (
    !shape(v, schema) ||
    v.version !== 3 ||
    typeof v.id !== 'string' ||
    !/^[0-9a-f]{32}$/.test(v.id) ||
    !count(v.revision, Number.MAX_SAFE_INTEGER) ||
    !count(v.firstAt, 8.64e15) ||
    !count(v.firstDay) ||
    !count(v.observedDay) ||
    v.observedDay < v.firstDay ||
    !count(v.dayMask, 255) ||
    typeof v.quickReady !== 'boolean' ||
    ![v.firstFinish, v.firstGate].every((b) => b === null || typeof b === 'boolean') ||
    ![null, 'restart', 'replay', 'other'].includes(v.quick) ||
    (v.quick === null
      ? v.secondAfterSec !== null
      : v.secondAfterSec === null || !count(v.secondAfterSec, 180)) ||
    !shape(v.modes, schema.modes) ||
    !struct(v.tour) ||
    ![
      v.starts,
      v.finished,
      v.crashed,
      v.restarted,
      v.quit,
      v.replays,
      v.shares,
      ...Object.values(v.modes),
    ].every((n) => count(n)) ||
    !Array.isArray(v.dailyMs) ||
    v.dailyMs.length !== 8 ||
    !count(v.activeMs, 1e12) ||
    !v.dailyMs.every((n) => count(n, v.activeMs)) ||
    sum(v.dailyMs) > v.activeMs
  )
    return false;
  if (v.running !== null && v.running !== -1 && !count(v.running, 999)) return false;
  const settled = v.finished + v.crashed;
  const closed = settled + v.quit + v.restarted;
  if (
    sum(Object.values(v.modes)) !== v.starts ||
    closed + Number(v.running !== null) !== v.starts ||
    v.replays > settled ||
    v.replays + v.restarted >= Math.max(v.starts, 1) ||
    (closed === 0) !== (v.firstFinish === null) ||
    (v.firstFinish && !v.finished) ||
    (v.starts === 0) !== !(v.dayMask & 1) ||
    (v.quick !== null && v.starts < 2) ||
    (v.quick === 'restart' && !v.restarted) ||
    (v.quick === 'replay' && !v.replays)
  )
    return false;
  let starts = 0;
  for (const [id, s] of Object.entries(v.tour)) {
    if (
      !/^(0|[1-9]\d{0,2})$/.test(id) ||
      !shape(s, stage()) ||
      !Object.values(s).every((n) => count(n)) ||
      s.missed > s.gates ||
      !s.starts ||
      s.cleared + s.unmet + s.crashed + s.quit + s.restarted + Number(v.running === Number(id)) !== s.starts
    )
      return false;
    starts += s.starts;
  }
  return starts <= v.modes.tour && (v.running === null || v.running === -1 || !!v.tour[v.running]);
}

export class RallyMetrics {
  private v: Stats;
  private store?: Store;
  private now: () => number;
  private resultAt?: number;
  private unsavedMs = 0;
  private fraction = 0;

  constructor(store?: Store, now: () => number = Date.now) {
    this.store = store;
    this.now = now;
    let data: unknown;
    try {
      data = JSON.parse((store ?? localStorage).getItem(key) || 'null');
    } catch {
      /* storage can be blocked */
    }
    this.v = isMetricsSnapshot(data) ? data : empty(randomId());
    // A previous page closed mid-race. Never count a new page load as pressing retry.
    if (this.v.running !== null) this.abandon();
  }

  private observe() {
    const now = this.now(),
      v = this.v;
    v.observedDay = Math.max(v.firstDay, day(now));
    if (v.starts && now - v.firstAt > windowMs) v.quickReady = true;
  }

  private save() {
    this.observe();
    this.v.revision++;
    this.unsavedMs = 0;
    try {
      (this.store ?? localStorage).setItem(key, JSON.stringify(this.v));
    } catch {
      /* continue playing in memory */
    }
  }

  private close(how: 'restarted' | 'quit' | 'crashed' | 'cleared' | 'unmet') {
    const v = this.v;
    if (v.running === null) return;
    const finished = how === 'cleared' || how === 'unmet';
    if (v.starts === 1) v.firstFinish = finished;
    if (v.running >= 0) v.tour[v.running][how]++;
    if (how === 'cleared' || how === 'unmet') v.finished++;
    else v[how]++;
    v.running = null;
  }

  start(kind: Kind, stageId?: number) {
    const now = this.now(),
      today = day(now),
      v = this.v;
    let retry: Retry = 'other';
    if (v.running !== null) {
      this.close('restarted');
      retry = 'restart';
    } else if (this.resultAt !== undefined && now >= this.resultAt && now - this.resultAt <= windowMs) {
      v.replays++;
      retry = 'replay';
    }
    this.resultAt = undefined;
    if (!v.starts) {
      v.firstAt = now;
      v.firstDay = today;
    } else if (v.starts === 1 && now >= v.firstAt && now - v.firstAt <= windowMs) {
      v.quick = retry;
      v.secondAfterSec = Math.floor((now - v.firstAt) / 1000);
    }
    const age = today - v.firstDay;
    if (age >= 0 && age < 8) v.dayMask |= 1 << age;
    v.starts++;
    v.modes[kind]++;
    v.running = -1;
    if (kind === 'tour' && stageId !== undefined && count(stageId, 999)) {
      v.running = stageId;
      (v.tour[stageId] ??= stage()).starts++;
    }
    this.save();
  }

  tick(seconds: number) {
    const v = this.v;
    if (v.running === null || !Number.isFinite(seconds) || seconds <= 0 || seconds > 86400) return;
    // Keep sub-millisecond frame fractions without writing to storage on every frame.
    this.fraction += seconds * 1000;
    const ms = Math.floor(this.fraction + 1e-8);
    if (!ms) return;
    this.fraction -= ms;
    v.activeMs += ms;
    const age = day(this.now()) - v.firstDay;
    if (age >= 0 && age < 8) v.dailyMs[age] += ms;
    this.unsavedMs += ms;
    if (this.unsavedMs >= 5000) this.save();
  }

  gate(passed: boolean) {
    const v = this.v;
    if (v.running === null) return;
    if (v.starts === 1 && v.firstGate === null) v.firstGate = passed;
    else if (v.running < 0) return;
    if (v.running >= 0) {
      const s = v.tour[v.running];
      s.gates++;
      if (!passed) s.missed++;
    }
    this.save();
  }

  finish(finished: boolean, cleared: boolean) {
    if (this.v.running === null) return;
    this.close(!finished ? 'crashed' : cleared ? 'cleared' : 'unmet');
    this.resultAt = this.now();
    this.save();
  }

  abandon() {
    this.resultAt = undefined;
    if (this.v.running === null) return;
    this.close('quit');
    this.save();
  }

  share() {
    if (!this.v.starts) return;
    this.v.shares++;
    this.save();
  }

  get lines(): string[] {
    this.observe();
    const v = this.v;
    const yes = (x: boolean) => (x ? '是' : '否');
    const returned = (n: number) =>
      !v.starts ? '—' : v.dayMask & (1 << n) ? '是' : v.observedDay > v.firstDay + n ? '否' : '待观察';
    const quick = !v.starts ? '—' : v.quick ? '是' : v.quickReady ? '否' : '待观察';
    return [
      '首局冲线 ' +
        (v.firstFinish === null ? '—' : yes(v.firstFinish)) +
        ' · 首门通过 ' +
        (v.firstGate === null ? '—' : yes(v.firstGate)),
      '结算再玩 ' + v.replays + ' · 中途重开 ' + v.restarted + ' · 退出 ' + v.quit,
      '3 分钟再开 ' + quick + ' · 次日 ' + returned(1) + ' · 第 7 日 ' + returned(7),
      '驾驶 ' + Math.floor(v.activeMs / 1000) + ' 秒 · 分享 ' + v.shares + ' · 应战 ' + v.modes.friend,
    ];
  }

  exportJSON() {
    if (this.unsavedMs) this.save();
    else this.observe();
    // Only the first start, rounded down to the second, is needed to order the sample.
    return JSON.stringify({ ...this.v, firstAt: Math.floor(this.v.firstAt / 1000) * 1000 });
  }
}
