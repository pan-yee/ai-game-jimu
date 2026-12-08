import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkBytes, directoryBytes, MINIGAME_MAIN_BUDGET_BYTES } from './package-budget.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const distDir = path.join(root, 'dist');

const VALID = ['wechat', 'douyin', 'xiaohongshu'];

export function buildTarget(target, options = {}) {
  if (!VALID.includes(target)) {
    throw new Error(`Unsupported target "${target}". Expected one of: ${VALID.join(', ')}`);
  }
  if (!fs.existsSync(distDir)) {
    throw new Error('dist/ not found. Run `npm run build` first.');
  }

  const OUT_DIRS = {
    wechat: path.join(root, 'minigame'),
    douyin: path.join(root, 'douyin-minigame'),
    xiaohongshu: path.join(root, 'dist-platforms', 'xiaohongshu'),
  };

  const outDir = OUT_DIRS[target];
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(path.join(root, 'release'), { recursive: true });

  // 1. Copy production web assets & runtime BGM (exclude dev metadata & non-minigame headers)
  fs.cpSync(distDir, outDir, {
    recursive: true,
    filter: (src) =>
      !src.endsWith('.audio.json') &&
      !src.endsWith('_headers') &&
      !src.endsWith('.nojekyll') &&
      !src.endsWith('manifest.webmanifest'),
  });

  // 2. Copy unified mini-game PlatformManager
  fs.copyFileSync(path.join(root, 'platform', 'PlatformManager.js'), path.join(outDir, 'PlatformManager.js'));

  // 3. Emit platform-specific entry game.js & manifests
  const sdkGlobal = target === 'wechat' ? 'wx' : target === 'douyin' ? 'tt' : 'xhs';
  const distAssetsDir = path.join(outDir, 'assets');
  const mainJsBundle = fs.existsSync(distAssetsDir)
    ? fs.readdirSync(distAssetsDir).find((f) => /^index-.*\.js$/.test(f)) || ''
    : '';
  const entryJs = `'use strict';
const { PlatformManager } = require('./PlatformManager');
const sdk = typeof ${sdkGlobal} !== 'undefined' ? ${sdkGlobal} : null;
const pm = new PlatformManager('${target}', sdk);
pm.initShare('积木小队：5×5自由拼装战车，0.25秒完美弹反炸碎巨型Boss！', './og-cover.jpg');
if (typeof globalThis !== 'undefined') {
  globalThis.__BLOCK_SQUAD_PLATFORM__ = pm;
}
// Boot web bundle when running in a DOM/WebGL-compatible runtime
if (typeof document !== 'undefined' && '${mainJsBundle}') {
  require('./assets/${mainJsBundle}');
}
`;
  fs.writeFileSync(path.join(outDir, 'game.js'), entryJs, 'utf8');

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
      appid: options.appid || process.env.WECHAT_APPID || 'touristappid',
      projectname: 'block-squad-jimu-wechat',
    };
    fs.writeFileSync(path.join(outDir, 'project.config.json'), JSON.stringify(wxCfg, null, 2) + '\n', 'utf8');
  } else if (target === 'douyin') {
    const ttCfg = {
      projectname: 'block-squad-jimu-douyin',
      appid: 'tt_placeholder_appid',
      compileType: 'game',
      setting: { urlCheck: false, es6: true, minified: true },
    };
    fs.writeFileSync(path.join(outDir, 'project.tt.json'), JSON.stringify(ttCfg, null, 2) + '\n', 'utf8');
  } else if (target === 'xiaohongshu') {
    const xhsCfg = {
      projectname: 'block-squad-jimu-xhs',
      appid: 'testXhsAppId',
      compileType: 'game',
      setting: { es6: true, minified: true, urlCheck: false },
    };
    fs.writeFileSync(path.join(outDir, 'project.config.json'), JSON.stringify(xhsCfg, null, 2) + '\n', 'utf8');
  }

  // 4. Enforce strict 4MB mini-game main package budget
  const totalBytes = directoryBytes(outDir, ['project.private.config.json']);
  checkBytes(`${target} mini-game`, totalBytes, MINIGAME_MAIN_BUDGET_BYTES);

  // 5. Zip package into release/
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
        '            zf.write(full, arc)',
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const targetArg = process.argv.find((a) => a.startsWith('--target='));
  const target = targetArg ? targetArg.split('=')[1] : 'wechat';
  if (target === 'all') {
    for (const t of VALID) buildTarget(t);
  } else {
    buildTarget(target);
  }
}
