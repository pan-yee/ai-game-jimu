import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/rally/Road';
      export * from './src/rally/RallyRun';
      export { STOCK } from './src/rally/Workshop';
      export { Track } from './src/rally/Track';
      export { Islands } from './src/rally/Islands';
      export { Matrix4, Vector3 } from 'three';
    `,
    resolveDir: process.cwd(),
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const {
  roadX,
  roadYaw,
  RallyRun,
  LENGTH,
  GATES,
  BRIDGE,
  CASTLE,
  sideOfSpring,
  STOCK,
  Track,
  Islands,
  Matrix4,
  Vector3,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const near = (a, b) => Math.abs(a - b) < 0.00005;
const runFor = (course) =>
  new RallyRun(undefined, false, course === undefined ? null : { course, design: STOCK });

test('course headings match the centreline, straighten at both ends and preserve legacy races', () => {
  const turns = [];
  for (const course of [undefined, 0, 1, 2]) {
    let previous = 0;
    let reversals = 0;
    for (let d = -14; d <= LENGTH + 10; d += 0.25) {
      const x = roadX(d, course),
        yaw = roadYaw(d, course);
      if (course === undefined || d <= 10 || d >= 346) {
        assert.equal(x, 0);
        assert.equal(yaw, 0);
      }
      assert.ok(Math.abs(x) <= 6.51 && Math.abs(yaw) < 0.47);
      const gradient = (roadX(d + 0.001, course) - roadX(d - 0.001, course)) / 0.002;
      assert.ok(near(yaw, -Math.atan(gradient)));
      if (Math.abs(yaw) > 0.01) {
        if (yaw * previous < 0) reversals++;
        previous = yaw;
      }
    }
    turns.push(reversals);
  }
  assert.equal(turns[0], 0);
  assert.ok(turns[1] >= 5 && turns[1] < turns[2] && turns[2] < turns[3]);
});

function instances(mesh, visit) {
  if (!mesh.isInstancedMesh) return;
  assert.ok(mesh.count <= mesh.instanceMatrix.count);
  const m = new Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    visit(m, mesh.geometry.attributes.position);
  }
}

test('road half-tiles share their real edges in world space, except the designed bridge gaps', () => {
  for (const course of [undefined, 0, 1, 2]) {
    const track = new Track(course);
    const tiles = new Set();
    track.root.traverse((mesh) =>
      instances(mesh, ({ elements: e }) => {
        if (!near(e[0], 7) || !near(e[5], 0.52) || !near(e[10], 2)) return;
        const d = -e[14] - 1;
        const side = Math.sign(e[12] - roadX(d + 1, course));
        for (const end of [0, 1]) {
          const center = e[12] + (0.5 - end) * e[8];
          assert.ok(near(center, roadX(d + 2 * end, course) + side * 3.5));
        }
        tiles.add(d + ':' + side);
      }),
    );
    for (let d = 0; d < LENGTH; d += 2) {
      for (const side of [-1, 1]) {
        const gap = GATES.some(
          (gate, i) => side === sideOfSpring(i) && d - gate >= BRIDGE.near && d - gate < BRIDGE.far,
        );
        assert.equal(tiles.has(d + ':' + side), !gap);
      }
    }
    track.dispose();
  }
});

test('rendered pickups, barriers and speed strips stay centred on simulation hitboxes', () => {
  for (const course of [undefined, 0, 1, 2]) {
    const track = new Track(course),
      run = runFor(course);
    const widths = { brick: 1.09, barrier: 2.78, boost: 3.4 };
    for (const item of run.items) {
      run.d = item.d - 4;
      track.update(run, 0.5, false);
      let found = false;
      for (const mesh of track.root.children)
        instances(mesh, ({ elements: e }) => {
          if (
            near(-e[14], item.d) &&
            near(e[12], roadX(item.d, course) + item.x) &&
            near(Math.hypot(e[0], e[2]), widths[item.kind])
          )
            found = true;
        });
      assert.ok(found, JSON.stringify({ course, item }));
    }
    track.dispose();
  }
});

test('shore and moving landmarks stay outside the racing corridor, including the jump camera', () => {
  const islands = new Islands(LENGTH);
  const vertex = new Vector3();
  for (const course of [0, 1, 2]) {
    const track = new Track(course),
      run = runFor(course);
    const check = (mesh) =>
      instances(mesh, (m, points) => {
        for (let i = 0; i < points.count; i++) {
          vertex.fromBufferAttribute(points, i).applyMatrix4(m);
          if (vertex.y < -0.5 || vertex.y > 9) continue;
          assert.ok(Math.abs(vertex.x - roadX(-vertex.z, course)) > 7.15);
        }
      });
    islands.update(0, 0, course);
    islands.root.traverse(check);
    // Remove gameplay objects so the transient batches contain only scenery.
    run.items.length = 0;
    run.route = 'SSS';
    for (run.d = 0; run.d < CASTLE - 64; run.d += 3) {
      track.update(run, run.d / 10, false);
      track.root.children.forEach(check);
    }
    track.dispose();
  }
  islands.dispose();
  assert.equal(islands.root.children.length, 0);
});

test('castle breakage propagates from the impact lane and steering cannot move debris', () => {
  const track = new Track(0),
    run = runFor(0);
  run.items.length = 0;
  run.d = CASTLE - 1.55;
  run.route = 'SSS';
  const bricks = () => {
    track.update(run, 0, false);
    const bottom = [];
    for (const mesh of track.root.children)
      instances(mesh, ({ elements: e }) => {
        if (near(e[5], 0.81) && near(e[13], 0.42)) bottom.push(Math.round(e[12]));
      });
    return bottom;
  };
  for (const lane of [4, -4]) {
    run.x = lane;
    run.smashed = run.smashAge = 0;
    assert.equal(bricks().length, 13);
    run.smashed = 3;
    run.smashAge = 0.045;
    const intact = bricks();
    assert.ok(intact.includes(-lane) && !intact.includes(lane));
    run.x = -lane;
    assert.deepEqual(bricks(), intact);
    run.smashAge = 0.28;
    assert.equal(bricks().length, 0);
  }
  track.dispose();
});
