import { RallyRun } from './RallyRun';
import { challengeHash, type RallyResult } from './RallyRecords';
import { readDuel } from './RallyBook';
import { freeRide, stages, starsFor, type TourStage } from './TourStages';
import { combinations, dayTask, paintNames } from './Workshop';

export type TourMode = 'tour' | 'weekly' | 'endless';
export const weekOf = (day = dayTask().day) => Math.floor((day + 3) / 7);
export const cupStage = (week: number) => stages[(week * 17 + 11) % stages.length];
export const legStage = (leg: number) => freeRide(stages[(leg * 17 + 2) % stages.length]);
export const chapter = (stage: TourStage) => stage.world + 1 + '-' + ((stage.id % 8) + 1);
// Reject damaged links and accidental mixing of weeks. A local checksum is
// not an authority for competitive scores.
function cupCheck(week: number, body: string) {
  let sum = 2166136261;
  for (const c of week + '.' + cupStage(week).id + '.' + body)
    sum = Math.imul(sum ^ c.charCodeAt(0), 16777619);
  return (sum >>> 0).toString(36);
}
export const cupCode = (week: number, result: RallyResult, replay: string) => {
  const hash = challengeHash(result);
  if (!hash || !replay || !Number.isSafeInteger(week) || week < 0) return '';
  const body = hash.slice(7) + '~' + replay;
  return '#cup=' + week + '.' + cupCheck(week, body) + '.' + body;
};
export function readCup(input: string, week = weekOf()) {
  if (typeof input !== 'string' || input.length > 4096 || !Number.isSafeInteger(week) || week < 0)
    return null;
  const hash = input.trim().split('#').pop()!;
  const prefix = 'cup=' + week + '.';
  if (!hash.startsWith(prefix) || hash.length > 1200) return null;
  const separator = hash.indexOf('.', prefix.length);
  const body = hash.slice(separator + 1);
  if (separator < 0 || hash.slice(prefix.length, separator) !== cupCheck(week, body)) return null;
  const duel = readDuel('#rally=' + body);
  if (!duel?.replay || duel.goal.build?.course !== cupStage(week).course || duel.goal.hits > 2) return null;
  return { goal: duel.goal, replay: duel.replay, hash: '#' + hash };
}

// Each roof is a valid 5x3 workshop design and travels with v2 challenge links.
const roofs = [
  ['双翼', '201020111001110'],
  ['浪花', '002100121012321'],
  ['猎鹰', '101010232001110'],
  ['王冠', '202020333002220'],
  ['闪电', '011201230021100'],
  ['星芒', '002000232000200'],
  ['双塔', '020202323201110'],
  ['龙脊', '013100232012321'],
];
export const skins = Array.from({ length: 32 }, (_, i) => {
  const [name, roof] = roofs[Math.floor(i / 4)];
  return {
    design: String(i % 4) + roof,
    name: paintNames[i % 4] + ' · ' + name,
    price: i === 0 ? 0 : 30 + Math.floor(i / 4) * 10,
  };
});

export type Payout = {
  stars: number;
  improved: number;
  coins: number;
  xp: number;
  bonus: number;
  discovered: boolean;
  levelUp: boolean;
  doubled: boolean;
};
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const key = 'block_squad_tour_v3';
const int = (x: unknown, max = 1e8) =>
  typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 && x <= max ? x : 0;
const empty = () => Array<number>(stages.length).fill(0);
const seasonOf = (week: number) => Math.floor(week / 4);
export class TourSeason {
  stars = empty();
  best = empty();
  chassis = 0;
  coins = 0;
  xp = 0;
  skins = new Set<number>([0]);
  catalogue = new Set<number>();
  endless = 0;
  totalDistance = 0;
  week = weekOf();
  cup = '';
  friends: string[] = [];
  seasonXp = 0;
  private awarded = new WeakSet<RallyRun>();
  private rewards = new WeakSet<Payout>();
  constructor(private store?: Store) {
    try {
      const data = JSON.parse((store ?? localStorage).getItem(key) ?? 'null');
      if (!data || typeof data !== 'object') return;
      const values = (v: unknown) =>
        Array.isArray(v) ? v.slice(0, 32).filter((x) => Number.isInteger(x) && x >= 0 && x < 32) : [];
      this.coins = int(data.coins);
      this.xp = int(data.xp);
      this.chassis = int(data.chassis, 3);
      this.endless = int(data.endless);
      this.totalDistance = int(data.totalDistance);
      this.skins = new Set([0, ...values(data.skins)]);
      this.catalogue = new Set(values(data.catalogue));
      for (let i = 0; i < stages.length; i++) {
        if (!this.unlocked(i)) break;
        this.stars[i] = int(data.stars?.[i], 3);
        this.best[i] = int(data.best?.[i], 10000);
      }
      if (seasonOf(data.week) === seasonOf(this.week)) this.seasonXp = int(data.seasonXp);
      if (data.week === this.week) {
        if (typeof data.cup === 'string') this.cup = readCup(data.cup, this.week)?.hash ?? '';
        if (Array.isArray(data.friends))
          this.friends = [
            ...new Set<string>(
              data.friends.slice(0, 8).filter((x: unknown) => typeof x === 'string' && readCup(x, this.week)),
            ),
          ];
      }
    } catch {
      /* Local storage may be disabled in an embed. */
    }
  }
  private save() {
    const { stars, best, chassis, xp, coins, endless, totalDistance, week, cup, friends, seasonXp } = this;
    try {
      (this.store ?? localStorage).setItem(
        key,
        JSON.stringify({
          stars,
          best,
          chassis,
          xp,
          coins,
          endless,
          totalDistance,
          week,
          cup,
          friends,
          seasonXp,
          skins: [...this.skins],
          catalogue: [...this.catalogue],
        }),
      );
    } catch {
      /* Continue in memory. */
    }
  }
  get total() {
    return this.stars.reduce((a, b) => a + b, 0);
  }
  get level() {
    return 1 + Math.floor(this.xp / 100);
  }
  get tier() {
    return Math.min(10, Math.floor(this.seasonXp / 100));
  }
  get next() {
    const i = this.stars.indexOf(0);
    return i < 0 ? this.stars.length - 1 : i;
  }
  unlocked(id: number) {
    return !!stages[id] && (!id || this.stars[id - 1] > 0);
  }
  refresh(week = weekOf()) {
    if (week === this.week) return;
    if (seasonOf(this.week) !== seasonOf(week)) this.seasonXp = 0;
    this.week = week;
    this.cup = '';
    this.friends = [];
    this.save();
  }
  get board() {
    return [this.cup, ...this.friends]
      .flatMap((code, index) => {
        const entry = code && readCup(code, this.week);
        return entry ? [{ ...entry, owner: index }] : [];
      })
      .sort((a, b) => b.goal.score - a.goal.score || a.goal.seconds - b.goal.seconds);
  }
  addFriend(input: string) {
    const friend = readCup(input, this.week);
    if (!friend || friend.hash === this.cup) return false;
    this.friends = [friend.hash, ...this.friends.filter((x) => x !== friend.hash)].slice(0, 8);
    this.save();
    return true;
  }
  select(chassis: number) {
    if (chassis !== int(chassis, 3)) return;
    this.chassis = chassis;
    this.save();
  }
  purchase(id: number) {
    if (!skins[id] || !Number.isInteger(id)) return false;
    if (this.skins.has(id)) return true;
    if (this.coins < skins[id].price) return false;
    this.coins -= skins[id].price;
    this.skins.add(id);
    this.save();
    return true;
  }
  settle(run: RallyRun, mode: TourMode, replay = '', distance = 0, week = this.week): Payout | null {
    const stage = run.stage;
    if (!stage || !run.over || run.automatic || this.awarded.has(run)) return null;
    if (mode === 'tour' && (!this.unlocked(stage.id) || stage !== stages[stage.id])) return null;
    this.awarded.add(run);
    const level = this.level,
      tier = this.tier;
    const cleared = run.finished && !run.crashed;
    const stars = mode === 'tour' ? starsFor(stage, run) : Number(cleared);
    const improved = mode === 'tour' ? Math.max(0, stars - this.stars[stage.id]) : 0;
    const kit = run.chassis * 8 + combinations.indexOf(run.route);
    const discovered = cleared && !this.catalogue.has(kit);
    if (discovered) this.catalogue.add(kit);
    let bonus = 0;
    if (mode === 'tour') {
      this.stars[stage.id] += improved;
      if (stars) this.best[stage.id] = Math.max(this.best[stage.id], run.score);
    } else if (
      mode === 'weekly' &&
      cleared &&
      week === this.week &&
      stage.id === cupStage(week).id &&
      run.chassis === 0
    ) {
      const record = readCup(this.cup, week);
      const code = cupCode(week, run.result, replay);
      if (
        readCup(code, week) &&
        (!record ||
          run.score > record.goal.score ||
          (run.score === record.goal.score && run.result.seconds < record.goal.seconds))
      ) {
        if (!record) bonus += 30;
        this.cup = code;
        this.friends = this.friends.filter((x) => x !== code);
      }
    } else if (mode === 'endless') {
      this.endless = Math.max(this.endless, Math.floor(distance + run.d));
    }
    this.totalDistance += Math.floor(run.d);
    const xp = cleared ? 10 + improved * 15 + (discovered ? 10 : 0) : 0;
    this.xp += xp;
    this.seasonXp += xp;
    bonus += 25 * (this.tier - tier);
    const coins = cleared ? 5 + Math.floor(run.bricks / 12) + improved * 10 + (discovered ? 5 : 0) : 0;
    this.coins += coins + bonus;
    this.save();
    const payout = {
      stars,
      improved,
      coins,
      xp,
      bonus,
      discovered,
      levelUp: this.level > level,
      doubled: false,
    };
    if (coins) this.rewards.add(payout);
    return payout;
  }
  double(payout: Payout) {
    if (!this.rewards.delete(payout)) return false;
    payout.doubled = true;
    this.coins += payout.coins;
    this.save();
    return true;
  }
}
