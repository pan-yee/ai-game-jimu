import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { RallyCar } from './src/rally/RallyCar';
      export { Wreckage } from './src/rally/Wreckage';
      export { RallyRun } from './src/rally/RallyRun';
      export { combinations, patterns } from './src/rally/Workshop';
      export { roadX, roadYaw } from './src/rally/Road';`,
    resolveDir: process.cwd(),
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const { RallyCar, Wreckage, RallyRun, combinations, patterns, roadX, roadYaw } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

function meshes(root) {
  const list = [];
  root.traverseVisible((node) => {
    if (node.isMesh) list.push(node);
  });
  return list;
}
function vertices(root) {
  return meshes(root).reduce(
    (sum, { geometry }) => sum + Math.min(geometry.attributes.position.count, geometry.drawRange.count),
    0,
  );
}
function setup(t) {
  const car = new RallyCar();
  const wreck = new Wreckage();
  const run = new RallyRun();
  run.d = 98.97;
  run.speed = 9;
  run.route = 'W';
  const pose = () => {
    car.sync(run, false);
    car.update(0.5, run.speed, 0.3, 0, 0);
    car.root.position.set(run.x + roadX(run.d, 0), 0.045, -run.d);
    car.root.rotation.y = roadYaw(run.d, 0);
    car.root.updateMatrixWorld(true);
  };
  pose();
  t.after(() => {
    wreck.dispose();
    car.dispose();
  });
  return { car, wreck, run, pose };
}

test('all eight builds lose exactly the visible wheels and panels, then disassemble completely', (t) => {
  const { car, wreck, run, pose } = setup(t);
  car.setBadge(3);
  car.configure(patterns[3]);
  for (const route of combinations) {
    run.route = route;
    run.hits = 0;
    pose();
    const original = vertices(car.root);
    const intact = meshes(car.root);
    const wheel = intact.find((m) => intact.filter((w) => w.geometry === m.geometry).length === 4);
    assert.ok(wheel.geometry.attributes.position.count > 1000);
    for (const expected of [1, 2, 1]) {
      const before = vertices(car.root);
      const poses = meshes(car.root).filter((m) => m.geometry === wheel.geometry).map((m) => m.matrixWorld.clone());
      run.hits++;
      wreck.hit(car, run);
      assert.equal(vertices(car.root), before, 'the hit callback must not mutate the original car');
      wreck.root.updateMatrixWorld(true);
      const detached = meshes(wreck.root).filter((m) => m.geometry === wheel.geometry);
      assert.equal(detached.length, expected);
      for (const tyre of detached) {
        assert.ok(poses.some((p) => p.elements.every((n, i) => Math.abs(n - tyre.matrixWorld.elements[i]) < 1e-6)));
      }
      pose();
      assert.equal(vertices(car.root) + vertices(wreck.root), before);
      if (run.crashed) {
        assert.equal(car.root.visible, false);
        assert.ok(meshes(wreck.root).length > intact.length, 'the cabin, doors and modules should separate');
      }
      wreck.update(0.17);
      wreck.root.updateMatrixWorld(true);
      for (const m of meshes(wreck.root)) assert.ok(m.matrixWorld.elements.every(Number.isFinite));
      wreck.reset();
    }
    run.hits = 0;
    pose();
    assert.equal(vertices(car.root), original);
  }
});

test('legacy challenges keep their undamaged car and never throw duplicate parts', (t) => {
  const { car, wreck } = setup(t);
  const legacy = new RallyRun(undefined, false, null);
  car.sync(legacy, false);
  car.update(0.5, 0, 0, 0, 0);
  const original = vertices(car.root);
  for (let hits = 1; hits <= 3; hits++) {
    legacy.hits = hits;
    wreck.hit(car, legacy);
    car.sync(legacy, false);
    car.update(0.5, 0, 0, 0, 0);
    assert.equal(wreck.root.children.length, 0);
    assert.equal(vertices(car.root), original);
  }
});

test('directional hit, ballistic arc, rebound and rolling agree on a bend at 10 and 90 fps', (t) => {
  function simulate(side, fps) {
    const { car, run, wreck } = setup(t);
    const wall = run.items.find((i) => i.kind === 'barrier' && i.d === 100);
    wall.used = true;
    wall.x = side;
    run.hits++;
    wreck.hit(car, run);
    const wheel = meshes(wreck.root)[0];
    const points = [wheel.position.clone()];
    for (let i = 0; i < 10; i++) {
      for (let j = 0; j < fps / 10; j++) wreck.update(1 / fps);
      points.push(wheel.position.clone());
    }
    return points;
  }
  const low = simulate(1, 10);
  const high = simulate(1, 90);
  const opposite = simulate(-1, 90);
  assert.ok(low[2].x < opposite[2].x - 0.5);
  assert.ok(low[2].z < low[0].z);
  assert.ok(low[2].y > low[0].y && low[4].y < low[3].y);
  assert.ok(low[6].y > low[5].y && low[7].y > low[8].y);
  assert.ok(low[10].distanceTo(low[9]) > 0.05);
  for (let i = 0; i < low.length; i++) assert.ok(low[i].distanceTo(high[i]) < 1e-5);
});

test('cleanup releases temporary panels without invalidating shared tyre geometry or paint', (t) => {
  const { car, wreck, run } = setup(t);
  const originals = new Set(meshes(car.root).map((m) => m.geometry));
  let disposed = 0;
  for (const geometry of originals) geometry.addEventListener('dispose', () => disposed++);
  run.hits = 1;
  for (const reset of [false, true]) {
    wreck.hit(car, run);
    let panels = 0;
    for (const { geometry } of meshes(wreck.root)) {
      if (!originals.has(geometry)) geometry.addEventListener('dispose', () => panels++);
    }
    if (reset) wreck.reset();
    else wreck.update(2);
    assert.equal(panels, 1);
    assert.equal(disposed, 0);
    assert.equal(wreck.root.children.length, 0);
  }
});

test('bronze, silver and gold each add a distinct kit in one draw without replacing the roof', (t) => {
  const { car, pose } = setup(t);
  car.configure(patterns[1]);
  pose();
  const original = meshes(car.root);
  let size = 0, disposed = 0;
  for (const rank of [1, 2, 3]) {
    car.setBadge(rank);
    const mounted = meshes(car.root);
    assert.equal(mounted.length, original.length + 1);
    assert.ok(original.every((m) => mounted.includes(m)));
    const kit = mounted.find((m) => !original.includes(m));
    assert.ok(kit.geometry.attributes.position.count > size);
    size = kit.geometry.attributes.position.count;
    kit.geometry.addEventListener('dispose', () => disposed++);
    car.setBadge(rank);
    assert.ok(meshes(car.root).includes(kit));
  }
  car.setBadge(0);
  assert.equal(disposed, 3);
  assert.deepEqual(meshes(car.root), original);
});
