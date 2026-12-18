import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { stages } from './src/rally/TourStages';
      export { worlds, cssHex } from './src/rally/TourWorlds';
      export { RallyRun, LENGTH, CASTLE } from './src/rally/RallyRun';
      export { roadX } from './src/rally/Road';
      export { Track } from './src/rally/Track';
      export { Islands } from './src/rally/Islands';
      export { drawTrack } from './src/rally/CanvasTrack';
      export { Matrix4, Vector3 } from 'three';`,
    resolveDir: process.cwd(),
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const { stages, worlds, cssHex, RallyRun, LENGTH, CASTLE, roadX, Track, Islands, drawTrack, Matrix4, Vector3 } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

function visit(mesh, inspect) {
  if (!mesh.isInstancedMesh) return;
  assert.ok(mesh.count <= mesh.instanceMatrix.count, 'no overflow of the shared instance pool');
  const matrix = new Matrix4();
  for (let n = 0; n < mesh.count; n++) {
    mesh.getMatrixAt(n, matrix);
    assert.ok(matrix.elements.every(Number.isFinite));
    inspect(matrix, mesh.geometry.attributes.position);
  }
}

test('worlds on a shared course swap their scenery, release old batches and keep the road clear', () => {
  const islands = new Islands(LENGTH);
  assert.equal(new Set(worlds.map((w) => w.name)).size, 8);
  assert.equal(new Set(worlds.map((w) => w.sky[1])).size, 8);
  const vertex = new Vector3();
  let pending = 0;
  for (const world of [0, 2, 4, 6, 1, 5, 3, 7]) {
    const { course } = stages[world * 8];
    islands.update(0, 0, course, world);
    assert.equal(pending, 0);
    assert.equal(islands.root.children[0].material.uniforms.world.value, world);
    islands.root.traverse((mesh) => {
      if (!mesh.isInstancedMesh) return;
      pending++;
      mesh.addEventListener('dispose', () => pending--);
      visit(mesh, (m, points) => {
        for (let i = 0; i < points.count; i++) {
          vertex.fromBufferAttribute(points, i).applyMatrix4(m);
          if (vertex.y < -0.5 || vertex.y > 9) continue;
          const distance = Math.abs(vertex.x - roadX(-vertex.z, course));
          assert.ok(distance > 7.15, worlds[world].name + ' at ' + vertex.toArray());
        }
      });
    });
    assert.ok(pending > 0);
  }
  islands.update(0, 0, 2);
  assert.equal(pending, 0);
  assert.equal(islands.root.children[0].material.uniforms.world.value, -1);
  islands.dispose();
});

// No gradients or offscreen canvases are required by the mini-game fallback.
function canvas(run, reduced = false) {
  const rects = [];
  const rotations = [];
  const ctx = {
    fillRect(x, y, w, h) {
      assert.ok([x, y, w, h].every(Number.isFinite));
      rects.push({ color: this.fillStyle, x: x + w / 2, w });
    },
    save() {}, restore() {}, fillText() {}, translate() {}, scale() {},
    rotate(angle) { rotations.push(angle); },
  };
  drawTrack(ctx, 800, 400, run, false, 'wide', 0, 1, true, false, reduced);
  return { rects, rotations };
}

test('all 384 tour gates line up in WebGL and canvas, including across repeated course ids', () => {
  assert.equal(stages.length, 64);
  for (let world = 0; world < worlds.length; world++) {
    const track = new Track(stages[world * 8].course, world);
    for (const stage of stages.filter((s) => s.world === world)) {
      const run = new RallyRun(undefined, false, undefined, stage, 2);
      const gates = run.items.filter((item) => item.kind === 'boost');
      assert.equal(gates.length, 6);
      for (const item of gates) {
        run.d = item.d - 4;
        track.update(run, 1, false);
        const x = roadX(item.d, stage.course) + item.x;
        let found = false;
        for (const mesh of track.root.children) {
          visit(mesh, ({ elements: m }) => {
            if (Math.abs(m[0] - 3.4) < 1e-5 && Math.abs(m[12] - x) < 1e-5 && Math.abs(m[14] + item.d) < 1e-5)
              found = true;
          });
        }
        assert.ok(found, stage.title);
        const { rects } = canvas(run);
        const expected = 400 + (x - roadX(run.d, stage.course)) * 30;
        assert.ok(rects.some((r) => r.color === '#02ba96' && Math.abs(r.x - expected) < 1e-5));
        assert.ok(rects.some((r) => r.color === cssHex(worlds[world].road[0])));
      }
    }
    track.dispose();
  }
});

test('castle ejects from the impact point, damage affects travel, reduced motion suppresses spin', () => {
  const stage = stages.at(-1);
  const track = new Track(stage.course, stage.world);
  const run = new RallyRun(undefined, false, undefined, stage);
  Object.assign(run, { route: 'SSS', d: CASTLE, x: -4, smashed: 3, smashAge: 0.16 });
  run.items.length = 0;
  function pose(hits, reduced = false) {
    run.hits = hits;
    track.update(run, 3, false, reduced);
    const wall = [];
    visit(track.root.children[0], ({ elements: m }) => wall.push(m.slice()));
    return wall;
  }
  const intact = pose(0);
  const damaged = pose(2);
  assert.ok(intact.length > 60 && damaged.length === intact.length);
  assert.notDeepEqual(damaged, intact);
  assert.ok(pose(2, true).every((m) => m[1] === 0 && m[2] === 0 && m[4] === 0));
  assert.ok(canvas(run).rotations.length > 0);
  assert.equal(canvas(run, true).rotations.length, 0);
  run.smashAge = 0.25;
  assert.equal(pose(2, true).length, 0);
  for (run.smashAge = 0.28; run.smashAge < 1.9; run.smashAge += 0.04) pose(2);
  assert.equal(pose(2).length, 0);
  track.dispose();
});
