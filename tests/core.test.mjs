import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import esbuild from 'esbuild';
import { checkBytes, directoryBytes, MINIGAME_MAIN_BUDGET_BYTES } from '../scripts/package-budget.mjs';

const root = path.resolve(import.meta.dirname, '..');

// Compile real production TypeScript modules in-memory (works even in read-only sandboxes!)
async function loadProdModule(entryRelPath) {
  const result = await esbuild.build({
    entryPoints: [path.join(root, entryRelPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    mainFields: ['module', 'main'],
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

test('Garage build rules enforce core+turret validity, 100 EP cap, and turret startingWeapon', async () => {
  const saveMod = await loadProdModule('src/systems/SaveManager.ts');
  const catMod = await loadProdModule('src/data/catalog.ts');

  // Empty garage is invalid
  const emptyStats = saveMod.evaluateGarageBuild([]);
  assert.equal(emptyStats.isValid, false);

  // Every shipped preset is valid and within 100 EP
  for (const preset of catMod.GARAGE_PRESETS) {
    const stats = saveMod.evaluateGarageBuild(preset.layout);
    assert.equal(stats.isValid, true, `Preset ${preset.name} should be valid`);
    assert.ok(stats.totalEP <= saveMod.GARAGE_MAX_EP, `Preset ${preset.name} exceeded 100 EP`);
  }

  // Prism laser turret build must report startingWeapon === 'prism_laser'
  const prismLayout = [
    { moduleId: 'core_hex', gx: 1, gz: 2 },
    { moduleId: 'turret_prism', gx: 1, gz: 0 },
  ];
  const prismStats = saveMod.evaluateGarageBuild(prismLayout);
  assert.equal(prismStats.isValid, true);
  assert.equal(prismStats.startingWeapon, 'prism_laser');
});

test('Campaign chapter unlock is strictly sequential and crystal boosts work as a sink', async () => {
  const saveMod = await loadProdModule('src/systems/SaveManager.ts');
  const sm = new saveMod.SaveManager();

  // Reset to clean state
  sm.profile = saveMod.createDefaultSave();
  assert.equal(sm.isChapterUnlocked(0), true);
  assert.equal(sm.isChapterUnlocked(1), false);

  // Even with 3 stars on ch1_s1, cannot skip ch2/3/4 to unlock ch5
  sm.profile.stageRecords['ch1_s1'] = { stars: 3, bestTimeSec: 40, bestCombo: 10, clears: 1 };
  assert.equal(sm.isChapterUnlocked(1), true);
  assert.equal(sm.isChapterUnlocked(2), false);
  assert.equal(sm.isChapterUnlocked(4), false);

  // Crystal sink deducts crystals and increments boost level
  sm.profile.crystals = 50;
  const r1 = sm.buyCrystalBoost('atkLv');
  assert.equal(r1.ok, true);
  assert.equal(sm.profile.crystals, 35);
  assert.equal(sm.profile.crystalBoosts.atkLv, 1);
});

test('UGCSerializer encodes/decodes 15 waves, preserves hero/enemy/core spawns & seed, rejects tampered CRC-8', async () => {
  const ugcMod = await loadProdModule('src/systems/UGCSerializer.ts');
  const typesMod = await loadProdModule('src/data/types.ts');
  const { UGCTileID } = typesMod;

  const map = ugcMod.UGCWorkshopSerializer.createBlankMap(3, 15);
  map.tiles[2 * 16 + 3] = UGCTileID.HERO_SPAWN;
  map.tiles[12 * 16 + 13] = UGCTileID.ENEMY_SPAWN;
  map.tiles[8 * 16 + 8] = UGCTileID.BASE_CORE;

  const code = ugcMod.UGCWorkshopSerializer.encodeShareCode(map);
  assert.ok(code.startsWith('BSQ1-'));
  const decoded = ugcMod.UGCWorkshopSerializer.decodeShareCode(code);
  assert.ok(decoded !== null);
  assert.equal(decoded.waveCount, 15);

  const stage = ugcMod.UGCWorkshopSerializer.ugcMapToStageDef(decoded, '15波测试');
  assert.equal(stage.waves.length, 15);
  assert.equal(stage.hasBaseCore, true);
  assert.ok(stage.heroSpawn !== undefined);
  assert.ok(Array.isArray(stage.enemySpawns) && stage.enemySpawns.length >= 1);
  assert.ok(typeof stage.seed === 'number');

  // Tampering must fail CRC-8 check
  const lastChar = code.slice(-1);
  const tampered = code.slice(0, -1) + (lastChar === 'A' ? 'B' : 'A');
  assert.equal(ugcMod.UGCWorkshopSerializer.decodeShareCode(tampered), null);
});

test('Mini-game and web portal release artifacts exist and stay under 4.00 MB', () => {
  for (const dir of ['dist', 'minigame', 'douyin-minigame', 'dist-platforms/xiaohongshu']) {
    const full = path.join(root, dir);
    assert.ok(fs.existsSync(full), `Missing build directory: ${dir}`);
    assert.ok(fs.existsSync(path.join(full, 'index.html')), `Missing index.html in ${dir}`);
    const bytes = directoryBytes(full);
    checkBytes(dir, bytes);
    assert.ok(bytes <= MINIGAME_MAIN_BUDGET_BYTES, `${dir} exceeded 4.00 MB (${bytes} bytes)`);
  }
  const gameJs = fs.readFileSync(path.join(root, 'minigame', 'game.js'), 'utf8');
  assert.match(gameJs, /PlatformManager/);
  assert.match(gameJs, /require\('\.\/assets\/index-/);
});
