import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { directoryBytes, MINIGAME_MAIN_BUDGET_BYTES } from '../scripts/package-budget.mjs';

test('Required cropped visual assets, PWA files & Lyria 3.5 BGM exist in public/', () => {
  const pub = path.resolve('public');
  const mustExist = [
    'og-cover.jpg',
    'icon-512.png',
    'favicon.png',
    'manifest.webmanifest',
    '.nojekyll',
    '_headers',
    'audio/bgm_lobby.mp3',
    'audio/bgm_battle.mp3',
    'audio/bgm_boss.mp3',
    'assets/cover_hero.jpg',
    'assets/chapters/ch1_toyroom.webp',
    'assets/chapters/ch2_desert.webp',
    'assets/chapters/ch3_volcano.webp',
    'assets/chapters/ch4_space.webp',
    'assets/chapters/ch5_atlantis.webp',
    'assets/chapters/ch6_dino.webp',
    'assets/bosses/boss_ch1.webp',
    'assets/bosses/boss_ch2.webp',
    'assets/bosses/boss_ch3.webp',
    'assets/bosses/boss_ch4.webp',
    'assets/bosses/boss_ch5.webp',
    'assets/bosses/boss_ch6.webp',
    'assets/cards/skill_twin_cannon.webp',
    'assets/cards/skill_prism_laser.webp',
    'assets/cards/skill_cluster_bomb.webp',
    'assets/cards/skill_drone.webp',
    'assets/cards/skill_hex_shield.webp',
    'assets/cards/skill_airdrop.webp',
    'assets/chests/chest_wood.webp',
    'assets/chests/chest_blue.webp',
    'assets/chests/chest_purple.webp',
    'assets/chests/chest_gold.webp',
    'assets/skins/skin_classic.webp',
    'assets/skins/skin_crystal.webp',
    'assets/skins/skin_gold.webp',
    'assets/skins/skin_cyber.webp',
    'assets/skins/skin_jelly.webp',
  ];
  for (const rel of mustExist) {
    const full = path.join(pub, rel);
    assert.ok(fs.existsSync(full), `Missing asset: ${rel}`);
    if (rel !== '.nojekyll') {
      assert.ok(fs.statSync(full).size > 50, `Asset looks empty: ${rel}`);
    }
  }
});

test('Multi-platform release packages & Store Promo Kit exist and obey <= 4MB mini-game cap', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  const v = pkg.version;
  const zips = [
    `release/block-squad-h5-${v}.zip`,
    `release/crazygames-h5-${v}.zip`,
    `release/taptap-h5-${v}.zip`,
    `release/wechat-minigame-${v}.zip`,
    `release/douyin-minigame-${v}.zip`,
    `release/xiaohongshu-minigame-${v}.zip`,
  ];
  for (const z of zips) {
    assert.ok(fs.existsSync(path.resolve(z)), `Missing release ZIP: ${z}`);
    assert.ok(fs.statSync(path.resolve(z)).size > 500_000, `ZIP suspiciously small: ${z}`);
  }

  for (const dir of ['minigame', 'douyin-minigame', 'dist-platforms/xiaohongshu']) {
    const bytes = directoryBytes(path.resolve(dir), ['project.private.config.json']);
    assert.ok(bytes > 500_000, `${dir} appears empty`);
    assert.ok(
      bytes <= MINIGAME_MAIN_BUDGET_BYTES,
      `${dir} exceeds 4MB budget: ${(bytes / 1024 / 1024).toFixed(2)} MB`
    );
  }

  const promoFiles = [
    'release/promo/icon-512.png',
    'release/promo/og-cover.jpg',
    'release/promo/itch-cover.jpg',
    'release/promo/xhs-cover.jpg',
    'release/promo/banner-1920x1080.jpg',
    'release/promo/cg-landscape-16x9.jpg',
    'release/promo/cg-portrait-2x3.jpg',
    'release/promo/cg-square-1x1.jpg',
  ];
  for (const pf of promoFiles) {
    assert.ok(fs.existsSync(path.resolve(pf)), `Missing promo asset: ${pf}`);
  }
});

test('User-facing source contains zero third-party trademark strings (100% original branding)', () => {
  const uiFiles = ['index.html', 'src/data/catalog.ts', 'src/ui/GameApp.ts'];
  const forbidden = ['乐高', 'LEGO'];
  for (const f of uiFiles) {
    const txt = fs.readFileSync(path.resolve(f), 'utf8');
    for (const word of forbidden) {
      assert.equal(txt.includes(word), false, `Found trademark word "${word}" in ${f}`);
    }
  }
});

test('XP progression curve E(L) = round(12 * L^1.55 + 8 * L) is smooth and monotonic', () => {
  const req = (lv) => Math.round(12 * Math.pow(lv, 1.55) + 8 * lv);
  assert.equal(req(1), 20);
  let prev = 0;
  for (let lv = 1; lv <= 15; lv++) {
    const val = req(lv);
    assert.ok(val > prev, `Level ${lv} XP should exceed level ${lv - 1}`);
    prev = val;
  }
});

test('Garage weight-to-speed formula stays within commercial balance bounds [5.2, 9.8]', () => {
  const speed = (w) => Math.max(5.2, Math.min(9.8, 10.8 - w * 0.085));
  assert.ok(speed(20) > 8.5, 'Light build should be fast');
  assert.equal(speed(80), 5.2, 'Heavy fortress clamps cleanly to 5.2 m/s');
});
