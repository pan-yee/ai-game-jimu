import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const distDir = path.join(root, 'dist');
const portalDir = path.join(root, 'release', 'portal-h5');
const portalZip = path.join(root, 'release', `block-squad-h5-${pkg.version}.zip`);
const cgDir = path.join(root, 'release', 'crazygames-h5');
const cgZip = path.join(root, 'release', `crazygames-h5-${pkg.version}.zip`);

if (!fs.existsSync(distDir)) {
  throw new Error('dist/ not found. Run `npm run build` first.');
}

function zipDir(srcDir, dstZip) {
  if (fs.existsSync(dstZip)) fs.unlinkSync(dstZip);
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
      srcDir,
      dstZip,
    ],
    { stdio: 'inherit' }
  );
}

// 1. Standard zero-external-link Portal H5 ZIP (itch.io / Game Jolt / Poki)
fs.rmSync(portalDir, { recursive: true, force: true });
fs.mkdirSync(path.dirname(portalZip), { recursive: true });
fs.cpSync(distDir, portalDir, {
  recursive: true,
  filter: (src) => !src.endsWith('.audio.json'),
});
zipDir(portalDir, portalZip);
console.log(`Portal H5 ZIP ready (itch.io / Game Jolt / Poki): ${portalZip} (${(fs.statSync(portalZip).size / 1024).toFixed(1)} KB)`);

// 2. Dedicated CrazyGames SDK v3 ZIP (injects official sdk.crazygames.com/crazygames-sdk-v3.js)
fs.rmSync(cgDir, { recursive: true, force: true });
fs.cpSync(portalDir, cgDir, { recursive: true });
const cgIndex = path.join(cgDir, 'index.html');
const html = fs.readFileSync(cgIndex, 'utf8');
const injected = html.replace(
  '</head>',
  '    <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n  </head>'
);
fs.writeFileSync(cgIndex, injected, 'utf8');
zipDir(cgDir, cgZip);
console.log(`CrazyGames SDK v3 ZIP ready: ${cgZip} (${(fs.statSync(cgZip).size / 1024).toFixed(1)} KB)`);
