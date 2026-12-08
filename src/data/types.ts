export type ChapterThemeId =
  | 'toyroom'
  | 'desert'
  | 'volcano'
  | 'space'
  | 'atlantis'
  | 'dino';

export type StageMode =
  | 'core_defense'
  | 'mobile_assault'
  | 'furnace_survival'
  | 'dual_core'
  | 'abyss_raid'
  | 'dino_hunt';

export type SkinId =
  | 'classic'
  | 'crystal'
  | 'royal_gold'
  | 'cyber_neon'
  | 'retro_jelly'
  | 'atlantis_sub'
  | 'dino_trike';

export type WeaponId =
  | 'twin_cannon'
  | 'prism_laser'
  | 'cluster_bomb'
  | 'attack_drone'
  | 'hex_shield'
  | 'railgun';

export type PassiveId =
  | 'gyro_block'
  | 'crystal_brick'
  | 'powder_keg'
  | 'battery_pack'
  | 'titanium_stud'
  | 'magnet_coil';

export type EvolutionId =
  | 'storm_gatling'
  | 'rainbow_death_net'
  | 'carpet_brick_raid'
  | 'swarm_mothership'
  | 'thunder_dome_shield'
  | 'supernova_railgun';

export type ModuleCategory = 'core' | 'turret' | 'armor' | 'utility';

export interface GarageModuleDef {
  id: string;
  name: string;
  category: ModuleCategory;
  gridW: number;
  gridH: number;
  epCost: number;
  weight: number;
  armorHP: number;
  atkBonus: number;
  fireRateBonus: number;
  magnetBonus: number;
  regenBonus: number;
  color: number;
  accentColor: number;
  desc: string;
  startingWeapon?: WeaponId;
  coreAbility?: 'hex_parry' | 'emp_nova' | 'synergy_core';
}

export interface PlacedGarageModule {
  moduleId: string;
  gx: number;
  gz: number;
}

export interface TankBuildStats {
  totalEP: number;
  maxEP: number;
  totalWeight: number;
  moveSpeed: number;
  driftTurnRate: number;
  totalArmorHP: number;
  frontArmor: number;
  leftArmor: number;
  rightArmor: number;
  rearArmor: number;
  atkBonus: number;
  fireRateBonus: number;
  magnetBonus: number;
  regenBonus: number;
  startingWeapon: WeaponId;
  coreAbility: 'hex_parry' | 'emp_nova' | 'synergy_core';
  isValid: boolean;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortDesc: string;
  icon: string;
  accent: string;
  maxLevel: number;
  baseCooldown: number;
  damageMult: number;
  evolvedPassive: PassiveId;
  evolutionId: EvolutionId;
  evolutionName: string;
  evolutionDesc: string;
}

export interface PassiveDef {
  id: PassiveId;
  name: string;
  shortDesc: string;
  icon: string;
  accent: string;
  maxLevel: number;
  pairsWith: WeaponId;
}

export interface SkinDef {
  id: SkinId;
  name: string;
  tagline: string;
  rarity: '经典' | '稀有' | '史诗' | '传说' | '赛季限定';
  priceCoins: number;
  priceCrystals?: number;
  preview: string;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  shieldColor: number;
  fxPalette: number[];
  materialStyle: 'abs' | 'crystal' | 'gold' | 'cyber' | 'jelly';
  chassisVariant?: 'standard' | 'atlantis' | 'dino';
}

export interface StarCondition {
  id: string;
  label: string;
  type:
    | 'clear'
    | 'base_hp_pct'
    | 'hero_hp_pct'
    | 'time_under'
    | 'parries_at_least'
    | 'barrel_kills'
    | 'no_train_hit'
    | 'lava_hits_under'
    | 'bricks_at_least'
    | 'combo_at_least'
    | 'no_revive';
  threshold: number;
}

export interface BossPartBlueprint {
  id: string;
  name: string;
  role: 'armor_plow' | 'track_or_leg' | 'sub_weapon' | 'shield_turret' | 'core_weakpoint';
  hpRatio: number;
  armor: number;
  offset: [number, number, number];
  size: [number, number, number];
  color: number;
  accentColor: number;
}

export interface BossBlueprint {
  id: string;
  name: string;
  title: string;
  portrait: string;
  coreHP: number;
  coreArmor: number;
  moveSpeed: number;
  scale: number;
  bodyColor: number;
  accentColor: number;
  glowColor: number;
  style: 'colossus' | 'frost_dragon' | 'lava_spider' | 'mothership' | 'abyss_shark' | 'trex_titan';
  parts: BossPartBlueprint[];
  tacticHint: string;
}

export type HazardKind =
  | 'brick_wall'
  | 'steel_block'
  | 'watchtower'
  | 'spring_pad'
  | 'explosive_barrel'
  | 'lava_vent'
  | 'conveyor_belt'
  | 'teleporter_pad'
  | 'laser_gate'
  | 'sea_mine'
  | 'amber_crystal'
  | 'shield_generator';

export interface ArenaPropSpec {
  kind: HazardKind;
  x: number;
  z: number;
  dirX?: number;
  dirZ?: number;
  pairId?: string;
  phaseOffset?: number;
}

export interface WaveDef {
  enemies: Array<{
    type: EnemyArchetype;
    count: number;
    hpScale?: number;
  }>;
  spawnAirdrop?: boolean;
  spawnBoss?: boolean;
}

export type EnemyArchetype =
  | 'scout_red'
  | 'striker_purple'
  | 'heavy_orange'
  | 'flanker_green'
  | 'bomber_yellow'
  | 'elite_gold'
  | 'shark_cruiser'
  | 'dino_raptor';

export interface StageDef {
  id: string;
  chapterIndex: number;
  stageNumber: number;
  name: string;
  subtitle: string;
  theme: ChapterThemeId;
  mode: StageMode;
  recommendedPower: number;
  hasBaseCore: boolean;
  hasToyTrain?: boolean;
  hasMeteorZone?: boolean;
  arenaHalfSize: number;
  heroSpawn?: { x: number; z: number };
  coreSpawn?: { x: number; z: number };
  enemySpawns?: Array<{ x: number; z: number }>;
  seed?: number;
  waves: WaveDef[];
  props: ArenaPropSpec[];
  boss?: BossBlueprint;
  starConditions: [StarCondition, StarCondition, StarCondition];
  rewardCoins: number;
  rewardCrystals: number;
  firstClearChest: ChestTier;
}

export interface ChapterDef {
  index: number;
  id: ChapterThemeId;
  code: string;
  name: string;
  subtitle: string;
  banner: string;
  bossPortrait: string;
  bossName: string;
  modeLabel: string;
  hazardSummary: string;
  accentColor: string;
  unlockStarsRequired: number;
  stages: StageDef[];
}

export type ChestTier = 'wood' | 'blue' | 'purple' | 'gold';

export interface ChestDef {
  tier: ChestTier;
  name: string;
  image: string;
  priceCoins: number;
  priceCrystals: number;
  minCoins: number;
  maxCoins: number;
  minCrystals: number;
  maxCrystals: number;
  skinDropChance: number;
  color: string;
}

export enum UGCTileID {
  EMPTY = 0,
  LOW_BRICK_WALL = 1,
  INDESTRUCT_ARMOR = 2,
  WATCHTOWER = 3,
  SPRING_PAD = 4,
  EXPLOSIVE_BARREL = 5,
  LAVA_OR_TELEPORT = 6,
  HERO_SPAWN = 7,
  ENEMY_SPAWN = 8,
  BASE_CORE = 9,
}

export interface UGCMapData {
  themeIndex: number;
  waveCount: number;
  tiles: Uint8Array;
}

export interface StageRecord {
  stars: number;
  bestTimeSec: number;
  bestCombo: number;
  clears: number;
}

export interface BattlePassTier {
  level: number;
  xpRequired: number;
  freeLabel: string;
  freeCoins?: number;
  freeCrystals?: number;
  freeChest?: ChestTier;
  freeSkin?: SkinId;
}

export interface SaveProfile {
  version: number;
  coins: number;
  crystals: number;
  chestInventory: Record<ChestTier, number>;
  unlockedSkins: SkinId[];
  equippedSkin: SkinId;
  stageRecords: Record<string, StageRecord>;
  garageLayout: PlacedGarageModule[];
  coopMode: 'solo' | 'ai_wingman' | 'local_2p';
  battlePassXP: number;
  claimedPassLevels: number[];
  totalKills: number;
  totalParries: number;
  totalBricksCollected: number;
  savedUgcCodes: Array<{ name: string; code: string }>;
  crystalBoosts?: {
    atkLv: number;
    armorLv: number;
    greedLv: number;
  };
  bestSeedScores?: Record<string, { score: number; timeSec: number; stars: number }>;
  settings: {
    bgmVolume: number;
    sfxVolume: number;
    autoFire: boolean;
    highGraphics: boolean;
    screenShake: boolean;
  };
}

export interface BattleResult {
  stageId: string;
  stageName: string;
  victory: boolean;
  elapsedSec: number;
  starsEarned: number;
  starResults: Array<{ label: string; achieved: boolean }>;
  kills: number;
  parries: number;
  maxCombo: number;
  bricksCollected: number;
  barrelKills: number;
  evolutionsAwakened: string[];
  coinsReward: number;
  crystalsReward: number;
  chestEarned: ChestTier | null;
  isFirstClear: boolean;
  isUgc: boolean;
  seed?: number;
}

export interface RogueOffer {
  kind: 'weapon' | 'passive' | 'evolution' | 'utility';
  id: string;
  name: string;
  subtitle: string;
  desc: string;
  icon: string;
  accent: string;
  currentLevel: number;
  nextLevel: number;
  tag?: string;
}

export interface BattleHudSnapshot {
  stageName: string;
  modeLabel: string;
  elapsedSec: number;
  wave: number;
  maxWaves: number;
  enemiesRemaining: number;
  heroHp: number;
  heroMaxHp: number;
  heroArmorTotal: number;
  heroArmorMax: number;
  baseHp: number;
  baseMaxHp: number;
  hasBaseCore: boolean;
  level: number;
  xp: number;
  xpNeeded: number;
  combo: number;
  maxCombo: number;
  parries: number;
  kills: number;
  bricksCollected: number;
  shieldReadyRatio: number;
  shieldActive: boolean;
  shieldParryWindow: boolean;
  shieldCooldownSec: number;
  synergyEnergy: number;
  combinerState: 'none' | 'separated' | 'docking' | 'combined';
  combinerRemainSec: number;
  weapons: Array<{ id: WeaponId; level: number; evolved: boolean; name: string; icon: string }>;
  passives: Array<{ id: PassiveId; level: number; name: string }>;
  boss: {
    name: string;
    title: string;
    portrait: string;
    hp: number;
    maxHp: number;
    phase: number;
    paralyzed: boolean;
    shielded: boolean;
    parts: Array<{ name: string; role: string; hp: number; maxHp: number; destroyed: boolean }>;
    tacticHint: string;
  } | null;
  starLive: Array<{ label: string; met: boolean }>;
  lowHpDanger: boolean;
  paused: boolean;
  reviveAvailable: boolean;
}
