import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'release', 'taptap-h5');
const zipPath = path.join(root, 'release', `taptap-h5-${pkg.version}.zip`);

if (!fs.existsSync(distDir)) {
  throw new Error('dist/ not found. Run `npm run build` first.');
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(path.dirname(zipPath), { recursive: true });
fs.cpSync(distDir, outDir, {
  recursive: true,
  filter: (src) => !src.endsWith('.audio.json'),
});

const gameJson = {
  deviceOrientation: 'landscape',
  showStatusBar: false,
  networkTimeout: {
    request: 30000,
    connectSocket: 30000,
    uploadFile: 30000,
    downloadFile: 30000,
  },
};

const tapManifest = {
  name: '积木小队',
  short_name: '积木小队',
  version: pkg.version,
  orientation: 'landscape',
  minPlatformVersion: '2.4.0',
  entry: 'index.html',
};

fs.writeFileSync(path.join(outDir, 'game.json'), JSON.stringify(gameJson, null, 2) + '\n', 'utf8');
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(tapManifest, null, 2) + '\n', 'utf8');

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
console.log(`TapTap H5 ZIP ready: ${zipPath} (${kb} KB)`);
