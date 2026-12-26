import { Build, courses, STOCK } from './Workshop';
import type { RallyResult } from './RallyRecords';
import { raceSpeed, treasureBricks, trickSeconds, type TourStage } from './TourStages';

export type Part = 'spring' | 'wide';
export type Side = -1 | 1;
export type RunEvent =
  | 'spring'
  | 'wide'
  | 'jump'
  | 'land'
  | 'brick'
  | 'hit'
  | 'boost'
  | 'sand'
  | 'bank'
  | 'trick'
  | 'trickLand'
  | 'smash'
  | 'nitroStart'
  | 'nitroSmash'
  | 'nearMiss'
  | 'missileFire'
  | 'missileHit'
  | 'takedown'
  | 'manualJump';
export const LENGTH = 366;
export const NITRO_MAX = 100;
export const NITRO_START = 45;
export const NITRO_DRAIN_PER_SEC = 28;
export const NITRO_SPEED_MULT = 1.48;
export const BRAKE_SPEED_MULT = 0.56;
export const NITRO_BRICK_GAIN = 4;
export const NITRO_BOOST_GAIN = 22;
export const NITRO_GATE_GAIN = 18;
export const NITRO_NEAR_MISS_GAIN = 16;
export const NITRO_SMASH_BRICKS = 8;
export const TAKEDOWN_BRICKS = 15;
export const JUMP_DURATION = 0.65;
export const JUMP_COOLDOWN = 3.5;
export const JUMP_COOLDOWN_SPRING = 2.8;
export const MISSILE_COOLDOWN = 4.5;
export const MISSILE_COOLDOWN_ROCKET = 3.6;
export const GATES = [32, 146, 260];
// The marker traverses the strip as the car approaches the automatic stopping point.
export const FIT = { approach: 26, begin: 15, end: 8, stop: 5 };
export const fitFraction = (distance: number) =>
  clamp((FIT.approach - distance) / (FIT.approach - FIT.stop), 0, 1);
export const BRIDGE = { launch: 18, near: 20, far: 34, land: 37, merge: 54 };
export const TRICK = { open: 8, close: 24, points: 100 };
export const sideOfSpring = (index: number): Side => (index === 1 ? 1 : -1);
export const lanePart = (index: number, side: Side): Part =>
  side === sideOfSpring(index) ? 'spring' : 'wide';
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export function jumpHeight(d: number) {
  const u = clamp((d - BRIDGE.launch) / (BRIDGE.land - BRIDGE.launch), 0, 1);
  return 4 * 3.8 * u * (1 - u);
}

export interface TrackItem {
  kind: 'brick' | 'barrier' | 'boost';
  x: number;
  d: number;
  y: number;
  used: boolean;
}

export interface RivalTruck {
  id: number;
  nameZh: string;
  nameEn: string;
  color: number;
  accent: number;
  x: number;
  d: number;
  air: number;
  yaw: number;
  speed: number;
  laneTarget: number;
  pace: number;
  wrecked: boolean;
  wreckAge: number;
  nearMissed: boolean;
}

export interface RocketMissile {
  id: number;
  x: number;
  y: number;
  d: number;
  speed: number;
  age: number;
  alive: boolean;
  targetRivalId: number | null;
  targetItemIndex: number | null;
}

export interface CombatBurst {
  x: number;
  y: number;
  d: number;
  color: number;
  kind: 'barrier' | 'rival' | 'missile';
}

const RIVAL_ROSTER = [
  { id: 0, nameZh: '烈焰号', nameEn: 'Blaze', color: 0xff6b1a, accent: 0xffe033, startD: 7.5, startX: -3.8, pace: 0.96 },
  { id: 1, nameZh: '苍穹号', nameEn: 'Cobalt', color: 0x1698ff, accent: 0x6fffff, startD: 13.0, startX: 3.8, pace: 1.01 },
  { id: 2, nameZh: '毒牙号', nameEn: 'Venom', color: 0x9b30ff, accent: 0x7cff38, startD: 18.5, startX: -0.2, pace: 1.06 },
] as const;

// Distances also drive the scenery, so changing a split never desynchronises its pickups.
export const CASTLE = 359;
export const FENCES = [68, 87];
const LANE = 4;
const EDGE = 5.85;
const INNER = 1.5;
const ROW_MARGIN = 1.1;
const BARRIER_RADIUS = 1.95;
const EXIT = 47;
const openings = [
  [0, 1, 0, -1, 0, 1],
  [1, 0, -1, 0, 1, -1],
  [-1, 1, 1, -1, -1, 1],
];
export function gateLane(course: number, stage: number, row: number, tour?: TourStage) {
  const i = stage * 2 + row;
  return tour ? tour.lanes[i] : openings[course][i] * LANE;
}
// Assign a complete row to one lane, including the seam between two red blocks.
// The green opening owns the narrow border outside the two barrier hitboxes.
function crossedLane(x: number, open: number): number {
  return Math.abs(x - open) <= LANE - BARRIER_RADIUS ? open : LANE * nearestLane(x);
}
function nearestLane(x: number): Side | 0 {
  return x < -LANE / 2 ? -1 : x > LANE / 2 ? 1 : 0;
}
export function flight(d: number, stage: number, modern: boolean) {
  const height = jumpHeight(d);
  if (!modern) return height;
  if (stage === 1) return Math.min(3.5, height * 1.65);
  return stage === 2 ? height * 0.65 : height;
}
export function courseItems(
  build: Build | null = { course: 0, design: STOCK },
  tour?: TourStage,
  chassis = 0,
): TrackItem[] {
  const items: TrackItem[] = [];
  const place = (d: number, x: number, kind: TrackItem['kind'] = 'brick', y = 0) =>
    items.push({ kind, d, x, y, used: false });
  for (let i = 0; i < 5; i++) place(6 + i * 3, 0);
  GATES.forEach((gate, i) => {
    const s = sideOfSpring(i);
    // Redistribute the extra pickups between the same endpoints. Both forks
    // stay visible before selection and the last brick is before the merge.
    const bonus = (part: string, slot: number) =>
      tour ? (tour.route[i] === part ? 3 : 0) + (chassis === 2 ? treasureBricks[i * 2 + slot] : 0) : 0;
    const airCount = 9 + bonus('S', 0),
      groundCount = 17 + bonus('W', 1);
    for (let j = 0; j < airCount; j++) {
      const offset = 6 + (40 * j) / (airCount - 1);
      place(gate + offset, s * 3.5, 'brick', flight(offset, i, !!build));
    }
    for (let j = 0; j < groundCount; j++) {
      const offset = 5 + ((tour ? 41 : 44) * j) / (groundCount - 1);
      const wave = Math.sin(((offset - 5) * Math.PI) / (21 - (build?.course ?? 0) * 2));
      place(gate + offset, -s * (3.5 + wave * (1.3 + i * 0.25)));
    }
    if (build) {
      FENCES.forEach((offset, row) => {
        const open = gateLane(build.course, i, row, tour);
        for (const x of [-LANE, 0, LANE]) place(gate + offset, x, x === open ? 'boost' : 'barrier');
        for (let j = 1; j <= 3; j++) place(gate + offset - j * 3, open);
      });
      if (i === 2) for (let j = 0; j < 4; j++) place(gate + 91 + j * 2.4, gateLane(build.course, i, 1, tour));
      return;
    }
    // Cross to the bonus strip or stay outside. The red blocks always leave room.
    const dir = i === 2 ? -1 : 1;
    place(gate + 63, 0, 'barrier');
    place(gate + 67, -dir * 3.7, 'boost');
    for (let j = 0; j < 5; j++) place(gate + 69 + j * 3.2, dir * (j - 2) * 1.78);
    place(gate + 84, -dir * 3.6, 'barrier');
    if (i !== 0) place(gate + 84, 0, 'barrier');
    place(gate + 90, dir * 3.6, 'boost');
    if (i === 2) for (let j = 0; j < 4; j++) place(gate + 94 + 3 * j, 3.6 * dir);
  });
  return items.sort((a, b) => a.d - b.d);
}

export class RallyRun {
  readonly items: TrackItem[];
  boosts = 0;
  smashed = 0;
  smashAge = 0;
  private glide = 0;
  private exitTarget: number | null = null;
  private nextFence = 0;
  get queuedLane(): Side | 0 | null {
    return this.exitTarget === null ? null : nearestLane(this.exitTarget);
  }
  get innerLine(): boolean {
    return !!this.build && !!this.lane && this.exitTarget === null && this.target * this.lane === INNER;
  }
  get wheels() {
    return [4, 3, 1, 0][this.hits];
  }
  get power() {
    return 1 + Number(this.bricks >= 36) + Number(this.boosts >= 4);
  }
  get targetLane() {
    if (!this.build || this.nextFence >= this.route.length * 2) return null;
    const stage = Math.floor(this.nextFence / 2),
      row = this.nextFence % 2;
    return GATES[stage] + FENCES[row] - this.d > 26
      ? null
      : gateLane(this.build.course, stage, row, this.stage);
  }
  get guidance() {
    const lane = this.targetLane;
    if (lane !== null) return lane < 0 ? '← 走左侧绿门' : lane > 0 ? '走右侧绿门 →' : '点屏幕中间 · 走中门';
    return this.build && this.d > 347 ? (this.smashed ? '城堡击破！' : '冲破积木城堡！') : '';
  }
  get currentTerrain() {
    return this.route.length - 1;
  }
  get magnet() {
    return !!this.build && this.route[2] === 'W';
  }
  get turbine() {
    return !!this.build && this.route[2] === 'S';
  }
  get float() {
    return !!this.build && this.route[1] === 'W';
  }
  get wings() {
    return !!this.build && this.route[1] === 'S';
  }
  x = 0;
  yaw = 0;
  d = 0;
  air = 0;
  speed = 0;
  time = 0;
  bricks = 0;
  hits = 0;
  streak = 0;
  maxStreak = 0;
  boost = 0;
  slow = 0;
  route = '';
  part: Part | null = null;
  lane: Side | null = null;
  pending: Side | null = null;
  private tuned = false;
  lastPerfect = false;
  perfectCount = 0;
  tricks = 0;
  private trickStart = -1;
  target = 0;
  bank = 0;
  private nextItem = 0;

  // v4.0.0 Active Driving & Vehicular Combat state
  nitro = NITRO_START;
  nitroActive = false;
  braking = false;
  driftCharge = 0;
  private nitroInput = false;
  private brakeInput = false;
  private steerAxis: -1 | 0 | 1 = 0;
  missileCooldown = 0;
  jumpCooldown = 0;
  jumpTimer = 0;
  nearMisses = 0;
  barriersSmashed = 0;
  takedowns = 0;
  rivals: RivalTruck[] = [];
  missiles: RocketMissile[] = [];
  lastCombatBurst: CombatBurst | null = null;
  private nextMissileId = 1;
  private nearMissedItems = new Set<TrackItem>();
  private rivalNearMissCooldown = new Map<number, number>();

  constructor(
    private readonly notify: (event: RunEvent) => void = () => {},
    readonly automatic = false,
    readonly build: Build | null = { course: 0, design: STOCK },
    readonly stage?: TourStage,
    readonly chassis: number = 0,
  ) {
    if (stage && build?.course !== stage.course)
      this.build = { course: stage.course, design: build?.design ?? STOCK };
    this.items = courseItems(this.build, stage, chassis);
    if (this.build) {
      this.rivals = RIVAL_ROSTER.map((spec) => ({
        id: spec.id,
        nameZh: spec.nameZh,
        nameEn: spec.nameEn,
        color: spec.color,
        accent: spec.accent,
        x: spec.startX,
        d: spec.startD,
        air: 0,
        yaw: 0,
        speed: 7.5,
        laneTarget: spec.startX,
        pace: spec.pace,
        wrecked: false,
        wreckAge: 0,
        nearMissed: false,
      }));
    }
  }

  get hasRocketBooster(): boolean {
    return !!this.build && (this.build.design[8] === '3' || this.turbine);
  }
  get hasSpringBoost(): boolean {
    return this.part === 'spring' || this.route[0] === 'S';
  }
  get missileMaxCooldown(): number {
    return this.hasRocketBooster ? MISSILE_COOLDOWN_ROCKET : MISSILE_COOLDOWN;
  }
  get jumpMaxCooldown(): number {
    return this.hasSpringBoost ? JUMP_COOLDOWN_SPRING : JUMP_COOLDOWN;
  }
  get canFireMissiles(): boolean {
    return !!this.build && !this.over && !this.crashed && this.missileCooldown <= 0;
  }
  get canManualJump(): boolean {
    return !this.over && !this.crashed && this.jumpCooldown <= 0 && this.jumpTimer <= 0 && this.air <= 0.05;
  }
  get raceRank(): number {
    if (!this.rivals.length) return 1;
    let rank = 1;
    for (const r of this.rivals) {
      if (!r.wrecked && r.d > this.d) rank++;
    }
    return rank;
  }
  get totalRacers(): number {
    return 1 + this.rivals.length;
  }

  addNitro(amount: number): void {
    if (amount <= 0) return;
    this.nitro = clamp(this.nitro + amount, 0, NITRO_MAX);
  }
  setNitro(active: boolean): void {
    this.nitroInput = active;
    if (!active) this.nitroActive = false;
  }
  setBrake(active: boolean): void {
    this.brakeInput = active;
    if (!active) this.braking = false;
  }
  setSteerAxis(axis: -1 | 0 | 1): void {
    if (this.steerAxis !== 0 && axis === 0 && this.waitingGate < 0 && !this.over) {
      // Smoothly hold the player's current continuous X coordinate upon release.
      const settle = clamp(this.x + this.yaw * 0.42, -EDGE, EDGE);
      if (this.build && this.lane) {
        if (this.targetLane !== null) this.exitTarget = settle;
        else this.target = this.lane * clamp(settle * this.lane, INNER, 5.75);
      } else {
        this.target = settle;
      }
    }
    this.steerAxis = axis;
  }
  fireMissiles(): boolean {
    if (!this.canFireMissiles) return false;
    this.missileCooldown = this.missileMaxCooldown;
    const lockedRivals = new Set<number>();
    const lockedItems = new Set<number>();
    const baseSpeed = Math.max(this.speed + 34, 48);
    for (const side of [-1, 1] as const) {
      const originX = clamp(this.x + side * 0.85, -EDGE, EDGE);
      // Lock onto closest ahead live rival or unused red barrier within 64m
      let bestRival: RivalTruck | null = null;
      let bestRivalScore = Infinity;
      for (const r of this.rivals) {
        if (r.wrecked || lockedRivals.has(r.id)) continue;
        const dd = r.d - this.d;
        if (dd < 1.5 || dd > 64) continue;
        const score = dd + Math.abs(r.x - originX) * 2.2;
        if (score < bestRivalScore) {
          bestRivalScore = score;
          bestRival = r;
        }
      }
      let bestItemIdx: number | null = null;
      let bestItemScore = Infinity;
      for (let i = this.nextItem; i < this.items.length; i++) {
        const it = this.items[i];
        if (it.d > this.d + 64) break;
        if (it.used || it.kind !== 'barrier' || lockedItems.has(i)) continue;
        const dd = it.d - this.d;
        if (dd < 1.5) continue;
        const score = dd + Math.abs(it.x - originX) * 2.4;
        if (score < bestItemScore) {
          bestItemScore = score;
          bestItemIdx = i;
        }
      }
      let targetRivalId: number | null = null;
      let targetItemIndex: number | null = null;
      if (bestRival && (bestItemIdx === null || bestRivalScore <= bestItemScore + 6)) {
        targetRivalId = bestRival.id;
        lockedRivals.add(bestRival.id);
      } else if (bestItemIdx !== null) {
        targetItemIndex = bestItemIdx;
        lockedItems.add(bestItemIdx);
      }
      this.missiles.push({
        id: this.nextMissileId++,
        x: originX,
        y: this.air + 0.95,
        d: this.d + 1.5,
        speed: baseSpeed,
        age: 0,
        alive: true,
        targetRivalId,
        targetItemIndex,
      });
    }
    this.notify('missileFire');
    return true;
  }
  triggerJump(): boolean {
    if (!this.canManualJump) return false;
    this.jumpTimer = JUMP_DURATION;
    this.jumpCooldown = this.jumpMaxCooldown;
    this.notify('manualJump');
    return true;
  }

  get waitingGate() {
    const i = this.route.length;
    return i < GATES.length && this.d >= GATES[i] - FIT.approach ? i : -1;
  }
  get fitDistance() {
    return (GATES[this.route.length] ?? Infinity) - this.d;
  }
  get inWindow() {
    return (
      !!this.build && this.waitingGate >= 0 && this.fitDistance <= FIT.begin && this.fitDistance >= FIT.end
    );
  }
  get perfectPending() {
    return this.tuned && !!this.pending;
  }
  get trickName() {
    if (!this.lane || !this.build || this.automatic || this.over || this.offset >= BRIDGE.land) return '';
    return (this.part === 'spring' ? ['后空翻', '侧空翻', '螺旋翻'] : ['甩尾', '水漂', '磁力漂移'])[
      this.currentTerrain
    ];
  }
  get trickArmed() {
    return this.trickStart >= 0;
  }
  get trickPoints() {
    const i = this.currentTerrain;
    return TRICK.points + (this.stage && i >= 0 && this.stage.route[i] === this.route[i] ? 120 : 0);
  }
  get canTrick() {
    return !!this.trickName && !this.trickArmed && this.offset >= TRICK.open && this.offset <= TRICK.close;
  }
  get trickProgress() {
    if (!this.trickArmed) return 0;
    return clamp((this.offset - this.trickStart) / (BRIDGE.land - this.trickStart), 0, 1);
  }
  trick() {
    if (!this.canTrick) return false;
    this.trickStart = Math.max(this.part === 'spring' ? BRIDGE.launch : 12, this.offset);
    this.notify('trick');
    return true;
  }
  get offset() {
    return this.route.length ? this.d - GATES[this.route.length - 1] : -100;
  }
  get onSand() {
    return this.part === 'wide' && this.offset >= 12 && this.offset < BRIDGE.merge;
  }
  get finished() {
    return this.d >= LENGTH;
  }
  get crashed() {
    return this.hits >= 3;
  }
  private repaired = false;
  get canRepair() {
    return !!this.stage && !this.repaired && this.crashed && !this.finished && !this.tourFailure;
  }
  repairWheel() {
    if (!this.canRepair) return false;
    this.repaired = true;
    this.hits = 2;
    this.slow = 0.9;
    return true;
  }
  get tourFailure(): '' | '超时' | '碰撞超限' {
    const main = this.stage?.targets[0];
    if (main?.kind === 'time' && Math.round(this.time * 100) > main.value * 100) return '超时';
    if (main?.kind === 'hits' && this.hits > main.value) return '碰撞超限';
    return '';
  }
  get over() {
    return this.finished || this.crashed || !!this.tourFailure;
  }
  get score() {
    return Math.round(
      this.bricks * 20 +
        this.bank +
        (this.finished ? Math.max(0, 60 - this.time) * 38 + (3 - this.hits) * 100 : 0),
    );
  }
  get result(): RallyResult {
    return {
      seconds: Math.round(this.time * 100) / 100,
      bricks: this.bricks,
      hits: this.hits,
      score: this.score,
      route: this.route,
      ...(this.build ? { build: { ...this.build } } : {}),
    };
  }

  choose(side: Side) {
    // Holding a key or sending repeated drag events must not retime a choice.
    if (this.pending && (side === this.pending || this.fitDistance < FIT.stop)) return;
    if (this.waitingGate >= 0 && !this.automatic && !this.over) {
      this.tuned = !this.pending && this.inWindow;
      this.pending = side;
      this.target = side * 3.5;
    }
  }
  tapLane(side: Side | 0) {
    if (this.waitingGate >= 0) {
      if (side) this.choose(side);
    } else this.steer(side * (this.build ? LANE : 3.5));
  }
  steer(x: number) {
    if (this.waitingGate >= 0 && Math.abs(x) >= 1.1) {
      this.choose(x < 0 ? -1 : 1);
      return;
    }
    const target = clamp(x, -EDGE, EDGE);
    if (this.build && this.lane) {
      // Before the first arrow, inward steering hugs the divider. Only a new
      // command issued while the arrow is visible can carry across the split.
      if (this.targetLane !== null) this.exitTarget = target;
      else this.target = this.lane * clamp(target * this.lane, INNER, 5.75);
    } else this.target = target;
  }
  // Substeps keep input response, landing and swept pickup tests stable on slower phones.
  advance(seconds: number) {
    while (seconds > 1e-8 && !this.over) {
      const dt = Math.min(seconds, 1 / 90);
      this.step(dt);
      seconds -= dt;
    }
  }
  private get slot() {
    return this.currentTerrain * 2 + Number(this.part === 'wide');
  }
  private tourSpeed(stage: TourStage, base: number) {
    if (this.lane) {
      // On the recommended route, spring modules catch a tailwind and
      // ground modules keep their speed on the slower sand/water/mines.
      if (stage.route[this.currentTerrain] === this.route[this.currentTerrain]) {
        if (this.onSand) base += 5.7;
        else if (this.air > 0) base += 2.8;
      }
      if (this.chassis === 2) base -= 0.55;
      if (this.chassis === 3 && this.offset < BRIDGE.land && !this.trickArmed) base -= 0.8;
    }
    const racing = this.chassis === 1 && this.lane ? raceSpeed[this.slot] : 0;
    const speed = base * stage.speed + racing + (this.boost ? 3 : 0);
    // The second opening is only 19 m away. Leave enough time for a touch
    // and a full two-lane move, including ice drift at low frame rates.
    if (this.targetLane !== null) return Math.min(speed, stage.course === 1 ? 13.6 : 14.8);
    return Math.min(speed, 18.5);
  }
  private step(dt: number) {
    if (this.speed > 0.01 || this.d === 0 || this.stage?.targets[0].kind === 'time') this.time += dt;
    if (this.tourFailure) return;
    const gate = this.waitingGate;
    if (gate >= 0 && this.automatic) this.pending = gate === 2 ? 1 : -1;
    const oldD = this.d;
    this.slow = Math.max(0, this.slow - dt);
    this.boost = Math.max(0, this.boost - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);

    // Continuous smooth steering input across the entire road (-5.85..+5.85)
    if (this.steerAxis !== 0 && gate < 0) {
      if (this.build && this.lane) {
        if (this.targetLane !== null) {
          const baseExit = this.exitTarget ?? this.x;
          this.exitTarget = clamp(baseExit + this.steerAxis * 14.5 * dt, -EDGE, EDGE);
        } else {
          this.target = this.lane * clamp((this.target + this.steerAxis * 14.5 * dt) * this.lane, INNER, 5.75);
        }
      } else {
        this.target = clamp(this.x + this.steerAxis * 4.2, -EDGE, EDGE);
      }
    }

    // Active Nitro Overdrive & Brake/Drift state
    const gateHold = gate >= 0 && !this.pending && this.fitDistance <= FIT.stop + 0.5;
    const wasNitro = this.nitroActive;
    const minIgnite = wasNitro ? 0.01 : 4;
    this.nitroActive = this.nitroInput && this.nitro >= minIgnite && !this.crashed && !gateHold;
    if (this.nitroActive) {
      this.nitro = clamp(this.nitro - NITRO_DRAIN_PER_SEC * dt, 0, NITRO_MAX);
      if (this.nitro <= 0) this.nitroActive = false;
      if (!wasNitro && this.nitroActive) this.notify('nitroStart');
    }
    this.braking = this.brakeInput && !this.nitroActive && !this.crashed && !gateHold;
    if (this.braking && Math.abs(this.yaw) > 0.22) {
      const gain = 10 * dt;
      this.driftCharge += gain;
      this.addNitro(gain);
    }

    const base = this.onSand
      ? 7.5
      : this.part === 'spring' && this.lane
        ? 10.6
        : 8.3 + this.route.length * 0.36;
    let cruising = this.slow ? 3 : base + (this.boost ? 4.6 : 0);
    if (this.build && !this.slow) {
      const drive =
        base +
        (this.route[0] === 'W' && this.onSand ? 0.65 : 0) +
        (this.float && this.onSand ? 0.8 : 0) +
        (this.turbine ? 2.5 : 0) +
        (this.wings && this.air ? 1.5 : 0);
      cruising = this.stage
        ? this.tourSpeed(this.stage, drive)
        : drive * courses[this.build.course].speed + (this.boost ? 3 : 0);
      if (this.hits === 2) cruising *= 0.89;
      if (
        this.nextFence === 0 &&
        this.targetLane !== null &&
        (this.stage ? this.stage.id < 3 : this.build.course === 0)
      )
        cruising *= 0.76;
    }
    if (this.nitroActive) cruising *= NITRO_SPEED_MULT;
    else if (this.braking) cruising = Math.max(3.6, cruising * BRAKE_SPEED_MULT);
    this.speed += (cruising - this.speed) * (1 - Math.exp(-dt * (this.nitroActive ? 9 : this.braking ? 8 : 6)));
    // Stop at the signs for undecided players. A mandatory time trial keeps counting down.
    if (gate >= 0 && !this.pending) {
      this.speed = Math.min(this.speed, Math.max(0, (this.fitDistance - FIT.stop) * 2));
    }
    this.d = Math.min(LENGTH, this.d + this.speed * dt);
    // Bank the five introductory bricks even when a new driver picks immediately.
    const aim = this.pending
      ? this.build && gate === 0 && this.d < 18
        ? 0
        : this.pending * 3.5
      : this.target;
    const bounded = this.lane ? this.lane * clamp(aim * this.lane, INNER, 5.75) : aim;
    const delta = bounded - this.x;
    // Give long cross-lane moves an initial push. Ease back to normal steering
    // before lining up with the opening, retaining the ice drift.
    const extra = this.build && !this.lane && gate < 0 ? clamp((Math.abs(delta) - 3) / 1.5, 0, 1) : 0;
    const limit = 13 + 7 * extra;
    let move = clamp(delta * 10, -limit, limit);
    if (this.build?.course === 1 && !this.lane && gate < 0) {
      this.glide += (move - this.glide) * (1 - Math.exp(-dt * (this.route[0] === 'W' ? 14 : 7)));
      move = this.glide;
    } else this.glide = 0;
    this.x += move * dt;
    if (Math.abs(this.x) > EDGE) {
      this.x = clamp(this.x, -EDGE, EDGE);
      this.glide = move = 0;
    }
    this.yaw += (clamp(move / 13, -1, 1) - this.yaw) * (1 - Math.exp(-dt * 10));
    if (gate >= 0 && this.pending && this.d >= GATES[gate]) {
      this.lane = this.pending;
      this.lastPerfect = this.perfectPending;
      this.tuned = false;
      if (this.lastPerfect) {
        this.perfectCount++;
        this.boost = 1.35;
      }
      this.pending = null;
      this.target = this.lane * 3.5;
      this.x = this.lane * clamp(this.lane * this.x, INNER, 5.75);
      this.part = lanePart(gate, this.lane);
      this.route += this.part === 'spring' ? 'S' : 'W';
      this.addNitro(NITRO_GATE_GAIN);
      this.notify(this.part);
    }
    let bridgeAir = 0;
    if (this.lane) {
      const at = (offset: number) => oldD < GATES[this.route.length - 1] + offset && this.offset >= offset;
      if (this.part === 'spring') {
        bridgeAir = flight(this.offset, this.currentTerrain, !!this.build);
        if (at(BRIDGE.launch)) this.notify('jump');
        if (at(BRIDGE.land)) this.notify('land');
      } else if (at(12)) this.notify('sand');
      if (this.trickArmed && at(BRIDGE.land)) {
        this.trickStart = -1;
        this.tricks++;
        this.bank += this.trickPoints;
        this.boost = 1.1 + (this.stage && this.chassis === 3 ? trickSeconds[this.slot] : 0);
        this.addNitro(16);
        this.notify('trickLand');
      }
      if (at(this.build ? EXIT : BRIDGE.merge)) {
        this.lane = null;
        if (!this.build) this.target = this.x;
        else if (this.exitTarget !== null) {
          this.target = this.exitTarget;
          this.exitTarget = null;
        }
      }
    }
    let manualAir = 0;
    if (this.jumpTimer > 0) {
      this.jumpTimer = Math.max(0, this.jumpTimer - dt);
      const u = 1 - this.jumpTimer / JUMP_DURATION;
      const peak = this.hasSpringBoost ? 3.5 : 2.85;
      manualAir = 4 * peak * u * (1 - u);
      if (this.jumpTimer === 0 && bridgeAir <= 0.01) this.notify('land');
    }
    this.air = Math.max(bridgeAir, manualAir);
    if (this.smashed) this.smashAge += dt;
    let crossed: number | null = null;
    if (this.build) {
      const stage = Math.floor(this.nextFence / 2),
        row = this.nextFence % 2;
      if (this.nextFence < 6 && this.d + ROW_MARGIN >= GATES[stage] + FENCES[row]) {
        crossed = crossedLane(this.x, gateLane(this.build.course, stage, row, this.stage));
        this.nextFence++;
      }
      if (!this.smashed && this.d >= CASTLE - 1.55) {
        this.smashed = this.power;
        this.bank += this.smashed * 150;
        this.notify('smash');
      }
    }
    // A single ordered cursor means a brick cannot be scored twice.
    while (this.nextItem < this.items.length) {
      const item = this.items[this.nextItem];
      const margin = item.kind === 'brick' ? 0.35 : ROW_MARGIN;
      if (item.d > this.d + margin) break;
      this.nextItem++;
      if (item.used) continue;
      let radius = this.magnet ? 3.7 : this.build && this.route[0] === 'W' ? 1.85 : this.onSand ? 1.65 : 1.4;
      if (this.stage && this.chassis === 1 && !this.magnet) radius -= 0.18;
      const missed =
        item.kind === 'brick'
          ? Math.abs(this.x - item.x) > radius
          : this.build
            ? item.x !== crossed
            : Math.abs(this.x - item.x) > (item.kind === 'barrier' ? BARRIER_RADIUS : 2);
      if (missed || Math.abs(this.air - item.y) > 1) {
        if (item.kind === 'brick' && (!this.lane || item.x * this.lane > 0)) this.streak = 0;
        // Near-Miss Swerve / Aerial Vault over a red barrier awards +16 NITRO!
        if (
          this.build &&
          item.kind === 'barrier' &&
          !item.used &&
          !this.nearMissedItems.has(item)
        ) {
          const dx = Math.abs(this.x - item.x);
          const closePass = dx > BARRIER_RADIUS && dx <= BARRIER_RADIUS + 1.55;
          const cleanVault = this.air > 1 && dx <= BARRIER_RADIUS + 0.55;
          if (closePass || cleanVault) {
            this.nearMissedItems.add(item);
            this.nearMisses++;
            this.addNitro(NITRO_NEAR_MISS_GAIN);
            this.notify('nearMiss');
          }
        }
        continue;
      }
      item.used = true;
      if (item.kind === 'barrier') {
        if (this.nitroActive) {
          // NITRO RAMMING SHIELD: smash right through red barriers into bonus bricks!
          this.barriersSmashed++;
          this.bricks += NITRO_SMASH_BRICKS;
          this.bank += 120;
          this.lastCombatBurst = { x: item.x, y: 0.9, d: item.d, color: 0xff3b30, kind: 'barrier' };
          this.notify('nitroSmash');
          continue;
        }
        if (this.slow > 0) continue; // A wide obstacle can occupy two adjoining blocks.
        this.hits++;
        this.streak = this.boost = 0;
        this.slow = 0.9;
        this.notify('hit');
      } else if (item.kind === 'boost') {
        this.boosts++;
        this.boost = this.build && this.route[0] === 'S' ? 1.68 : 1.35;
        this.bank += 80;
        this.addNitro(NITRO_BOOST_GAIN);
        this.notify('boost');
      } else {
        this.bricks++;
        this.addNitro(NITRO_BRICK_GAIN);
        this.maxStreak = Math.max(this.maxStreak, ++this.streak);
        const chain = this.streak % 5 === 0;
        if (chain) this.bank += 50;
        this.notify(chain ? 'bank' : 'brick');
      }
    }
    this.stepRivals(dt);
    this.stepMissiles(dt);
  }

  private stepRivals(dt: number) {
    if (!this.rivals.length || !this.build) return;
    const courseSpeed = this.stage ? this.stage.speed : courses[this.build.course].speed;
    for (const r of this.rivals) {
      const cd = this.rivalNearMissCooldown.get(r.id) ?? 0;
      if (cd > 0) this.rivalNearMissCooldown.set(r.id, Math.max(0, cd - dt));
      if (r.wrecked) {
        r.wreckAge += dt;
        continue;
      }
      if (r.d >= LENGTH) {
        r.speed = Math.max(0, r.speed - 14 * dt);
        continue;
      }
      // Gentle rubberbanding keeps all 3 rivals in the heat of battle without ruining fairness
      const gap = r.d - this.d;
      const baseCruising = 9.4 * courseSpeed * r.pace;
      const band = gap > 36 ? -2.4 : gap < -26 ? 2.1 : 0;
      const targetSpeed = clamp(baseCruising + band, 6.8, 15.6);
      r.speed += (targetSpeed - r.speed) * (1 - Math.exp(-dt * 4));
      r.d = Math.min(LENGTH, r.d + r.speed * dt);

      // Navigate upcoming splits and fence openings
      let desiredX = r.laneTarget;
      const gateIdx = GATES.findIndex((g) => r.d >= g - 10 && r.d < g + EXIT);
      if (gateIdx >= 0) {
        const springSide = sideOfSpring(gateIdx);
        const prefersSpring = (r.id + gateIdx) % 2 === 0;
        const side = prefersSpring ? springSide : (-springSide as Side);
        desiredX = side * (3.1 + (r.id - 1) * 0.55);
        const off = r.d - GATES[gateIdx];
        r.air = prefersSpring && off >= BRIDGE.launch && off <= BRIDGE.land ? flight(off, gateIdx, true) : 0;
      } else {
        r.air = 0;
        // Aim for the next open green gate lane when approaching a fence row
        let aimedFence = false;
        for (let s = 0; s < GATES.length; s++) {
          for (let row = 0; row < FENCES.length; row++) {
            const fd = GATES[s] + FENCES[row];
            if (fd > r.d - 1 && fd - r.d < 24) {
              desiredX = clamp(gateLane(this.build.course, s, row, this.stage) + (r.id - 1) * 0.55, -EDGE + 0.4, EDGE - 0.4);
              aimedFence = true;
              break;
            }
          }
          if (aimedFence) break;
        }
        if (!aimedFence) {
          desiredX = Math.sin(r.d * 0.055 + r.id * 2.1) * 3.9;
        }
      }
      r.laneTarget = clamp(desiredX, -EDGE + 0.45, EDGE - 0.45);
      const move = clamp((r.laneTarget - r.x) * 4.8, -8.5, 8.5);
      r.x = clamp(r.x + move * dt, -EDGE + 0.35, EDGE - 0.35);
      r.yaw += (clamp(move / 9, -1, 1) - r.yaw) * (1 - Math.exp(-dt * 8));

      // Check player-vs-rival combat & near-miss
      const dd = Math.abs(r.d - this.d);
      const dx = Math.abs(r.x - this.x);
      const dy = Math.abs(r.air - this.air);
      if (dd < 2.6 && dx < 2.15 && dy < 1.35) {
        if (this.nitroActive) {
          this.takedownRival(r);
        } else {
          // Non-nitro bump: rival yields cleanly so passive/legacy runs never take unfair damage
          r.laneTarget = this.x >= 0 ? -4.4 : 4.4;
          r.x = clamp(r.x + (r.x >= this.x ? 1 : -1) * 1.4 * dt * 8, -EDGE + 0.35, EDGE - 0.35);
        }
      } else if (dd < 2.4 && dx >= 1.9 && dx <= 3.7 && dy < 1.8 && (this.rivalNearMissCooldown.get(r.id) ?? 0) <= 0) {
        r.nearMissed = true;
        this.rivalNearMissCooldown.set(r.id, 3.2);
        this.nearMisses++;
        this.addNitro(NITRO_NEAR_MISS_GAIN);
        this.notify('nearMiss');
      }
    }
  }

  private takedownRival(r: RivalTruck) {
    if (r.wrecked) return;
    r.wrecked = true;
    r.wreckAge = 0;
    this.takedowns++;
    this.bricks += TAKEDOWN_BRICKS;
    this.bank += 150;
    this.addNitro(18);
    this.lastCombatBurst = { x: r.x, y: r.air + 1.0, d: r.d, color: r.color, kind: 'rival' };
    this.notify('takedown');
  }

  private stepMissiles(dt: number) {
    if (!this.missiles.length) return;
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      if (!m.alive) {
        this.missiles.splice(i, 1);
        continue;
      }
      m.age += dt;
      m.d += m.speed * dt;
      if (m.age > 1.8 || m.d > LENGTH + 12) {
        m.alive = false;
        this.missiles.splice(i, 1);
        continue;
      }
      // Homing guidance toward locked rival or barrier
      let aimX: number | null = null;
      if (m.targetRivalId !== null) {
        const target = this.rivals.find((r) => r.id === m.targetRivalId && !r.wrecked);
        if (target && target.d >= m.d - 1.5) aimX = target.x;
        else m.targetRivalId = null;
      }
      if (aimX === null && m.targetItemIndex !== null) {
        const item = this.items[m.targetItemIndex];
        if (item && !item.used && item.d >= m.d - 1.5) aimX = item.x;
        else m.targetItemIndex = null;
      }
      if (aimX !== null) {
        const steer = clamp((aimX - m.x) * 10, -18, 18);
        m.x = clamp(m.x + steer * dt, -EDGE, EDGE);
      }

      // 1. Check hit against live AI rival trucks
      let hit = false;
      for (const r of this.rivals) {
        if (r.wrecked) continue;
        if (Math.abs(m.d - r.d) < 2.8 && Math.abs(m.x - r.x) < 2.25) {
          m.alive = false;
          hit = true;
          this.takedownRival(r);
          break;
        }
      }
      if (hit) {
        this.missiles.splice(i, 1);
        continue;
      }
      // 2. Check hit against unused red barriers ahead
      for (let j = this.nextItem; j < this.items.length; j++) {
        const item = this.items[j];
        if (item.d > m.d + 2.4) break;
        if (item.used || item.kind !== 'barrier') continue;
        if (Math.abs(m.d - item.d) < 2.4 && Math.abs(m.x - item.x) < 2.25) {
          item.used = true;
          m.alive = false;
          this.barriersSmashed++;
          this.bricks += this.hasRocketBooster ? 7 : 5;
          this.bank += 90;
          this.addNitro(8);
          this.lastCombatBurst = { x: item.x, y: 0.9, d: item.d, color: 0xff5a1f, kind: 'missile' };
          this.notify('missileHit');
          this.missiles.splice(i, 1);
          break;
        }
      }
    }
  }
}
