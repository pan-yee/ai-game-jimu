import { challengeHash, parseChallenge, type RallyResult } from './RallyRecords';
import { GATES, LENGTH, type RallyRun } from './RallyRun';

export type GhostFrame = {
  x: number;
  d: number;
  air: number;
  yaw: number;
  route: string;
  hits: number;
};

type Sample = GhostFrame & { ms: number };
type Replay = { result: RallyResult; frames: Sample[] };
type Store = Pick<Storage, 'getItem' | 'setItem'>;

const origin = (): Sample => ({ ms: 0, x: 0, d: 0, air: 0, yaw: 0, route: '', hits: 0 });
const rank = (a: RallyResult, b: RallyResult) => a.seconds - b.seconds || b.score - a.score;
const copy = (r: RallyResult): RallyResult => ({ ...r, build: { ...r.build! } });
const round = (n: number) => Math.round(n * 1000) / 1000;
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const sampleMs = 50;
const localGap = 1000;
// The challenge format admits at most 180 seconds, plus three changes of
// equipment, two non-fatal impacts and the endpoints.
const maxFrames = 180_000 / sampleMs + 7;

function validTrace(frames: Sample[], result: RallyResult, maxGap: number): boolean {
  if (!Array.isArray(frames) || frames.length < 2 || frames.length > maxFrames) return false;
  const start = frames[0],
    end = frames[frames.length - 1];
  if (
    !start ||
    start.ms !== 0 ||
    start.d !== 0 ||
    start.x !== 0 ||
    start.yaw !== 0 ||
    start.air !== 0 ||
    start.route !== '' ||
    start.hits !== 0
  )
    return false;
  if (
    !end ||
    end.d !== LENGTH ||
    end.route !== result.route ||
    end.hits !== result.hits ||
    end.air !== 0 ||
    Math.abs(end.ms - result.seconds * 1000) > 5.001
  )
    return false;
  for (let i = 1; i < frames.length; i++) {
    const s = frames[i],
      p = frames[i - 1];
    if (!s || !Number.isSafeInteger(s.ms) || s.ms <= p.ms || s.ms - p.ms > maxGap) return false;
    // Leave room for timestamp and position rounding while rejecting jumps
    // faster than any boost on the fastest course.
    if (
      ![s.d, s.x, s.air, s.yaw].every(Number.isFinite) ||
      Math.abs(s.x) > 255 / 32 ||
      s.d < p.d ||
      s.d - p.d > 0.025 * (s.ms - p.ms) + 0.35 ||
      s.air < 0 ||
      s.air > 3.9 ||
      Math.abs(s.yaw) > 1 ||
      !Number.isInteger(s.hits) ||
      s.hits < p.hits ||
      s.hits > 2 ||
      typeof s.route !== 'string' ||
      !result.route.startsWith(s.route) ||
      !s.route.startsWith(p.route)
    )
      return false;
    const stage = s.route.length;
    // Shared coordinates are rounded to the nearest 1/16 metre.
    if (s.d < (GATES[stage - 1] ?? 0) - 1 / 32 || s.d > (GATES[stage] ?? LENGTH) + 1 / 32) return false;
  }
  return true;
}

function lookup(frames: Sample[], seconds: number, time: number): GhostFrame | null {
  if (!Number.isFinite(time) || time < 0) return null;
  const ms = Math.round(time * 1000);
  let lo = 0,
    hi = frames.length - 1;
  if (ms > frames[hi].ms && time > seconds) return null;
  if (ms >= frames[hi].ms || time >= seconds) lo = hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (frames[mid].ms <= ms) lo = mid;
    else hi = mid;
  }
  const a = frames[lo],
    b = frames[hi];
  const u = hi === lo ? 0 : (ms - a.ms) / (b.ms - a.ms);
  return {
    x: lerp(a.x, b.x, u),
    d: lerp(a.d, b.d, u),
    air: lerp(a.air, b.air, u),
    yaw: lerp(a.yaw, b.yaw, u),
    route: a.route,
    hits: a.hits,
  };
}

export class TimeTrial {
  private readonly key: string;
  private times: RallyResult[] = [];
  private ghost: Sample[] = [];
  private active?: { run?: RallyRun; frames: Sample[] };
  private recent?: Replay;

  constructor(
    private readonly course: number,
    private readonly store?: Store,
  ) {
    this.key = 'block_squad_trial_v1_' + course;
    try {
      const raw = (store ?? localStorage).getItem(this.key);
      if (!raw || raw.length > 512_000) return;
      const { board, ghost } = JSON.parse(raw);
      if (!Array.isArray(board) || !board.length || board.length > 5) return;
      const times: RallyResult[] = [];
      for (const code of board) {
        const r = parseChallenge(code);
        if (
          !r?.build ||
          r.build.course !== course ||
          r.hits > 2 ||
          (times.length && rank(times[times.length - 1], r) > 0) ||
          times.some((t) => challengeHash(t) === challengeHash(r))
        )
          return;
        times.push(r);
      }
      if (!validTrace(ghost, times[0], localGap)) return;
      this.times = times;
      this.ghost = ghost;
    } catch {
      // Storage is optional. A partial or invalid snapshot never creates a rival.
    }
  }

  get fastest(): RallyResult | null {
    return this.times.length ? copy(this.times[0]) : null;
  }

  get board(): RallyResult[] {
    return this.times.map(copy);
  }

  begin(): void {
    this.recent = undefined;
    this.active = { frames: [origin()] };
  }

  record(run: RallyRun): void {
    const attempt = this.active;
    if (!attempt) return;
    if (
      run.automatic ||
      !run.build ||
      run.build.course !== this.course ||
      run.crashed ||
      (attempt.run && attempt.run !== run)
    ) {
      this.active = undefined;
      return;
    }
    attempt.run = run;
    const frames = attempt.frames;
    const prev = frames[frames.length - 1];
    const ms = Math.round(run.time * 1000);
    if (ms < prev.ms || ms - prev.ms > localGap || frames.length >= maxFrames) {
      this.active = undefined;
      return;
    }
    const { x, d, air, yaw, route, hits } = run;
    // A gate stop does not advance the race clock. Preserve state transitions
    // even if the last simulation step was shorter than a millisecond.
    if (ms - prev.ms < sampleMs && !run.finished && route === prev.route && hits === prev.hits) return;
    if (ms === prev.ms) frames.pop();
    frames.push({ ms, x: round(x), d: round(d), air: round(air), yaw: round(yaw), route, hits });
  }

  ghostAt(time: number): GhostFrame | null {
    return this.times.length ? lookup(this.ghost, this.times[0].seconds, time) : null;
  }

  finish(run: RallyRun): boolean {
    this.record(run);
    const attempt = this.active;
    this.active = undefined;
    if (!attempt || !run.finished) return false;
    const { frames } = attempt;
    const result = run.result;
    const code = challengeHash(result);
    if (!code || !validTrace(frames, result, localGap)) return false;
    this.recent = { result, frames };
    if (this.times.some((t) => challengeHash(t) === code)) return false;
    const times = [...this.times, result].sort(rank).slice(0, 5);
    if (!times.includes(result)) return false;
    const best = times[0] === result;
    this.times = times;
    if (best) this.ghost = frames;
    try {
      (this.store ?? localStorage).setItem(
        this.key,
        JSON.stringify({
          board: times.map(challengeHash),
          ghost: this.ghost,
        }),
      );
    } catch {
      // Keep both the leaderboard and its matching ghost in memory.
    }
    return best;
  }

  exportReplay(): string {
    return this.recent ? encodeReplay(this.recent) : '';
  }

  exportFastest(): string {
    const result = this.fastest;
    return result ? encodeReplay({ result, frames: this.ghost }) : '';
  }
}

// URL replay v1. A sample occupies two 24-bit words (eight URL-safe characters).
// A version byte and a checksum bound to the challenge leave room for 136 samples.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const limit = 136;
function word(value: number) {
  return (
    alphabet[(value >>> 18) & 63] +
    alphabet[(value >>> 12) & 63] +
    alphabet[(value >>> 6) & 63] +
    alphabet[value & 63]
  );
}
function unpack(code: string, start: number) {
  let n = 0;
  for (let i = start; i < start + 4; i++) n = n * 64 + alphabet.indexOf(code[i]);
  return n;
}
// Detect accidental truncation and mismatched results. This is not a signature.
function checksum(data: string) {
  let n = 2166136261;
  for (let i = 0; i < data.length; i++) n = Math.imul(n ^ data.charCodeAt(i), 16777619);
  return word(n >>> 24).slice(2) + word(n);
}

function encodeReplay({ frames, result }: Replay): string {
  // Round to centiseconds before simplification, merging coincident end frames.
  const points = [origin()];
  for (const s of frames.slice(1)) {
    const ms = s.d === LENGTH ? Math.round(result.seconds * 100) * 10 : Math.round(s.ms / 10) * 10;
    if (ms === points[points.length - 1].ms) points.pop();
    points.push({ ...s, ms });
  }
  const keep = [0];
  for (let i = 1; i < points.length; i++) {
    const p = points[keep[keep.length - 1]],
      s = points[i];
    if (s.ms - p.ms >= 4000 || p.route !== s.route || p.hits !== s.hits || i === points.length - 1)
      keep.push(i);
  }
  // Spend the remaining budget on real samples with the largest interpolation error.
  while (keep.length <= limit) {
    let error = 0.03,
      at = 0,
      insert = 0;
    for (let i = 1; i < keep.length; i++) {
      const a = points[keep[i - 1]],
        b = points[keep[i]];
      for (let j = keep[i - 1] + 1; j < keep[i]; j++) {
        const s = points[j],
          u = (s.ms - a.ms) / (b.ms - a.ms);
        const e = Math.max(
          Math.abs(s.x - lerp(a.x, b.x, u)),
          Math.abs(s.d - lerp(a.d, b.d, u)),
          Math.abs(s.air - lerp(a.air, b.air, u)),
          Math.abs(s.yaw - lerp(a.yaw, b.yaw, u)) * 0.65,
        );
        if (e > error) {
          error = e;
          at = j;
          insert = i;
        }
      }
    }
    if (!at) break;
    keep.splice(insert, 0, at);
  }
  let body = 'A',
    ms = 0;
  for (const index of keep.slice(1)) {
    const s = points[index];
    // dt(9), distance(13), installed parts(2) | x(9), height(7), steering(6), damage(2).
    body += word((((s.ms - ms) / 10) << 15) | (Math.round(s.d * 16) << 2) | s.route.length);
    body += word(
      ((Math.round(s.x * 32) + 256) << 15) |
        (Math.round(s.air * 32) << 8) |
        ((Math.round(s.yaw * 31) + 31) << 2) |
        s.hits,
    );
    ms = s.ms;
  }
  return body + checksum(challengeHash(result) + body);
}

export function readReplay(
  code: string,
  result: RallyResult,
): ((time: number) => GhostFrame | null) | null {
  if (
    typeof code !== 'string' ||
    code.length < 15 ||
    code.length > limit * 8 + 7 ||
    code.length % 8 !== 7 ||
    !/^A[A-Za-z0-9_-]+$/.test(code) ||
    !result?.build
  )
    return null;
  const key = challengeHash(result);
  const body = code.slice(0, -6);
  if (!key || checksum(key + body) !== code.slice(-6)) return null;
  const frames = [origin()];
  let ms = 0;
  for (let i = 1; i < body.length; i += 8) {
    const a = unpack(body, i),
      b = unpack(body, i + 4);
    ms += (a >>> 15) * 10;
    frames.push({
      ms,
      d: ((a >>> 2) & 8191) / 16,
      route: result.route.slice(0, a & 3),
      x: ((b >>> 15) - 256) / 32,
      air: ((b >>> 8) & 127) / 32,
      yaw: (((b >>> 2) & 63) - 31) / 31,
      hits: b & 3,
    });
  }
  const seconds = result.seconds;
  if (ms !== Math.round(seconds * 1000) || !validTrace(frames, result, 5110)) return null;
  return (time) => lookup(frames, seconds, time);
}
