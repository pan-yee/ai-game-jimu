// Rebuild the low-end Canvas fallback from the game's own Three.js assets.
// Needs Playwright + Chrome only when regenerating the art, not for packaging.
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir = path.join(root, 'src/minigame/atlas');
mkdirSync(dir, { recursive: true });
const bundle = buildSync({
  stdin: {
    resolveDir: root,
    contents: `
    import * as T from 'three';
    import { RallyCar } from './src/rally/RallyCar';
    import { RallyScene } from './src/rally/RallyScene';
    import { RallyRun } from './src/rally/RallyRun';
    window.game={T,RallyCar,RallyScene,RallyRun};
  `,
  },
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  target: 'es2020',
}).outputFiles[0].text;
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle });
  const images = await page.evaluate(() => {
    const { T, RallyCar, RallyScene, RallyRun } = window.game;
    const images = {};
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    const scene = new T.Scene(),
      car = new RallyCar();
    const key = new T.DirectionalLight(0xfff3de, 2.03);
    key.position.set(-6, 10, 5);
    const rim = new T.DirectionalLight(0xeefbff, 1.06);
    rim.position.set(4, 5, -6);
    scene.add(new T.HemisphereLight(0xf7fcff, 0xffdcad, 1.53), key, rim, car.root);
    const w = 256,
      h = 224;
    const atlas = document.createElement('canvas');
    atlas.width = w * 8;
    atlas.height = h * 8;
    const pen = atlas.getContext('2d');
    const camera = new T.PerspectiveCamera(39, w / h, 0.1, 80);
    renderer.setSize(w * 2, h * 2);
    for (let i = 0; i < 64; i++) {
      const lobby = i < 40;
      const part = lobby ? (i < 20 ? 'wide' : 'spring') : [null, 'wide', 'spring'][Math.floor((i - 40) / 8)];
      camera.position.set(0, lobby ? 4.6 : 5.5, lobby ? -6.3 : 6);
      camera.lookAt(0, part ? 1.22 : 0.93, 0);
      car.setPart(null);
      car.setPart(part);
      car.update(0.45, 0, 0, 0, 0);
      car.root.rotation.y = lobby ? -0.66 + ((i % 20) * Math.PI) / 10 : ((i % 8) - 4) * 0.09;
      renderer.render(scene, camera);
      pen.drawImage(renderer.domElement, (i % 8) * w, Math.floor(i / 8) * h, w, h);
    }
    images['cars.webp'] = atlas.toDataURL('image/webp', 0.93);
    renderer.dispose();
    car.dispose();
    const mount = document.createElement('div');
    document.body.appendChild(mount);
    const lobby = new RallyScene(mount);
    lobby.car.root.visible = false;
    for (const [width, height, name] of [
      [1440, 720, 'track'],
      [720, 1440, 'vertical'],
    ]) {
      mount.style.cssText = 'width:' + width + 'px;height:' + height + 'px';
      lobby.resize();
      lobby.render(new RallyRun(), 0.25, true);
      images[name + '.webp'] = mount.firstChild.toDataURL('image/webp', 0.9);
    }
    lobby.dispose();
    return images;
  });
  for (const [name, data] of Object.entries(images)) {
    if (!data.startsWith('data:image/webp;base64,')) throw new Error('WebP export unavailable');
    writeFileSync(path.join(dir, name), Buffer.from(data.split(',')[1], 'base64'));
  }
} finally {
  await browser.close();
}
