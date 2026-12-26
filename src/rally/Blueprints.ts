import { stages, type TourStage } from './TourStages';
import { courses, STOCK, validDesign } from './Workshop';

/** Pre-mounted Stage 1 ready-to-drive battle-truck chassis (leaves center booster slot #8 open). */
export const STARTER_TRUCK_DESIGN = '0101012101211010';
/** Stud index (1..15) highlighted as the glowing 1-tap Rocket Booster mount slot. */
export const BOOSTER_SLOT_INDEX = 8;

/** Snap a 3-brick golden Rocket Booster onto the highlighted slot of any 16-char design. */
export function attachBoosterToDesign(design: string): string {
  const base = validDesign(design) ? design : STARTER_TRUCK_DESIGN;
  const working = base === STOCK ? STARTER_TRUCK_DESIGN : base;
  return working.slice(0, BOOSTER_SLOT_INDEX) + '3' + working.slice(BOOSTER_SLOT_INDEX + 1);
}

export function hasBoosterMounted(design: string): boolean {
  return validDesign(design) && design[BOOSTER_SLOT_INDEX] === '3';
}

export interface BlueprintMilestone {
  id: string;
  tier: number;
  zhName: string;
  enName: string;
  zhDesc: string;
  enDesc: string;
  bricksRequired: number;
  starsRequired: number;
  chassisIndex: number;
  design: string;
}

export const BLUEPRINT_MILESTONES: readonly BlueprintMilestone[] = [
  {
    id: 'starter_striker',
    tier: 1,
    zhName: '突击原型战车',
    enName: 'Striker Chassis',
    zhDesc: '预装底盘 + 火箭推进槽，一键发车',
    enDesc: 'Pre-mounted battle-truck + rocket slot',
    bricksRequired: 0,
    starsRequired: 0,
    chassisIndex: 0,
    design: STARTER_TRUCK_DESIGN,
  },
  {
    id: 'twin_rocket',
    tier: 2,
    zhName: '双联火箭冲车',
    enName: 'Twin-Rocket Rammer',
    zhDesc: '双火箭尾翼蓝图，撞城威力拉满',
    enDesc: 'Twin-booster fins tuned for castle smash',
    bricksRequired: 60,
    starsRequired: 2,
    chassisIndex: 1,
    design: '0203021331210202',
  },
  {
    id: 'plasma_wing',
    tier: 3,
    zhName: '等离子飞翼猎手',
    enName: 'Plasma Interceptor',
    zhDesc: '高升力滑翔翼车顶，空中连收金砖',
    enDesc: 'Swept aero wing roof for aerial chains',
    bricksRequired: 180,
    starsRequired: 6,
    chassisIndex: 2,
    design: '1312132332101101',
  },
  {
    id: 'magnet_dozer',
    tier: 4,
    zhName: '磁能破城推土机',
    enName: 'Magnet Bulldozer',
    zhDesc: '重装磁能铲车顶，自动吸附矿道金砖',
    enDesc: 'Heavy magnetic plow roof for brick sweeps',
    bricksRequired: 360,
    starsRequired: 12,
    chassisIndex: 3,
    design: '2232323333221212',
  },
  {
    id: 'nova_crusher',
    tier: 5,
    zhName: '新星毁城霸主',
    enName: 'Nova Fortress Crusher',
    zhDesc: '皇冠终极要塞粉碎蓝图，全赛道称王',
    enDesc: 'Apex crown blueprint built to shatter keeps',
    bricksRequired: 650,
    starsRequired: 24,
    chassisIndex: 3,
    design: '3323233333323232',
  },
];

export interface BlueprintProgress {
  destroyedBricks: number;
  stars: number;
  unlocked: BlueprintMilestone[];
  current: BlueprintMilestone;
  next: BlueprintMilestone | null;
  progressPct: number;
  bricksRemaining: number;
  starsRemaining: number;
}

export function isMilestoneUnlocked(m: BlueprintMilestone, destroyedBricks: number, stars: number): boolean {
  return destroyedBricks >= m.bricksRequired || stars >= m.starsRequired;
}

export function getBlueprintProgress(destroyedBricks: number, stars: number): BlueprintProgress {
  const safeBricks = Math.max(0, Math.floor(destroyedBricks));
  const safeStars = Math.max(0, Math.floor(stars));
  const unlocked = BLUEPRINT_MILESTONES.filter((m) => isMilestoneUnlocked(m, safeBricks, safeStars));
  const current = unlocked[unlocked.length - 1] ?? BLUEPRINT_MILESTONES[0];
  const next = BLUEPRINT_MILESTONES.find((m) => !isMilestoneUnlocked(m, safeBricks, safeStars)) ?? null;
  if (!next) {
    return {
      destroyedBricks: safeBricks,
      stars: safeStars,
      unlocked,
      current,
      next: null,
      progressPct: 100,
      bricksRemaining: 0,
      starsRemaining: 0,
    };
  }
  const prevBricks = current.bricksRequired;
  const prevStars = current.starsRequired;
  const brickRatio =
    next.bricksRequired > prevBricks
      ? Math.min(1, Math.max(0, (safeBricks - prevBricks) / (next.bricksRequired - prevBricks)))
      : 0;
  const starRatio =
    next.starsRequired > prevStars
      ? Math.min(1, Math.max(0, (safeStars - prevStars) / (next.starsRequired - prevStars)))
      : 0;
  const progressPct = Math.round(Math.max(brickRatio, starRatio) * 100);
  return {
    destroyedBricks: safeBricks,
    stars: safeStars,
    unlocked,
    current,
    next,
    progressPct,
    bricksRemaining: Math.max(0, next.bricksRequired - safeBricks),
    starsRemaining: Math.max(0, next.starsRequired - safeStars),
  };
}

export interface DailySeedChallenge {
  dayKey: string;
  seedCode: string;
  seedNumber: number;
  stage: TourStage;
  course: number;
  courseZh: string;
  targetScore: number;
  targetBricks: number;
  bonusBricksReward: number;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

/** Deterministic daily seed track challenge keyed by local calendar date (YYYY-MM-DD). */
export function getDailySeedChallenge(date = new Date()): DailySeedChallenge {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const dayKey = `${yyyy}-${mm}-${dd}`;
  const seedNumber = hashSeed(`block-squad-daily-seed:${dayKey}`);
  const stage = stages[seedNumber % stages.length];
  const seedHex = (seedNumber % 0xffff).toString(36).toUpperCase().padStart(4, '0').slice(-4);
  const seedCode = `BSQ-${yyyy}${mm}${dd}-${seedHex}`;
  const targetScore = 2600 + (seedNumber % 7) * 200;
  const targetBricks = 32 + (seedNumber % 5) * 4;
  return {
    dayKey,
    seedCode,
    seedNumber,
    stage,
    course: stage.course,
    courseZh: courses[stage.course].name,
    targetScore,
    targetBricks,
    bonusBricksReward: 35,
  };
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const BLUEPRINT_STORAGE_KEY = 'block_squad_blueprints_v1';

export class BlueprintTracker {
  destroyedBricks = 0;
  dailyBestScore = 0;
  dailyCompletedKey = '';
  dailyClears = 0;
  boosterMounted = false;

  constructor(private store?: Store) {
    try {
      const storage = store ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
      const raw = storage?.getItem(BLUEPRINT_STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data?.destroyedBricks === 'number' && Number.isFinite(data.destroyedBricks) && data.destroyedBricks >= 0) {
        this.destroyedBricks = Math.floor(data.destroyedBricks);
      }
      if (typeof data?.dailyBestScore === 'number' && Number.isFinite(data.dailyBestScore) && data.dailyBestScore >= 0) {
        this.dailyBestScore = Math.floor(data.dailyBestScore);
      }
      if (typeof data?.dailyCompletedKey === 'string') this.dailyCompletedKey = data.dailyCompletedKey;
      if (typeof data?.dailyClears === 'number' && Number.isFinite(data.dailyClears) && data.dailyClears >= 0) {
        this.dailyClears = Math.floor(data.dailyClears);
      }
      this.boosterMounted = Boolean(data?.boosterMounted);
    } catch {
      /* Continue in memory. */
    }
  }

  private save(): void {
    try {
      const storage = this.store ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
      storage?.setItem(
        BLUEPRINT_STORAGE_KEY,
        JSON.stringify({
          destroyedBricks: this.destroyedBricks,
          dailyBestScore: this.dailyBestScore,
          dailyCompletedKey: this.dailyCompletedKey,
          dailyClears: this.dailyClears,
          boosterMounted: this.boosterMounted,
        }),
      );
    } catch {
      /* Continue in memory. */
    }
  }

  recordDemolition(bricks: number, stars: number): BlueprintMilestone[] {
    const add = Math.max(0, Math.floor(bricks));
    if (add <= 0) return [];
    const before = new Set(getBlueprintProgress(this.destroyedBricks, stars).unlocked.map((m) => m.id));
    this.destroyedBricks += add;
    this.save();
    return getBlueprintProgress(this.destroyedBricks, stars).unlocked.filter((m) => !before.has(m.id));
  }

  markBoosterMounted(mounted = true): void {
    this.boosterMounted = mounted;
    this.save();
  }

  recordDailySeedRun(challenge: DailySeedChallenge, score: number, finished: boolean): { clearedNow: boolean; newBest: boolean } {
    if (!finished) return { clearedNow: false, newBest: false };
    const alreadyCleared = this.dailyCompletedKey === challenge.dayKey;
    const isSameDay = this.dailyCompletedKey === challenge.dayKey;
    const prevBest = isSameDay ? this.dailyBestScore : 0;
    const newBest = score > prevBest;
    if (newBest || !isSameDay) this.dailyBestScore = Math.max(prevBest, Math.floor(score));
    let clearedNow = false;
    if (!alreadyCleared) {
      this.dailyCompletedKey = challenge.dayKey;
      this.dailyClears++;
      this.destroyedBricks += challenge.bonusBricksReward;
      clearedNow = true;
    }
    this.save();
    return { clearedNow, newBest };
  }

  isDailySeedCleared(challenge: DailySeedChallenge): boolean {
    return this.dailyCompletedKey === challenge.dayKey;
  }
}
