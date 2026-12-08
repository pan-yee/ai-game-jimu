import { ArenaPropSpec, ChapterThemeId, StageDef, UGCMapData, UGCTileID } from '../data/types';

const BASE64_URL_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export const UGC_THEMES: ChapterThemeId[] = [
  'toyroom',
  'desert',
  'volcano',
  'space',
  'atlantis',
  'dino',
];

export class UGCWorkshopSerializer {
  public static readonly MAP_SIZE = 16;
  public static readonly TOTAL_CELLS = 256;
  private static readonly PREFIX = 'BSQ1-';

  public static encodeShareCode(map: UGCMapData): string {
    const bytes: number[] = [];
    const header =
      ((map.themeIndex & 0x0f) << 4) |
      (Math.min(15, Math.max(1, map.waveCount)) & 0x0f);
    bytes.push(header);

    let i = 0;
    while (i < this.TOTAL_CELLS) {
      const tile = (map.tiles[i] ?? 0) & 0x0f;
      let runLen = 1;
      while (
        i + runLen < this.TOTAL_CELLS &&
        ((map.tiles[i + runLen] ?? 0) & 0x0f) === tile &&
        runLen < 16
      ) {
        runLen++;
      }
      bytes.push(((runLen - 1) << 4) | tile);
      i += runLen;
    }

    bytes.push(this._computeCRC8(bytes));
    return this.PREFIX + this._bytesToBase64Url(bytes);
  }

  public static decodeShareCode(code: string): UGCMapData | null {
    const trimmed = code.trim();
    if (!trimmed.startsWith(this.PREFIX)) return null;
    const rawBytes = this._base64UrlToBytes(trimmed.slice(this.PREFIX.length));
    if (!rawBytes || rawBytes.length < 3) return null;

    const expectedCrc = rawBytes.pop()!;
    if (this._computeCRC8(rawBytes) !== expectedCrc) return null;

    const header = rawBytes[0];
    const themeIndex = Math.min(UGC_THEMES.length - 1, (header >> 4) & 0x0f);
    const waveCount = Math.max(1, header & 0x0f);
    const tiles = new Uint8Array(this.TOTAL_CELLS);
    let cursor = 0;

    for (let bIdx = 1; bIdx < rawBytes.length; bIdx++) {
      const packed = rawBytes[bIdx];
      const runLen = ((packed >> 4) & 0x0f) + 1;
      const tileId = packed & 0x0f;
      for (let k = 0; k < runLen; k++) {
        if (cursor >= this.TOTAL_CELLS) return null;
        tiles[cursor++] = tileId;
      }
    }
    if (cursor !== this.TOTAL_CELLS) return null;
    return { themeIndex, waveCount, tiles };
  }

  public static createBlankMap(themeIndex = 0, waveCount = 5): UGCMapData {
    const tiles = new Uint8Array(this.TOTAL_CELLS);
    // Default hero spawn center-south, base core center
    tiles[11 * 16 + 7] = UGCTileID.HERO_SPAWN;
    tiles[7 * 16 + 7] = UGCTileID.BASE_CORE;
    // 4 corner enemy spawns
    tiles[1 * 16 + 1] = UGCTileID.ENEMY_SPAWN;
    tiles[1 * 16 + 14] = UGCTileID.ENEMY_SPAWN;
    tiles[14 * 16 + 1] = UGCTileID.ENEMY_SPAWN;
    tiles[14 * 16 + 14] = UGCTileID.ENEMY_SPAWN;
    // Symmetric brick walls & spring pads
    tiles[5 * 16 + 6] = UGCTileID.LOW_BRICK_WALL;
    tiles[5 * 16 + 7] = UGCTileID.LOW_BRICK_WALL;
    tiles[5 * 16 + 8] = UGCTileID.LOW_BRICK_WALL;
    tiles[5 * 16 + 9] = UGCTileID.LOW_BRICK_WALL;
    tiles[9 * 16 + 5] = UGCTileID.SPRING_PAD;
    tiles[9 * 16 + 10] = UGCTileID.SPRING_PAD;
    tiles[3 * 16 + 7] = UGCTileID.EXPLOSIVE_BARREL;
    tiles[3 * 16 + 8] = UGCTileID.EXPLOSIVE_BARREL;
    return { themeIndex, waveCount, tiles };
  }

  public static ugcMapToStageDef(map: UGCMapData, title = '工坊自制挑战'): StageDef {
    const theme = UGC_THEMES[map.themeIndex % UGC_THEMES.length];
    const props: ArenaPropSpec[] = [];
    let hasBaseCore = false;
    let heroSpawn: { x: number; z: number } | undefined;
    let coreSpawn: { x: number; z: number } | undefined;
    const enemySpawns: Array<{ x: number; z: number }> = [];
    let teleporterCount = 0;

    for (let rz = 0; rz < 16; rz++) {
      for (let cx = 0; cx < 16; cx++) {
        const tile = map.tiles[rz * 16 + cx] as UGCTileID;
        const wx = (cx - 7.5) * 1.9;
        const wz = (rz - 7.5) * 1.9;
        switch (tile) {
          case UGCTileID.LOW_BRICK_WALL:
            props.push({ kind: 'brick_wall', x: wx, z: wz });
            break;
          case UGCTileID.INDESTRUCT_ARMOR:
            props.push({ kind: 'steel_block', x: wx, z: wz });
            break;
          case UGCTileID.WATCHTOWER:
            props.push({ kind: 'watchtower', x: wx, z: wz });
            break;
          case UGCTileID.SPRING_PAD:
            props.push({ kind: 'spring_pad', x: wx, z: wz, dirX: -Math.sign(wx) * 5.5, dirZ: -Math.sign(wz) * 5.5 });
            break;
          case UGCTileID.EXPLOSIVE_BARREL:
            props.push({ kind: 'explosive_barrel', x: wx, z: wz });
            break;
          case UGCTileID.LAVA_OR_TELEPORT:
            if (theme === 'space' || theme === 'atlantis') {
              const pairIdx = Math.floor(teleporterCount / 2);
              teleporterCount++;
              props.push({ kind: 'teleporter_pad', x: wx, z: wz, pairId: `tp_${pairIdx}` });
            } else {
              props.push({ kind: 'lava_vent', x: wx, z: wz, phaseOffset: (cx + rz) * 0.4 });
            }
            break;
          case UGCTileID.HERO_SPAWN:
            if (!heroSpawn) heroSpawn = { x: wx, z: wz };
            break;
          case UGCTileID.ENEMY_SPAWN:
            enemySpawns.push({ x: wx, z: wz });
            break;
          case UGCTileID.BASE_CORE:
            hasBaseCore = true;
            if (!coreSpawn) coreSpawn = { x: wx, z: wz };
            break;
          default:
            break;
        }
      }
    }

    const totalWaves = Math.max(1, Math.min(15, map.waveCount));
    const waves = Array.from({ length: totalWaves }, (_, idx) => {
      const w = idx + 1;
      const isLast = w === totalWaves;
      return {
        enemies: [
          { type: 'scout_red' as const, count: 3 + w },
          { type: 'striker_purple' as const, count: Math.max(1, Math.floor(w * 0.8)) },
          { type: 'heavy_orange' as const, count: w >= 2 ? Math.floor(w * 0.6) : 0 },
          { type: 'elite_gold' as const, count: isLast ? 2 : w % 2 === 0 ? 1 : 0 },
        ].filter((e) => e.count > 0),
        spawnAirdrop: w === Math.ceil(totalWaves / 2),
      };
    });

    // Deterministic seed derived from map tiles + theme + waves
    let seed = (map.themeIndex + 1) * 2654435761 + totalWaves * 1013904223;
    for (let i = 0; i < map.tiles.length; i++) {
      seed = (Math.imul(seed ^ map.tiles[i], 16777619) >>> 0);
    }

    return {
      id: `ugc_${seed.toString(36)}`,
      chapterIndex: map.themeIndex,
      stageNumber: 1,
      name: title,
      subtitle: '积木工坊 UGC 玩家挑战',
      theme,
      mode: hasBaseCore ? 'core_defense' : 'mobile_assault',
      recommendedPower: 100,
      hasBaseCore,
      arenaHalfSize: 16.5,
      heroSpawn,
      coreSpawn,
      enemySpawns: enemySpawns.length > 0 ? enemySpawns : undefined,
      seed,
      waves,
      props,
      starConditions: [
        { id: 'c1', label: '通关挑战', type: 'clear', threshold: 1 },
        { id: 'c2', label: '通关时长 < 180 秒', type: 'time_under', threshold: 180 },
        { id: 'c3', label: '触发 1 次完美弹反', type: 'parries_at_least', threshold: 1 },
      ],
      rewardCoins: 180,
      rewardCrystals: 15,
      firstClearChest: 'blue',
    };
  }

  private static _computeCRC8(data: number[]): number {
    let crc = 0xff;
    for (const byte of data) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) {
        crc = crc & 0x80 ? ((crc << 1) ^ 0x31) & 0xff : (crc << 1) & 0xff;
      }
    }
    return crc;
  }

  private static _bytesToBase64Url(bytes: number[]): string {
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
      const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
      const trip = (b0 << 16) | (b1 << 8) | b2;
      out += BASE64_URL_CHARS[(trip >> 18) & 0x3f];
      out += BASE64_URL_CHARS[(trip >> 12) & 0x3f];
      if (i + 1 < bytes.length) out += BASE64_URL_CHARS[(trip >> 6) & 0x3f];
      if (i + 2 < bytes.length) out += BASE64_URL_CHARS[trip & 0x3f];
    }
    return out;
  }

  private static _base64UrlToBytes(str: string): number[] | null {
    const clean = str.replace(/[^A-Za-z0-9\-_]/g, '');
    const bytes: number[] = [];
    for (let i = 0; i < clean.length; i += 4) {
      const c0 = BASE64_URL_CHARS.indexOf(clean[i]);
      const c1 = i + 1 < clean.length ? BASE64_URL_CHARS.indexOf(clean[i + 1]) : 0;
      const c2 = i + 2 < clean.length ? BASE64_URL_CHARS.indexOf(clean[i + 2]) : -1;
      const c3 = i + 3 < clean.length ? BASE64_URL_CHARS.indexOf(clean[i + 3]) : -1;
      if (c0 < 0 || c1 < 0) return null;
      const trip =
        (c0 << 18) |
        (c1 << 12) |
        ((c2 > 0 ? c2 : 0) << 6) |
        (c3 > 0 ? c3 : 0);
      bytes.push((trip >> 16) & 0xff);
      if (c2 >= 0) bytes.push((trip >> 8) & 0xff);
      if (c3 >= 0) bytes.push(trip & 0xff);
    }
    return bytes;
  }
}
