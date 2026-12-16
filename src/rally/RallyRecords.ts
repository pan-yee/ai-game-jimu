export type RallyResult = {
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
    count(r.score, 10000)
  );
}

// Version 1 identifies this course. A link is a friendly target, never a local record.
export function challengeHash(r: RallyResult): string {
  if (!validResult(r)) return '';
  return '#rally=1-' + [r.route, r.seconds, r.bricks, r.hits, r.score].join('-');
}

export function parseChallenge(hash: string): RallyResult | null {
  if (typeof hash !== 'string' || hash.length > 64) return null;
  const match = /^#?rally=1-([SW]{3})-(\d{2,3}(?:\.\d{1,16})?)-(\d{1,3})-(\d{1,2})-(\d{1,5})$/.exec(hash);
  if (!match) return null;
  const [, route, seconds, bricks, hits, score] = match;
  const result = { route, seconds: +seconds, bricks: +bricks, hits: +hits, score: +score };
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

export class RallyRecords {
  private readonly key: string;
  private readonly book: Book;
  private active = false;
  private choices = '---';

  constructor(private readonly variant: Variant, private readonly store?: RecordStore) {
    this.key = 'block_squad_rally_v1_' + variant;
    this.book = readBook(this.key, store);
  }

  get best(): RallyResult | null {
    return this.book.best && { ...this.book.best };
  }
  get last(): RallyResult | null {
    return this.book.last && { ...this.book.last };
  }
  get playedRoutes(): string[] {
    return [...this.book.playedRoutes];
  }

  get stats() {
    const { starts, finishes, firstRoute, secondRoute, secondWithin180s } = this.book;
    // A restart may leave a partial route. Compare only gates actually reached in both runs.
    const shared = [0, 1, 2].filter((i) => firstRoute[i] !== '-' && secondRoute[i] !== '-');
    const secondChangedRoute = shared.length
      ? shared.some((i) => firstRoute[i] !== secondRoute[i])
      : null;
    return {
      starts,
      finishes,
      firstAssembly: firstRoute[0] !== '-',
      secondWithin180s,
      secondChangedRoute,
    };
  }

  start(): void {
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
    if (!this.active || !validResult(result)) return { newBest: false, changedRoute: false };
    this.active = false;
    const b = this.book;
    const { seconds, bricks, hits, score, route } = result;
    this.recordRoute(route);
    const changedRoute = b.last
      ? b.last.route !== route
      : b.starts === 2 && this.stats.secondChangedRoute === true;
    const newBest =
      !b.best || score > b.best.score || (score === b.best.score && seconds < b.best.seconds);
    b.finishes++;
    b.last = { seconds, bricks, hits, score, route };
    if (newBest) b.best = b.last;
    if (!b.playedRoutes.includes(route)) b.playedRoutes.push(route);
    this.report('finish', { result: this.last, changedRoute, newBest });
    return { newBest, changedRoute };
  }

  private recordRoute(route: string): void {
    if (this.book.starts === 1) this.book.firstRoute = route;
    if (this.book.starts === 2) this.book.secondRoute = route;
  }

  private report(event: 'start' | 'choose' | 'finish', data: Record<string, unknown> = {}): void {
    try {
      (this.store ?? localStorage).setItem(this.key, JSON.stringify(this.book));
    } catch {
      // Keep the in-memory book when quota is exhausted or storage is unavailable.
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent('rally-metric', {
          detail: { event, variant: this.variant, stats: this.stats, ...data },
        }),
      );
    }
  }
}
