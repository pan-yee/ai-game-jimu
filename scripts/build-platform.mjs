import fs from 'node:fs';
import { buildSync } from 'esbuild';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkBytes, directoryBytes, MINIGAME_MAIN_BUDGET_BYTES } from './package-budget.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const publicDir = path.join(root, 'public');

const VALID = ['wechat', 'douyin', 'xiaohongshu'];

export function buildTarget(target, options = {}) {
  if (!VALID.includes(target)) {
    throw new Error(`Unsupported target "${target}". Expected one of: ${VALID.join(', ')}`);
  }
  const OUT_DIRS = {
    wechat: path.join(root, 'minigame'),
    douyin: path.join(root, 'douyin-minigame'),
    xiaohongshu: path.join(root, 'dist-platforms', 'xiaohongshu'),
  };

  const outDir = OUT_DIRS[target];
  const totalBytes = writeMiniPackage(target, outDir, options);
  fs.mkdirSync(path.join(root, 'release'), { recursive: true });
  const zipPath = path.join(root, 'release', `${target}-minigame-${pkg.version}.zip`);
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
  execFileSync(
    'python',
    [
      '-c',
      [
        'import os, sys, zipfile',
        'src, dst = sys.argv[1], sys.argv[2]',
        'with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:',
        '    for dp, _, fns in sorted(os.walk(src)):',
        '        for fn in sorted(fns):',
        '            full = os.path.join(dp, fn)',
        '            arc = os.path.relpath(full, src).replace(os.sep, "/")',
        '            if arc in {"rally.js","game.js","game.json","PlatformManager.js","project.config.json","project.tt.json","og-cover.jpg","audio/bgm_battle.mp3","audio/bgm_lobby.mp3","audio/bgm_boss.mp3","atlas/cars.webp","atlas/fleet.webp","atlas/track.webp","atlas/vertical.webp"}:',
        '                zf.write(full, arc)',
      ].join('\n'),
      outDir,
      zipPath,
    ],
    { stdio: 'inherit' }
  );

  const kb = (fs.statSync(zipPath).size / 1024).toFixed(1);
  console.log(`Built ${target} mini-game -> ${outDir} & ${zipPath} (${kb} KB)`);
  return { outDir, zipPath, totalBytes };
}

// Tests build in a separate folder so a fresh checkout needs no ignored output.
export function writeMiniPackage(target, outDir, options = {}) {
  if (!VALID.includes(target)) throw new Error('Invalid mini-game platform');
  // Compile before replacing any working package. Native hosts have no HTML entry or ESM loader.
  const bundle = buildSync({
    entryPoints: [path.join(root, 'src/minigame/RallyMini.ts')],
    bundle: true, write: false, platform: 'neutral', mainFields: ['module', 'main'],
    format: 'cjs', target: 'es2019', minify: true, legalComments: 'inline',
  }).outputFiles[0].contents;
  fs.mkdirSync(outDir, { recursive: true });
  // Only replace generated assets. Keep local developer settings out of the archive.
  for (const name of ['assets', 'audio', 'index.html', 'icon-512.png', 'favicon.png']) {
    fs.rmSync(path.join(outDir, name), { recursive: true, force: true });
  }
  fs.writeFileSync(path.join(outDir, 'rally.js'), bundle);
  fs.copyFileSync(path.join(publicDir, 'og-cover.jpg'), path.join(outDir, 'og-cover.jpg'));
  fs.mkdirSync(path.join(outDir,'atlas'), { recursive: true });
  for (const file of ['cars.webp','fleet.webp','track.webp','vertical.webp']) {
    fs.copyFileSync(path.join(root,'src/minigame/atlas',file), path.join(outDir,'atlas',file));
  }
  fs.mkdirSync(path.join(outDir, 'audio'), { recursive: true });
  for (const track of ['lobby','battle','boss']) {
    const file = 'audio/bgm_' + track + '.mp3';
    fs.copyFileSync(path.join(publicDir, file), path.join(outDir, file));
  }
  for (const vo of ['launch','boss','victory']) {
    const file = 'audio/vo_' + vo + '.mp3';
    const src = path.join(publicDir, file);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(outDir, file));
  }
  fs.copyFileSync(path.join(root, 'platform', 'PlatformManager.js'), path.join(outDir, 'PlatformManager.js'));

  const sdkGlobal = target === 'wechat' ? 'wx' : target === 'douyin' ? 'tt' : 'xhs';
  const entryJs = `'use strict';
const { PlatformManager } = require('./PlatformManager');
const sdk = typeof ${sdkGlobal} !== 'undefined' ? ${sdkGlobal} : null;
const pm = new PlatformManager('${target}', sdk);
pm.initShare('积木小队 · 疯狂造车！拼装赛车冲破城堡，你能穿过六道绿门吗？', './og-cover.jpg');
if (typeof globalThis !== 'undefined') {
  globalThis.__BLOCK_SQUAD_PLATFORM__ = pm;
}
require('./rally.js').startMiniRally(pm);
`;
  fs.writeFileSync(path.join(outDir, 'game.js'), entryJs, 'utf8');

  const projectPath = path.join(outDir, target === 'douyin' ? 'project.tt.json' : 'project.config.json');
  const existingId = fs.existsSync(projectPath) && JSON.parse(fs.readFileSync(projectPath, 'utf8')).appid;
  const gameJson = {
    deviceOrientation: 'landscape',
    showStatusBar: false,
    networkTimeout: {
      request: 15000,
      connectSocket: 15000,
      uploadFile: 15000,
      downloadFile: 15000,
    },
  };
  fs.writeFileSync(path.join(outDir, 'game.json'), JSON.stringify(gameJson, null, 2) + '\n', 'utf8');

  if (target === 'wechat') {
    const wxCfg = {
      description: '积木小队 Block Squad — 微信小游戏发布包',
      setting: { urlCheck: true, es6: true, enhance: true, postcss: true, minified: true },
      compileType: 'game',
      libVersion: '3.7.0',
      appid: options.appid || process.env.WECHAT_APPID || existingId || 'touristappid',
      projectname: 'block-squad-jimu-wechat',
    };
    fs.writeFileSync(path.join(outDir, 'project.config.json'), JSON.stringify(wxCfg, null, 2) + '\n', 'utf8');
  } else if (target === 'douyin') {
    const ttCfg = {
      projectname: 'block-squad-jimu-douyin',
      appid: options.appid || existingId || 'tt_placeholder_appid',
      compileType: 'game',
      setting: { urlCheck: false, es6: true, minified: true },
    };
    fs.writeFileSync(path.join(outDir, 'project.tt.json'), JSON.stringify(ttCfg, null, 2) + '\n', 'utf8');
  } else if (target === 'xiaohongshu') {
    const xhsCfg = {
      projectname: 'block-squad-jimu-xhs',
      appid: options.appid || existingId || 'testXhsAppId',
      compileType: 'game',
      setting: { es6: true, minified: true, urlCheck: false },
    };
    fs.writeFileSync(path.join(outDir, 'project.config.json'), JSON.stringify(xhsCfg, null, 2) + '\n', 'utf8');
  }

  // Enforce strict 4MB mini-game main package budget
  const totalBytes = directoryBytes(outDir, ['project.private.config.json']);
  checkBytes(`${target} mini-game`, totalBytes, MINIGAME_MAIN_BUDGET_BYTES);

  return totalBytes;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const targetArg = process.argv.find((a) => a.startsWith('--target='));
  const target = targetArg ? targetArg.split('=')[1] : 'wechat';
  if (target === 'all') {
    for (const t of VALID) buildTarget(t);
  } else {
    buildTarget(target);
  }
}
