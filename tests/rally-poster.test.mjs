import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    export * from './src/rally/RallyPoster';
    export { RallyScene } from './src/rally/RallyScene';
    export * from './src/rally/DriverCoach';
    export * from './src/rally/PodiumView';
    export * from './src/rally/RallyCar';
    export { PerspectiveCamera, Vector3, Matrix4 } from 'three';
    export * from './src/rally/RallyRun';
    export * from './src/rally/TourStages';
    export * from './src/rally/Workshop';
  `,
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const {
  rallyPoster,
  RallyScene,
  podiumView,
  RallyCar,
  PerspectiveCamera,
  Vector3,
  Matrix4,
  DriverCoach,
  RallyRun,
  stages,
  sideOfSpring,
  carName,
  chassisNames,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

function finish(route = 'WSS', chassis = 2, miss = [1, 3]) {
  const r = new RallyRun(undefined, false, undefined, stages[0], chassis);
  const coach = new DriverCoach(r, false);
  let row = 0,
    last = null;
  for (let f = 0; f < 3600 && !r.over; f++) {
    const i = r.waitingGate;
    if (i >= 0 && !r.pending && r.fitDistance <= 12) r.choose(sideOfSpring(i) * (route[i] === 'S' ? 1 : -1));
    if (r.canTrick) r.trick();
    if (last !== r.targetLane) {
      last = r.targetLane;
      if (last !== null) r.tapLane(miss.includes(++row) ? (last ? 0 : 1) : Math.sign(last));
    }
    r.advance(1 / 60);
    coach.update(1 / 60);
  }
  assert.ok(r.finished);
  return { r, splits: coach.splits };
}

// No browser dependency. Capture the source rectangle, text, gate paints and PNG export order.
function surface(t) {
  const original = globalThis.document;
  t.after(() => {
    if (original) globalThis.document = original;
    else delete globalThis.document;
  });
  const calls = [],
    labels = [],
    marks = [];
  let ys = [];
  const ctx = {
    createLinearGradient() {
      return { addColorStop() {} };
    },
    fillRect() {},
    save() {},
    restore() {},
    transform() {},
    fillText(label) {
      labels.push(label);
    },
    drawImage(...args) {
      calls.push(args);
    },
    beginPath() {
      ys = [];
    },
    lineTo(x, y) {
      ys.push(y);
    },
    fill() {
      if (ys.length === 4 && Math.min(...ys) > 1100 && Math.max(...ys) - Math.min(...ys) > 50)
        marks.push(this.fillStyle);
    },
  };
  const output = {
    getContext: () => ctx,
    toDataURL(type) {
      calls.push(type);
      return 'data:image/png;base64,iVBORw0KGgo=';
    },
  };
  globalThis.document = { createElement: () => output };
  return { calls, labels, marks, ctx, output };
}

test('the poster captures synchronously, shows the actual result and leaves the live race unchanged', (t) => {
  const { r, splits } = finish();
  const before = r.result,
    items = r.items.map((item) => item.used);
  const src = { width: 780, height: 1688 };
  const { calls, labels, marks, output } = surface(t);
  const title = '无尽接力 · 第12棒';
  const url = rallyPoster(src, r, true, title, splits);
  assert.match(url, /^data:image\/png;base64,/);
  assert.equal(calls.length, 2);
  assert.equal(calls[0][0], src);
  assert.equal(calls[1], 'image/png');
  assert.deepEqual([output.width, output.height], [960, 1280]);
  for (const value of [
    title,
    carName(r.route),
    chassisNames[r.chassis] + '底盘',
    r.score,
    r.bricks,
    r.perfectCount,
    r.tricks,
    r.time.toFixed(2),
    r.boosts + '/6',
  ]) {
    assert.ok(labels.includes(String(value)), String(value));
  }
  assert.doesNotMatch(labels.join(''), /排名|超越|击败|冠军|全国|全球/);
  assert.notEqual(marks[0], marks[1]);
  assert.deepEqual(
    marks,
    splits.map((s) => (s === 'miss' ? marks[0] : marks[1])),
  );
  const expected = marks.slice();
  marks.length = 0;
  rallyPoster(src, r, true, title, Array(6).fill('wait'));
  assert.deepEqual(marks, expected);
  assert.deepEqual(r.result, before);
  assert.deepEqual(
    r.items.map((item) => item.used),
    items,
  );
});

test('WebGL podium framing and 2D finish lanes stay inside the picture without stretch', (t) => {
  const { calls } = surface(t);
  for (const route of ['SSS', 'WWW']) {
    const { r, splits } = finish(route, 0, []);
    for (const [width, height] of [
      [720, 1800],
      [780, 1688],
      [900, 1200],
      [900, 900],
      [1140, 1000],
      [1920, 1080],
      [2560, 840],
    ]) {
      for (const podium of [true, false])
        for (const lane of [-5.85, -4, 0, 4, 5.85]) {
          r.x = lane;
          const src = { width, height };
          assert.ok(rallyPoster(src, r, podium, '好友挑战', splits));
          const [, sx, sy, sw, sh, dx, dy, dw, dh] = calls.at(-2);
          assert.ok(sx >= 0 && sy >= 0 && sw > 0 && sh > 0);
          assert.ok(sx + sw <= width + 1e-6 && sy + sh <= height + 1e-6);
          assert.ok(Math.abs(sw / sh - dw / dh) < 1e-6);
          const view = podiumView(width / height, r.wings, r.wheels === 1);
          const cx = podium ? width * view.x : width / 2 + lane * Math.min(width / 16, height / 10);
          const cy = height * (podium ? view.y : 0.71);
          const px = dx + ((cx - sx) * dw) / sw,
            py = dy + ((cy - sy) * dh) / sh;
          assert.ok(
            px > 150 && px < 810 && py > 230 && py < 570,
            JSON.stringify({ route, width, height, podium, lane, px, py }),
          );
        }
    }
  }
});

test('the real tallest roof and wheel geometry fit above the portrait result sheet and inside the photo', (t) => {
  const { calls } = surface(t);
  const car = new RallyCar();
  car.configure('3'.repeat(16));
  const v = new Vector3();
  for (const route of ['SSS', 'SWW', 'WSS', 'WWW'])
    for (const hits of [0, 2]) {
      const { r, splits } = finish(route, 3, hits ? [1, 3] : []);
      car.sync(r, false);
      car.update(1, 0, 0, 0, 2);
      car.root.position.y = 0.045;
      car.root.updateMatrixWorld(true);
      for (const width of [410, 465, 553, 750, 1000, 1130])
        for (const angle of [-0.64, -0.4]) {
          const height = 1000,
            aspect = width / height;
          const { x, y, radius, fov } = podiumView(aspect, r.wings, r.wheels === 1);
          const cam = new PerspectiveCamera(fov, aspect, 0.1, 100);
          cam.position.set(radius * Math.sin(angle), 3.1, -radius * Math.cos(angle));
          cam.lookAt(0, 1.25, 0);
          cam.setViewOffset(aspect, 1, aspect * (0.5 - x), 0.5 - y, aspect, 1);
          cam.updateMatrixWorld();
          let top = 1,
            bottom = 0;
          car.root.traverseVisible((mesh) => {
            if (!mesh.isMesh) return;
            const pos = mesh.geometry.attributes.position;
            if (!pos) return;
            const m = new Matrix4()
              .multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
              .multiply(mesh.matrixWorld);
            for (let i = 0; i < pos.count; i++) {
              const sy = (1 - v.fromBufferAttribute(pos, i).applyMatrix4(m).y) / 2;
              top = Math.min(top, sy);
              bottom = Math.max(bottom, sy);
            }
          });
          const label = [route, hits, width, angle, top, bottom].join(' / ');
          assert.ok(top > 0.01 && bottom < 0.39, label);
          assert.ok(rallyPoster({ width, height }, r, true, '领奖台', splits));
          const [, , sy, , sh] = calls.at(-2);
          assert.ok(top * height > sy && bottom * height < sy + sh, label);
        }
    }
  car.dispose();
});

test('bad captures, denied exports, missing 2D contexts and unfinished races return no poster', (t) => {
  const { r, splits } = finish(),
    src = { width: 1080, height: 1920 };
  const { calls, ctx, output } = surface(t);
  const render = () => rallyPoster(src, r, true, '好友挑战', splits);
  assert.equal(rallyPoster(src, new RallyRun(), true, '', []), '');
  assert.equal(rallyPoster({ ...src, width: 0 }, r, true, '', []), '');
  assert.equal(calls.length, 0);
  const deny = () => {
    throw Error('unavailable');
  };
  output.toDataURL = () => 'data:,';
  assert.equal(render(), '');
  output.toDataURL = deny;
  assert.equal(render(), '');
  ctx.drawImage = deny;
  assert.equal(render(), '');
  output.getContext = () => null;
  assert.equal(render(), '');
});

test('the photo pass hides flying pieces and restores the live scene even on render failure', () => {
  const scene = Object.create(RallyScene.prototype);
  scene.flecks = { visible: true };
  scene.debris = { root: { visible: true } };
  let calls = 0;
  scene.render = (_run, dt, lobby, studio, podium) => {
    assert.deepEqual([dt, lobby, studio, podium], [0, false, false, true]);
    assert.equal(scene.flecks.visible, false);
    assert.equal(scene.debris.root.visible, false);
    if (++calls === 2) throw Error('context lost');
  };
  scene.renderPhoto({});
  assert.equal(scene.flecks.visible, true);
  assert.equal(scene.debris.root.visible, true);
  scene.flecks.visible = false;
  assert.throws(() => scene.renderPhoto({}), /context lost/);
  assert.equal(scene.flecks.visible, false);
  assert.equal(scene.debris.root.visible, true);
});
