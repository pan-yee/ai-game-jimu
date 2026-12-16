// A portable local preview. Keep the web build separate for real hosting.
import path from 'node:path';
import fs from 'node:fs';
import esbuild from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const dest = path.join(root, 'dist-platforms', 'offline');
const { outputFiles } = await esbuild.build({
  absWorkingDir: root,
  entryPoints: ['src/main.ts'],
  outdir: dest,
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
  legalComments: 'inline',
});
const mime = { mp3: 'audio/mpeg', jpg: 'image/jpeg', webp: 'image/webp', png: 'image/png' };
function inline(source) {
  return source.replace(/\.\/(?:assets|audio)\/[\w./-]+\.(mp3|jpg|webp|png)\b/g, (file, ext) => {
    const payload = fs.readFileSync(path.join(root, 'public', file)).toString('base64');
    return 'data:' + mime[ext] + ';base64,' + payload;
  });
}
const js = inline(outputFiles.find((f) => f.path.endsWith('.js')).text).replace(
  /<\/script/gi,
  '<\\/script',
);
const css = inline(outputFiles.find((f) => f.path.endsWith('.css')).text);
const shell = fs
  .readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace(/<link [^>]*>|<meta [^>]*image[^>]*>/g, '')
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(/<script type="module"[^>]+><\/script>/, () => '<script>' + js + '</script>');
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(path.join(dest, '积木小队-极速拼装.html'), shell);
console.log('Portable preview:', dest);
