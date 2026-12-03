import {
  BATTLE_PASS_TIERS,
  CHAPTERS,
  CHESTS,
  GARAGE_MODULES,
  GARAGE_PRESETS,
  SKINS,
} from '../data/catalog';
import {
  BattleResult,
  ChestTier,
  PlacedGarageModule,
  SaveProfile,
  SkinId,
  TankBuildStats,
  WeaponId,
} from '../data/types';

const STORAGE_KEY = 'block_squad_jimu_save_v1';
export const GARAGE_GRID_SIZE = 5;
export const GARAGE_MAX_EP = 100;

export function createDefaultSave(): SaveProfile {
  return {
    version: 1,
    coins: 360,
    crystals: 30,
    chestInventory: {
      wood: 1,
      blue: 1,
      purple: 0,
      gold: 0,
    },
    unlockedSkins: ['classic'],
    equippedSkin: 'classic',
    stageRecords: {},
    garageLayout: GARAGE_PRESETS[0].layout.map((m) => ({ ...m })),
    coopMode: 'ai_wingman',
    battlePassXP: 120,
    claimedPassLevels: [],
    totalKills: 0,
    totalParries: 0,
    totalBricksCollected: 0,
    savedUgcCodes: [],
    settings: {
      bgmVolume: 0.42,
      sfxVolume: 0.75,
      autoFire: true,
      highGraphics: true,
      screenShake: true,
    },
  };
}

export function evaluateGarageBuild(layout: PlacedGarageModule[]): TankBuildStats {
  let totalEP = 0;
  let totalWeight = 10; // Base chassis weight = 10
  let totalArmorHP = 0;
  let frontArmor = 0;
  let leftArmor = 0;
  let rightArmor = 0;
  let rearArmor = 0;
  let atkBonus = 0;
  let fireRateBonus = 0;
  let magnetBonus = 0;
  let regenBonus = 0;
  let startingWeapon: WeaponId = 'twin_cannon';
  let coreAbility: 'hex_parry' | 'emp_nova' | 'synergy_core' = 'hex_parry';
  let hasCore = false;
  let hasTurret = false;

  for (const item of layout) {
    const def = GARAGE_MODULES[item.moduleId];
    if (!def) continue;
    totalEP += def.epCost;
    totalWeight += def.weight;
    totalArmorHP += def.armorHP;
    atkBonus += def.atkBonus;
    fireRateBonus += def.fireRateBonus;
    magnetBonus += def.magnetBonus;
    regenBonus += def.regenBonus;

    if (def.category === 'core') {
      hasCore = true;
      if (def.coreAbility) coreAbility = def.coreAbility;
    }
    if (def.category === 'turret') {
      hasTurret = true;
      if (def.startingWeapon) startingWeapon = def.startingWeapon;
    }
    if (def.category === 'armor') {
      const cx = item.gx + def.gridW * 0.5;
      const cz = item.gz + def.gridH * 0.5;
      // Top of grid (cz < 2) = Front, Bottom (cz > 3) = Rear, Left (cx < 2) = Left, Right (cx > 3) = Right
      if (cz <= 1.6) frontArmor += def.armorHP;
      else if (cz >= 3.4) rearArmor += def.armorHP;
      else if (cx <= 2.5) leftArmor += def.armorHP;
      else rightArmor += def.armorHP;
    }
  }

  // Exact physics formula from Gemini context:
  // speed = max(5.2, 10.8 - totalWeight * 0.085)
  // turnRate = max(180, 420 - totalWeight * 3.2)
  const moveSpeed = Math.max(5.2, Math.min(9.8, 10.8 - totalWeight * 0.085));
  const driftTurnRate = Math.max(180, Math.min(400, 420 - totalWeight * 3.2));

  return {
    totalEP,
    maxEP: GARAGE_MAX_EP,
    totalWeight,
    moveSpeed,
    driftTurnRate,
    totalArmorHP,
    frontArmor,
    leftArmor,
    rightArmor,
    rearArmor,
    atkBonus,
    fireRateBonus,
    magnetBonus,
    regenBonus,
    startingWeapon,
    coreAbility,
    isValid: hasCore && hasTurret && totalEP <= GARAGE_MAX_EP,
  };
}

export function canPlaceGarageModule(
  layout: PlacedGarageModule[],
  moduleId: string,
  gx: number,
  gz: number
): { ok: boolean; reason?: string } {
  const def = GARAGE_MODULES[moduleId];
  if (!def) return { ok: false, reason: '无效组件' };
  if (gx < 0 || gz < 0 || gx + def.gridW > GARAGE_GRID_SIZE || gz + def.gridH > GARAGE_GRID_SIZE) {
    return { ok: false, reason: '超出 5×5 凸点底盘范围' };
  }

  // Enforce at most 1 Core and 1 Main Turret
  if (def.category === 'core' && layout.some((m) => GARAGE_MODULES[m.moduleId]?.category === 'core')) {
    return { ok: false, reason: '请先移除已有核心舱再更换' };
  }
  if (def.category === 'turret' && layout.some((m) => GARAGE_MODULES[m.moduleId]?.category === 'turret')) {
    return { ok: false, reason: '请先移除已有主炮塔再更换' };
  }

  const stats = evaluateGarageBuild(layout);
  if (stats.totalEP + def.epCost > GARAGE_MAX_EP) {
    return { ok: false, reason: `能量核载不足（需 ${def.epCost} EP，剩余 ${GARAGE_MAX_EP - stats.totalEP} EP）` };
  }

  const grid: boolean[][] = Array.from({ length: GARAGE_GRID_SIZE }, () =>
    Array(GARAGE_GRID_SIZE).fill(false)
  );
  for (const placed of layout) {
    const pdef = GARAGE_MODULES[placed.moduleId];
    if (!pdef) continue;
    for (let x = placed.gx; x < placed.gx + pdef.gridW; x++) {
      for (let z = placed.gz; z < placed.gz + pdef.gridH; z++) {
        if (x >= 0 && x < GARAGE_GRID_SIZE && z >= 0 && z < GARAGE_GRID_SIZE) {
          grid[x][z] = true;
        }
      }
    }
  }
  for (let x = gx; x < gx + def.gridW; x++) {
    for (let z = gz; z < gz + def.gridH; z++) {
      if (grid[x][z]) {
        return { ok: false, reason: '该积木凸点已被其他组件占用' };
      }
    }
  }
  return { ok: true };
}

export class SaveManager {
  public profile: SaveProfile;

  constructor() {
    this.profile = this._load();
  }

  private _load(): SaveProfile {
    const def = createDefaultSave();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw) as Partial<SaveProfile>;
      return {
        ...def,
        ...parsed,
        chestInventory: { ...def.chestInventory, ...(parsed.chestInventory || {}) },
        settings: { ...def.settings, ...(parsed.settings || {}) },
        stageRecords: parsed.stageRecords || {},
        garageLayout: Array.isArray(parsed.garageLayout) && parsed.garageLayout.length > 0
          ? parsed.garageLayout
          : def.garageLayout,
        unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0
          ? parsed.unlockedSkins
          : ['classic'],
      };
    } catch {
      return def;
    }
  }

  public save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }

  public getTotalStars(): number {
    return Object.values(this.profile.stageRecords).reduce((sum, r) => sum + (r.stars || 0), 0);
  }

  public isChapterUnlocked(chapterIndex: number): boolean {
    const ch = CHAPTERS[chapterIndex];
    if (!ch) return false;
    if (ch.unlockStarsRequired <= 0) return true;
    if (this.getTotalStars() >= ch.unlockStarsRequired) return true;
    // Also unlock Ch.N if previous chapter's boss stage (stage 3) is cleared
    if (chapterIndex > 0 && chapterIndex <= 3) {
      const prevBoss = CHAPTERS[chapterIndex - 1]?.stages[2];
      if (prevBoss && this.profile.stageRecords[prevBoss.id]?.clears > 0) return true;
    }
    return false;
  }

  public isStageUnlocked(stageId: string): boolean {
    for (const ch of CHAPTERS) {
      const idx = ch.stages.findIndex((s) => s.id === stageId);
      if (idx !== -1) {
        if (!this.isChapterUnlocked(ch.index)) return false;
        if (idx === 0) return true;
        const prev = ch.stages[idx - 1];
        return (this.profile.stageRecords[prev.id]?.clears ?? 0) > 0;
      }
    }
    return true;
  }

  public recordBattleResult(res: BattleResult, doubled = false): void {
    const mult = doubled ? 2 : 1;
    this.profile.coins += res.coinsReward * mult;
    this.profile.crystals += res.crystalsReward;
    this.profile.totalKills += res.kills;
    this.profile.totalParries += res.parries;
    this.profile.totalBricksCollected += res.bricksCollected;
    this.profile.battlePassXP += res.victory ? 120 + res.starsEarned * 40 : 45;

    if (res.victory && res.chestEarned) {
      this.profile.chestInventory[res.chestEarned] =
        (this.profile.chestInventory[res.chestEarned] || 0) + 1;
    }

    if (res.victory && !res.isUgc) {
      const prev = this.profile.stageRecords[res.stageId];
      this.profile.stageRecords[res.stageId] = {
        stars: Math.max(prev?.stars ?? 0, res.starsEarned),
        bestTimeSec: prev ? Math.min(prev.bestTimeSec, res.elapsedSec) : res.elapsedSec,
        bestCombo: Math.max(prev?.bestCombo ?? 0, res.maxCombo),
        clears: (prev?.clears ?? 0) + 1,
      };
    }
    this.save();
  }

  public grantDoubleBonus(extraCoins: number): void {
    this.profile.coins += extraCoins;
    this.save();
  }

  public buyOrEquipSkin(skinId: SkinId): { ok: boolean; msg: string } {
    const skin = SKINS[skinId];
    if (!skin) return { ok: false, msg: '涂装不存在' };
    if (this.profile.unlockedSkins.includes(skinId)) {
      this.profile.equippedSkin = skinId;
      this.save();
      return { ok: true, msg: `已装备「${skin.name}」` };
    }
    if (this.profile.coins < skin.priceCoins) {
      return { ok: false, msg: `积木币不足（需要 ${skin.priceCoins}）` };
    }
    this.profile.coins -= skin.priceCoins;
    this.profile.unlockedSkins.push(skinId);
    this.profile.equippedSkin = skinId;
    this.save();
    return { ok: true, msg: `解锁并装备「${skin.name}」！` };
  }

  public openChest(tier: ChestTier, useCoinsIfEmpty = false): {
    ok: boolean;
    msg?: string;
    coins: number;
    crystals: number;
    skinUnlocked: SkinId | null;
  } {
    const def = CHESTS[tier];
    const have = this.profile.chestInventory[tier] || 0;
    if (have > 0) {
      this.profile.chestInventory[tier] = have - 1;
    } else if (useCoinsIfEmpty) {
      if (this.profile.coins < def.priceCoins) {
        return { ok: false, msg: `积木币不足（需要 ${def.priceCoins}）`, coins: 0, crystals: 0, skinUnlocked: null };
      }
      this.profile.coins -= def.priceCoins;
    } else {
      return { ok: false, msg: '背包暂无此宝箱', coins: 0, crystals: 0, skinUnlocked: null };
    }

    const coins = Math.floor(def.minCoins + Math.random() * (def.maxCoins - def.minCoins + 1));
    const crystals = Math.floor(def.minCrystals + Math.random() * (def.maxCrystals - def.minCrystals + 1));
    this.profile.coins += coins;
    this.profile.crystals += crystals;

    let skinUnlocked: SkinId | null = null;
    const lockedSkins = (Object.keys(SKINS) as SkinId[]).filter(
      (id) => !this.profile.unlockedSkins.includes(id)
    );
    if (lockedSkins.length > 0 && Math.random() < def.skinDropChance) {
      skinUnlocked = lockedSkins[Math.floor(Math.random() * lockedSkins.length)];
      this.profile.unlockedSkins.push(skinUnlocked);
    }

    this.profile.battlePassXP += 35;
    this.save();
    return { ok: true, coins, crystals, skinUnlocked };
  }

  public claimBattlePassTier(level: number): { ok: boolean; msg: string } {
    const tier = BATTLE_PASS_TIERS.find((t) => t.level === level);
    if (!tier) return { ok: false, msg: '无效通行证等级' };
    if (this.profile.battlePassXP < tier.xpRequired) return { ok: false, msg: '通行证经验不足' };
    if (this.profile.claimedPassLevels.includes(level)) return { ok: false, msg: '该奖励已领取' };

    this.profile.claimedPassLevels.push(level);
    if (tier.freeCoins) this.profile.coins += tier.freeCoins;
    if (tier.freeCrystals) this.profile.crystals += tier.freeCrystals;
    if (tier.freeChest) {
      this.profile.chestInventory[tier.freeChest] = (this.profile.chestInventory[tier.freeChest] || 0) + 1;
    }
    if (tier.freeSkin && !this.profile.unlockedSkins.includes(tier.freeSkin)) {
      this.profile.unlockedSkins.push(tier.freeSkin);
    }
    this.save();
    return { ok: true, msg: `成功领取通行证 Lv.${level} 奖励：${tier.freeLabel}！` };
  }
}

export const saveManager = new SaveManager();
