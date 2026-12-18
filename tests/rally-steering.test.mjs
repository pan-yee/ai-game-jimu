import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents:
      "export * from './src/rally/RallyRun'; export { combinations, STOCK } from './src/rally/Workshop';",
    resolveDir: process.cwd(),
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const { RallyRun, GATES, FENCES, gateLane, sideOfSpring, combinations, STOCK } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

const dt = 1 / 120;
function firstSplit(course, side, offset) {
  const run = new RallyRun(undefined, false, course === null ? null : { course, design: STOCK });
  for (let i = 0; i < 2400 && run.offset < offset; i++) {
    if (run.waitingGate === 0 && run.fitDistance <= 12) run.choose(side);
    run.advance(dt);
  }
  assert.ok(run.offset >= offset);
  return run;
}

test('an early inward tap or drag hugs the divider without a delayed lane change', () => {
  for (const side of [-1, 1]) {
    for (const action of ['opposite', 'middle', 'drag']) {
      const r = firstSplit(0, side, 1);
      if (action === 'drag') r.steer(-side * 5.7);
      else r.tapLane(action === 'middle' ? 0 : -side);
      assert.ok(r.innerLine && r.queuedLane === null);
      while (r.offset < 55) {
        r.advance(dt);
        assert.ok(r.x * side >= 1.5);
        assert.equal(r.queuedLane, null);
      }
      assert.equal(r.lane, null);
      assert.equal(r.innerLine, false);
      assert.ok(r.x * side < 1.51);
      r.tapLane(-side);
      r.advance(0.6);
      assert.ok(r.x * side < -3.5);
    }
  }
});

test('the green arrow opens a replaceable exit choice without forfeiting the last split pickup', () => {
  for (const side of [-1, 1]) {
    for (const exit of [-1, 0, 1]) {
      const r = firstSplit(1, side, 42),
        reference = firstSplit(1, side, 42);
      assert.notEqual(r.targetLane, null);
      r.tapLane(0);
      assert.equal(r.queuedLane, 0);
      r.steer(-side * 4);
      assert.equal(r.queuedLane, -side);
      r.tapLane(exit);
      while (r.offset < 47) {
        assert.equal(r.queuedLane, exit);
        assert.equal(r.innerLine, false);
        assert.equal(r.target, reference.target);
        r.advance(dt);
        reference.advance(dt);
        assert.equal(r.x, reference.x);
      }
      assert.equal(r.bricks, reference.bricks);
      assert.equal(r.target, 4 * exit);
      assert.equal(r.queuedLane, null);
      r.advance(1);
      assert.ok(Math.abs(r.x - exit * 4) < 1);
    }
  }
  const classic = firstSplit(null, 1, 43);
  classic.tapLane(-1);
  assert.equal(classic.queuedLane, null);
  assert.equal(classic.innerLine, false);
  assert.equal(classic.target, -3.5);
  classic.advance(2);
  assert.ok(classic.x > 0);
});

test('glacier drift is tyre-dependent, bounded at the rail and can reverse immediately there', () => {
  const positions = [];
  for (const side of [-1, 1]) {
    const r = firstSplit(1, side, 47);
    r.steer(-side * 5.85);
    r.advance(0.1);
    positions.push(r.x * side);
    for (let i = 0; i < 140 && Math.abs(r.x) < 5.85; i++) {
      r.advance(dt);
      assert.ok(Math.abs(r.x) <= 5.85);
      assert.ok(Math.abs(r.yaw) <= 1);
    }
    assert.equal(r.x, -side * 5.85);
    r.tapLane(side);
    r.advance(dt);
    assert.ok(Math.abs(r.x) < 5.85);
  }
  assert.ok(positions[0] > positions[1], 'wide tyres gain lateral grip sooner');
});

test('green borders and adjacent red barriers resolve to exactly one outcome', () => {
  for (const course of [0, 2]) {
    const open = gateLane(course, 0, 0);
    const row = GATES[0] + FENCES[0];
    for (const sign of [-1, 1]) {
      for (const margin of [1.94, 1.95, 1.96, 2, 2.04, 2.05, 2.06, 5.85]) {
        const r = firstSplit(course, -1, FENCES[0] - 1.4);
        // Hold a precise lateral coordinate for the substep that crosses the row.
        r.x = sign * margin;
        r.steer(r.x);
        r.advance(0.1);
        const used = r.items.filter((item) => item.d === row && item.used);
        assert.equal(used.length, 1);
        assert.equal(r.boosts + r.hits, 1);
        assert.equal(r.boosts, Number(Math.abs(r.x - open) <= 2.05));
        assert.equal(used[0].kind, r.boosts ? 'boost' : 'barrier');
      }
    }
  }
});

function drive(course, route, fps, delay) {
  const r = new RallyRun(undefined, false, { course, design: STOCK });
  let last = null,
    tapAt = -1;
  for (let i = 0; !r.over && i < fps * 70; i++) {
    const gate = r.waitingGate;
    if (gate >= 0 && !r.pending && r.fitDistance <= 12)
      r.choose(sideOfSpring(gate) * (route[gate] === 'S' ? 1 : -1));
    if (r.canTrick) r.trick();
    if (last !== r.targetLane) {
      last = r.targetLane;
      if (last !== null) tapAt = i + Math.round(delay * fps);
    }
    if (i === tapAt) r.tapLane(Math.sign(last));
    r.advance(1 / fps);
    assert.ok(Math.abs(r.yaw) <= 1 && Math.abs(r.x) <= 5.85);
  }
  return r;
}

test('one tap 700 ms after each cue clears all 24 builds, but late turns still cost a hit', () => {
  for (const course of [0, 1, 2]) {
    for (const route of combinations) {
      for (const fps of [10, 11, 15, 30, 60, 120, 144]) {
        const r = drive(course, route, fps, 0.7);
        assert.ok(r.finished && !r.hits && r.boosts === 6, [course, route, fps].join(' / '));
        assert.equal(r.tricks, 3);
      }
    }
  }
  for (const course of [1, 2]) assert.ok(drive(course, 'SSS', 60, 0.95).hits > 0);
});
