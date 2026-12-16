import { Playtest } from './Playtest';
import { Build, validBuild } from './Workshop';
export type RallyResult = {
  build?: Build;
  seconds: number;
  bricks: number;
  hits: number;
  score: number;
  route: string;
};

type Variant = 'manual' | 'auto';
type Book = {
  best: RallyResult | null;
  last: RallyResult | null;
  playedRoutes: string[];
  starts: number;
  finishes: number;
  firstStartedAt: number;
  secondWithin180s: boolean | null;
  firstRoute: string;
  secondRoute: string;
};

function count(value: number, max: number): boolean {
  return Number.isSafeInteger(value) && value >= 0 && value <= max;
}

function validResult(value: unknown): value is RallyResult {
  if (!value || typeof value !== 'object') return false;
  const r = value as RallyResult;
  return (
    typeof r.route === 'string' &&
    /^[SW]{3}$/.test(r.route) &&
    Number.isFinite(r.seconds) &&
    r.seconds >= 10 &&
    r.seconds <= 180 &&
    count(r.bricks, 300) &&
    count(r.hits, 50) &&
    count(r.score, 10000) &&
    (r.build === undefined || validBuild(r.build))
  );
}

// v1 carries the original island rules. v2 adds a course and a bounded cosmetic design.
export function challengeHash(r: RallyResult): string {
  if (!validResult(r)) return '';
  const prefix = r.build ? '2-' + r.build.course + '-' + r.build.design + '-' : '1-';
  return '#rally=' + prefix + [r.route, r.seconds, r.bricks, r.hits, r.score].join('-');
}

export function parseChallenge(hash: string): RallyResult | null {
  if (typeof hash !== 'string' || hash.length > 64) return null;
  const match =
    /^#?rally=(?:1-|2-([0-2])-([0-3]{16})-)([SW]{3})-(\d{2,3}(?:\.\d{1,16})?)-(\d{1,3})-(\d{1,2})-(\d{1,5})$/.exec(
      hash,
    );
  if (!match) return null;
  const [, course, design, route, seconds, bricks, hits, score] = match;
  const result = {
    ...(design ? { build: { course: +course, design } } : {}),
    route,
    seconds: +seconds,
    bricks: +bricks,
    hits: +hits,
    score: +score,
  };
  // Accept only the canonical representation, including the allowed numeric bounds.
  return challengeHash(result) === (hash.startsWith('#') ? hash : '#' + hash) ? result : null;
}

type RecordStore = Pick<Storage, 'getItem' | 'setItem'>;
function readBook(key: string, store?: RecordStore): Book {
  try {
    const b: Book = JSON.parse((store ?? localStorage).getItem(key) || 'null');
    if (
      b &&
      count(b.starts, Number.MAX_SAFE_INTEGER) &&
      count(b.finishes, b.starts) &&
      count(b.firstStartedAt, Number.MAX_SAFE_INTEGER) &&
      (typeof b.secondWithin180s === 'boolean' || b.secondWithin180s === null) &&
      [b.firstRoute, b.secondRoute].every((r) => typeof r === 'string' && /^[SW-]{3}$/.test(r)) &&
      Array.isArray(b.playedRoutes) &&
      b.playedRoutes.length <= 8 &&
      b.playedRoutes.every((r) => typeof r === 'string' && /^[SW]{3}$/.test(r)) &&
      (b.best === null || validResult(b.best)) &&
      (b.last === null || validResult(b.last))
    ) {
      return b;
    }
  } catch {
    // The storage API can be disabled by an embedded browser.
  }
  return {
    best: null,
    last: null,
    playedRoutes: [],
    starts: 0,
    finishes: 0,
    firstStartedAt: 0,
    secondWithin180s: null,
    firstRoute: '---',
    secondRoute: '---',
  };
}

function snapshot(result: RallyResult | null) {
  return result && { ...result, ...(result.build ? { build: { ...result.build } } : {}) };
}

export class RallyRecords {
  private readonly key: string;
  private readonly book: Book;
  private active = false;
  readonly playtest?: Playtest;
  private choices = '---';

  constructor(
    private readonly variant: Variant,
    private readonly store?: RecordStore,
    readonly course?: number,
  ) {
    this.key =
      course === undefined
        ? 'block_squad_rally_v1_' + variant
        : 'block_squad_rally_v2_' + course + '_' + variant;
    this.book = readBook(this.key, store);
    if (course !== undefined && variant === 'manual') this.playtest = new Playtest(store);
  }

  get best(): RallyResult | null {
    return snapshot(this.book.best);
  }
  get last(): RallyResult | null {
    return snapshot(this.book.last);
  }
  get playedRoutes(): string[] {
    return [...this.book.playedRoutes];
  }

  get stats() {
    const { starts, finishes, firstRoute, secondRoute, secondWithin180s } = this.book;
    // A restart may leave a partial route. Compare only gates actually reached in both runs.
    const shared = [0, 1, 2].filter((i) => firstRoute[i] !== '-' && secondRoute[i] !== '-');
    const secondChangedRoute = shared.length ? shared.some((i) => firstRoute[i] !== secondRoute[i]) : null;
    return {
      starts,
      finishes,
      firstAssembly: firstRoute[0] !== '-',
      secondWithin180s,
      secondChangedRoute,
    };
  }

  start(challenge = false): void {
    this.playtest?.start(challenge);
    const b = this.book;
    this.active = true;
    this.choices = '---';
    b.starts++;
    if (b.starts === 1) b.firstStartedAt = Date.now();
    if (b.starts === 2) {
      const elapsed = Date.now() - b.firstStartedAt;
      b.secondWithin180s = elapsed >= 0 && elapsed <= 180_000;
    }
    this.report('start');
  }

  choose(part: 'spring' | 'wide', index: number): void {
    if (!this.active || !count(index, 2) || this.choices[index] !== '-') return;
    const token = part === 'spring' ? 'S' : 'W';
    this.choices = this.choices.slice(0, index) + token + this.choices.slice(index + 1);
    this.recordRoute(this.choices);
    this.report('choose', { part, index });
  }

  finish(result: RallyResult): { newBest: boolean; changedRoute: boolean } {
    if (!this.active || !validResult(result) || result.build?.course !== this.course)
      return { newBest: false, changedRoute: false };
    this.active = false;
    const b = this.book;
    const { seconds, bricks, hits, score, route } = result;
    this.recordRoute(route);
    const changedRoute = b.last
      ? b.last.route !== route
      : b.starts === 2 && this.stats.secondChangedRoute === true;
    const newBest = !b.best || score > b.best.score || (score === b.best.score && seconds < b.best.seconds);
    b.finishes++;
    this.playtest?.settle(true, seconds);
    b.last = {
      seconds,
      bricks,
      hits,
      score,
      route,
      ...(result.build ? { build: { ...result.build } } : {}),
    };
    if (newBest) b.best = b.last;
    if (!b.playedRoutes.includes(route)) b.playedRoutes.push(route);
    this.report('finish', { result: this.last, changedRoute, newBest });
    return { newBest, changedRoute };
  }

  crash(distance: number, seconds: number) {
    if (!this.active) return;
    this.active = false;
    this.playtest?.settle(false, seconds);
    this.report('crash', { distance: Math.floor(distance) });
  }

  private recordRoute(route: string): void {
    if (this.book.starts === 1) this.book.firstRoute = route;
    if (this.book.starts === 2) this.book.secondRoute = route;
  }

  private report(event: 'start' | 'choose' | 'finish' | 'crash', data: Record<string, unknown> = {}): void {
    try {
      (this.store ?? localStorage).setItem(this.key, JSON.stringify(this.book));
    } catch {
      // Keep the in-memory book when quota is exhausted or storage is unavailable.
    }
    if (
      typeof window !== 'undefined' &&
      typeof window.dispatchEvent === 'function' &&
      typeof CustomEvent === 'function'
    ) {
      window.dispatchEvent(
        new CustomEvent('rally-metric', {
          detail: { event, course: this.course, variant: this.variant, stats: this.stats, ...data },
        }),
      );
    }
  }
}
