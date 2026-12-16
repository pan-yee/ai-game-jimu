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
    import { loadouts, spriteIndex, STOCK } from './src/rally/Workshop';
    window.game={T,RallyCar,RallyScene,RallyRun,loadouts,spriteIndex,STOCK};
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
  // Render the share card from the actual showroom, using the same car and lights as play.
  if (process.argv.includes('--cover')) {
    const data = await page.evaluate(() => {
      const { RallyScene, RallyRun } = window.game;
      const mount = document.createElement('div');
      mount.style.cssText = 'width:1200px;height:630px';
      document.body.appendChild(mount);
      const lobby = new RallyScene(mount);
      lobby.render(new RallyRun(), 0.45, true);
      const out = document.createElement('canvas');
      out.width = 1200;
      out.height = 630;
      const c = out.getContext('2d');
      c.drawImage(mount.firstChild, 0, 0, 1200, 630);
      c.save();
      c.translate(296, 292);
      c.rotate(-0.081);
      c.transform(1, 0, -0.09, 1, 0, 0);
      c.lineJoin = 'round';
      c.textAlign = 'center';
      c.fillStyle = '#10274c';
      c.beginPath();
      c.roundRect(-126, -161, 252, 58, 11);
      c.fill();
      c.fillStyle = '#fff';
      c.font = '900 36px Microsoft YaHei';
      c.fillText('积木小队 2.0', 0, -119);
      c.font = '1000 116px Microsoft YaHei';
      c.lineWidth = 21;
      c.strokeStyle = '#10274c';
      for (const y of [32, 20]) c.strokeText('疯狂造车', 0, y);
      c.fillStyle = 'white';
      c.fillText('疯狂', -116, 20);
      c.fillStyle = '#ffde29';
      c.fillText('造车', 116, 20);
      c.beginPath();
      c.roundRect(-219, 71, 438, 68, 12);
      c.fillStyle = '#10274c';
      c.fill();
      c.beginPath();
      c.roundRect(-219, 64, 438, 68, 12);
      c.fillStyle = '#fff';
      c.fill();
      c.fillStyle = '#10274c';
      c.font = '900 35px Microsoft YaHei';
      c.fillText('一路拼装，撞碎终点城堡！', 0, 110);
      c.restore();
      lobby.dispose();
      return out.toDataURL('image/jpeg', 0.93);
    });
    writeFileSync(path.join(root, 'public', 'og-cover.jpg'), Buffer.from(data.split(',')[1], 'base64'));
  } else {
    const images = await page.evaluate((fleet) => {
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
      if (fleet) {
        const { loadouts, spriteIndex, STOCK } = window.game;
        atlas.width = 192 * 14;
        atlas.height = 144 * 13;
        renderer.setSize(384, 288);
        camera.aspect = 4 / 3;
        camera.fov = 47;
        camera.position.set(0, 5.5, 6);
        camera.lookAt(0, 1.05, 0);
        camera.updateProjectionMatrix();
        for (let paint = 0; paint < 4; paint++) {
          car.configure(paint + STOCK.slice(1));
          for (const route of loadouts)
            for (let damage = 0; damage < 3; damage++) {
              const i = spriteIndex(route, damage, paint);
              const run = new RallyRun();
              run.route = route;
              run.hits = damage;
              car.sync(run, false);
              car.update(0.55, 0, 0, 0, 0);
              renderer.render(scene, camera);
              pen.drawImage(renderer.domElement, (i % 14) * 192, Math.floor(i / 14) * 144, 192, 144);
            }
        }
        images['fleet.webp'] = atlas.toDataURL('image/webp', 0.88);
        renderer.dispose();
        car.dispose();
        return images;
      }
      for (let i = 0; i < 64; i++) {
        const lobby = i < 40;
        const part = lobby
          ? i < 20
            ? 'wide'
            : 'spring'
          : [null, 'wide', 'spring'][Math.floor((i - 40) / 8)];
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
      lobby.car.root.removeFromParent();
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
    }, process.argv.includes('--fleet'));
    for (const [name, data] of Object.entries(images)) {
      if (!data.startsWith('data:image/webp;base64,')) throw new Error('WebP export unavailable');
      writeFileSync(path.join(dir, name), Buffer.from(data.split(',')[1], 'base64'));
    }
  }
} finally {
  await browser.close();
}
