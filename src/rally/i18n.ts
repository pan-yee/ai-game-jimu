export type Lang = 'zh' | 'en';

const LANG_KEY = 'block_squad_lang_v1';

let currentLang: Lang | null = null;

function readInitialLang(): Lang {
  try {
    if (typeof location !== 'undefined' && typeof URLSearchParams !== 'undefined') {
      const q = new URLSearchParams(location.search).get('lang');
      if (q === 'en' || q === 'zh') return q;
    }
  } catch {
    /* ignore */
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === 'en' || saved === 'zh') return saved;
    }
  } catch {
    /* ignore */
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.language) {
      return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
    }
  } catch {
    /* ignore */
  }
  return 'zh';
}

export function getLang(): Lang {
  if (currentLang === null) {
    currentLang = readInitialLang();
    syncDocumentLang(currentLang);
  }
  return currentLang;
}

export function isEn(): boolean {
  return getLang() === 'en';
}

export function setLang(lang: Lang): void {
  currentLang = lang;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* ignore */
  }
  syncDocumentLang(lang);
}

export function toggleLang(): Lang {
  const next: Lang = getLang() === 'en' ? 'zh' : 'en';
  setLang(next);
  return next;
}

export function syncDocumentLang(lang: Lang): void {
  try {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
      document.title = lang === 'en' ? 'Block Squad · Brick Rally' : '积木小队 · 疯狂造车 | Block Squad';
    }
  } catch {
    /* ignore */
  }
}

export function t(zh: string, en: string): string {
  return getLang() === 'en' ? en : zh;
}

export const COURSE_EN = [
  { name: 'Coral Bay', detail: 'Center lane first, then follow arrows' },
  { name: 'Aurora Glacier', detail: 'Slick ice ahead — steer early' },
  { name: 'Lava Canyon', detail: 'High-speed back-to-back lane swaps' },
] as const;

export const PAINT_NAMES_EN = ['Cherry Red', 'Mint Green', 'Nebula Purple', 'Sunset Orange'] as const;

export const PART_EN = [
  [
    { name: 'Spring', tag: 'SP', hint: 'Broken Bridge · High Jump' },
    { name: 'Wide Tires', tag: 'WT', hint: 'Sand Dune · Extra Bricks' },
  ],
  [
    { name: 'Glider Wing', tag: 'WG', hint: 'Glide · Aerial Brick Chain' },
    { name: 'Pontoons', tag: 'PT', hint: 'Waterway · Wave Cruise' },
  ],
  [
    { name: 'Turbo Jet', tag: 'TB', hint: 'Ramp · Max Speed Dash' },
    { name: 'Magnet Core', tag: 'MG', hint: 'Mine Shaft · Auto-Collect' },
  ],
] as const;

export const CAR_NAMES_EN = [
  'Skybolt',
  'Windseeker',
  'Hydro Hopper',
  'Salvage Skiff',
  'Titan Glider',
  'Aero Miner',
  'Wave Runner',
  'Abyssal Hauler',
] as const;

export const WORLD_NAMES_EN = [
  'Coral Bay',
  'Mint Snowfield',
  'Amber Dunes',
  'Lava Canyon',
  'Sakura Coast',
  'Polar Night',
  'Emerald Jungle',
  'Nebula Peak',
] as const;

export const CHASSIS_NAMES_EN = ['Balanced', 'Racer', 'Treasure', 'Stunt'] as const;
export const CHASSIS_HINTS_EN = [
  'Balanced handling, ideal for first runs',
  'Faster split speed, tighter pickup range',
  'Extra gold bricks on splits, slightly slower',
  'Longer stunt boost after landing',
] as const;

export const MODULE_NAMES_EN = [
  ['Spring', 'Wide Tires', 'Glider', 'Pontoons', 'Turbo', 'Magnet'],
  ['Rocket Spring', 'Gale Tires', 'Aero Glider', 'Speed Pontoons', 'Nitro Turbo', 'Lite Magnet'],
  ['Vault Spring', 'Gold Tires', 'Loot Glider', 'Dredge Pontoons', 'Mine Turbo', 'Vault Magnet'],
  ['Flip Spring', 'Drift Tires', 'Cyclone Glider', 'Surf Pontoons', 'Spiral Turbo', 'Spin Magnet'],
] as const;

export const MODULE_HINTS_EN = [
  ['Bridge Leap', 'Sand Grip', 'Air Boost', 'Water Surge', 'Final Sprint', 'Auto Magnet'],
  ['Split +1.8 m/s', 'Split +1.2 m/s', 'Split +2.1 m/s', 'Split +1.5 m/s', 'Split +2.5 m/s', 'Split +1.4 m/s'],
  ['+3 Bricks', '+4 Bricks', '+4 Bricks', '+5 Bricks', '+3 Bricks', '+5 Bricks'],
  ['Stunt +1.4s', 'Stunt +1.5s', 'Stunt +1.6s', 'Stunt +1.5s', 'Stunt +1.8s', 'Stunt +1.6s'],
] as const;

export const BADGES_EN = ['Stock', 'Bronze', 'Silver', 'Gold'] as const;

export const ROOF_NAMES_EN = [
  'Twin Wings',
  'Wave Crest',
  'Falcon',
  'Crown',
  'Lightning',
  'Starburst',
  'Twin Towers',
  'Dragon Ridge',
] as const;

export const DAILY_TASK_EN = [
  'Finish with 40+ gold bricks',
  'Pass at least 4 green gates',
  'Finish with at most 1 hit',
] as const;

export const TRICK_NAMES_EN = {
  spring: ['Backflip', 'Barrel Roll', 'Corkscrew'],
  wide: ['Power Drift', 'Hydro Skip', 'Mag Drift'],
} as const;

export function goalLabelEn(kind: string, value: number): string {
  switch (kind) {
    case 'finish':
      return 'Reach the Finish';
    case 'bricks':
      return `Collect ${value} Bricks`;
    case 'streak':
      return `${value} Brick Streak`;
    case 'boosts':
      return `Pass ${value} Green Gates`;
    case 'hits':
      return value ? `Max ${value} Hit${value > 1 ? 's' : ''}` : 'Zero Hits';
    case 'perfect':
      return `${value} Perfect Mounts`;
    case 'parts':
      return `${value} Recommended Parts`;
    case 'tricks':
      return `Land ${value} Stunt${value > 1 ? 's' : ''}`;
    case 'time':
      return `Finish under ${value}s`;
    case 'score':
      return `Score ${value}+ pts`;
    default:
      return '';
  }
}

export function stageTitleEn(world: number, id: number): string {
  const num = (id % 8) + 1;
  const cup = num === 8;
  const worldName = WORLD_NAMES_EN[world] ?? 'Brick World';
  return cup ? `${worldName} Cup` : `${worldName} Stage ${num}`;
}
