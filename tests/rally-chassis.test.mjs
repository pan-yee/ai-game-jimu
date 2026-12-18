import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { RallyCar } from './src/rally/RallyCar';
      export { Wreckage } from './src/rally/Wreckage';
      export { RallyRun } from './src/rally/RallyRun';
      export { stages } from './src/rally/TourStages';
      export { combinations } from './src/rally/Workshop';
      export { drawChassis, drawTrack } from './src/rally/CanvasTrack';`,
    resolveDir: process.cwd(),
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const { RallyCar, Wreckage, RallyRun, stages, combinations, drawChassis, drawTrack } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

function meshes(root) {
  const parts = [];
  root.traverseVisible((node) => {
    if (node.isMesh) parts.push(node);
  });
  return parts;
}

function vertices(root) {
  return meshes(root).reduce(
    (n, { geometry: g }) => n + Math.min(g.drawRange.count, g.attributes.position.count),
    0,
  );
}

const custom = { course: 0, design: '2333333333333333' };
const pose = (car, run, lobby = false) => {
  car.sync(run, lobby);
  car.update(0.5, 0, 0, 0, 0);
};

test('preview and racing reuse one extra mesh, preserve full custom roofs and release all cached kits', () => {
  const car = new RallyCar();
  car.configure(custom.design);
  car.setBadge(3);
  pose(car, new RallyRun(), true);
  const original = meshes(car.root);
  const kits = new Map();
  let disposed = 0;
  for (const chassis of [1, 2, 3, 2, 1]) {
    const preview = new RallyRun(undefined, false, custom, undefined, chassis);
    pose(car, preview, true);
    const mounted = meshes(car.root);
    assert.equal(mounted.length, original.length + 1);
    assert.ok(original.every((m) => mounted.includes(m)));
    const kit = mounted.find((m) => !original.includes(m));
    const g = kit.geometry;
    if (kits.has(chassis)) assert.equal(kit, kits.get(chassis));
    else g.addEventListener('dispose', () => disposed++);
    kits.set(chassis, kit);
    assert.equal(g.groups.length, 2);
    assert.ok(g.attributes.position.count < 6000);
    assert.ok(g.attributes.position.array.every(Number.isFinite));
    g.computeBoundingBox();
    assert.ok(g.boundingBox.max.x < 1.71 && g.boundingBox.min.x > -1.71);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i);
      assert.ok(!(x < 0.732 && y > 1.63 && z > -0.66 && z < 0.41), 'inside the roof grid');
      assert.ok(!(x < 0.9 && y < 0.96 && z > 1.61), 'blocking the turbine exhaust');
    }
    const race = new RallyRun(undefined, false, custom, stages[0], chassis);
    for (const route of combinations) {
      race.route = route;
      pose(car, race);
      assert.ok(meshes(car.root).includes(kit));
    }
    pose(car, new RallyRun());
    assert.deepEqual(meshes(car.root), original);
    pose(car, new RallyRun(undefined, false, null));
    assert.deepEqual(meshes(car.root), original);
  }
  assert.equal(new Set([...kits.values()].map((m) => m.geometry)).size, 3);
  assert.equal(disposed, 0);
  car.dispose();
  assert.equal(disposed, 3);
});

test('both frame-mounted sides break away once on the final hit and return on restart', (t) => {
  const car = new RallyCar();
  const wreck = new Wreckage();
  t.after(() => {
    wreck.dispose();
    car.dispose();
  });
  car.configure(custom.design);
  car.setBadge(3);
  for (const chassis of [1, 2, 3]) {
    const run = new RallyRun(undefined, false, custom, stages[0], chassis);
    for (const route of combinations) {
      run.route = route;
      pose(car, run);
      const intact = vertices(car.root);
      for (let hit = 1; hit <= 3; hit++) {
        const before = vertices(car.root);
        run.hits = hit;
        wreck.hit(car, run);
        pose(car, run);
        assert.equal(vertices(car.root) + vertices(wreck.root), before);
        assert.equal(car.root.visible, hit < 3);
        wreck.reset();
      }
      run.hits = 0;
      pose(car, run);
      assert.equal(vertices(car.root), intact);
    }
  }
});

test('canvas keeps chassis cues on both sides of the player without decorating ghosts or old runs', () => {
  const marks = [];
  const ctx = {
    fillRect(...rect) { marks.push([this.fillStyle, ...rect]); },
    save() {}, restore() {}, rotate() {}, translate() {}, scale() {}, fillText() {},
  };
  const accents = ['', '#00ebff', '#00f599', '#adff19'];
  for (const chassis of [0, 1, 2, 3]) {
    marks.length = 0;
    drawChassis(ctx, chassis);
    if (!chassis) assert.equal(marks.length, 0);
    for (const [, x, , width] of marks) assert.ok(x >= 0.79 || x + width <= -0.79);
    const run = new RallyRun(undefined, false, custom, stages[0], chassis);
    const ghost = { d: 9, x: 1, yaw: 0, hits: 0, route: '', air: 0 };
    for (const lobby of [true, false]) {
      for (const omit of [false, true]) {
        marks.length = 0;
        drawTrack(ctx, 800, 400, run, lobby, 'wide', 0, 0, omit, false, false, ghost);
        const colored = marks.filter(([color]) => accents.includes(color));
        if (chassis && !omit) {
          assert.ok(colored.some(([color, x]) => color === accents[chassis] && x > 0));
          assert.ok(colored.some(([color, x]) => color === accents[chassis] && x < 0));
        } else assert.equal(colored.length, 0);
      }
    }
  }
});
