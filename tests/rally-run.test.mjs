// Compatibility suite for v1 challenges. Current rules live in rally-v2.test.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import esbuild from 'esbuild';

async function loadModule(name) {
  const { outputFiles } = await esbuild.build({
    entryPoints: [path.resolve(import.meta.dirname, '../src/rally/' + name + '.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
  });
  return import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
}

const { RallyRun, GATES, BRIDGE, LENGTH } = await loadModule('RallyRun');
const { challengeHash, parseChallenge } = await loadModule('RallyRecords');

// Drive through the actual gates. No teleports, direct state writes or injected pickups.
function play(route, { fps = 60, automatic = false, steer = takeBoosts } = {}) {
  const events = [];
  const run = new RallyRun((e) => events.push(e), automatic, null);
  let peak = 0;
  let sand = 0;
  for (let i = 0; i < fps * 90 && !run.over; i++) {
    const gate = run.waitingGate;
    if (gate >= 0) {
      if (run.d >= GATES[gate] - 10) {
        const springSide = gate === 1 ? 1 : -1;
        run.choose(route[gate] === 'S' ? springSide : -springSide);
      }
    } else if (!run.lane && run.route) {
      run.steer(steer(run, run.route.length === 3 ? -1 : 1));
    }
    run.advance(1 / fps);
    if (run.onSand) sand += 1 / fps;
    peak = Math.max(peak, run.air);
  }
  assert.ok(run.over, 'Driver timed out on ' + route);
  return { run, events, peak, sand, count: (e) => events.filter((x) => x === e).length };
}

function takeBoosts(run, direction) {
  return direction * (run.offset < 68 ? -3.7 : 3.6);
}

test('the first gate waits for a choice, accepts steering and constrains the car to its chosen lane', () => {
  const run = new RallyRun(undefined,false,null);
  run.choose(1);
  assert.equal(run.pending, null);
  for (let frame = 0; frame < 60 * 12; frame++) run.advance(1 / 60);
  assert.equal(run.waitingGate, 0);
  assert.ok(run.speed < 0.01 && run.d < GATES[0]);
  assert.equal(run.route, '');
  assert.equal(run.bricks, 5);
  assert.equal(run.bank, 50);
  const stoppedAt = run.time;
  for (let i = 0; i < 60 * 4; i++) run.advance(1 / 60);
  assert.equal(run.time, stoppedAt, 'waiting at rest never consumes race time');
  run.steer(-3.5);
  for (let i = 0; i < 60; i++) run.advance(1 / 60);
  assert.ok(run.time > stoppedAt);
  assert.equal(run.route, 'S');
  assert.equal(run.part, 'spring');
  run.steer(5);
  for (let i = 0; i < 300 && run.offset < BRIDGE.far; i++) {
    run.advance(1 / 60);
    assert.ok(run.x < 0);
    if (run.offset > BRIDGE.near && run.offset < BRIDGE.far) assert.ok(run.air > 0);
  }
  assert.ok(run.offset >= BRIDGE.far);
});

test('all eight loadouts can finish without damage and export their own replay target', () => {
  for (const route of ['SSS', 'SSW', 'SWS', 'SWW', 'WSS', 'WSW', 'WWS', 'WWW']) {
    const { run, count } = play(route);
    assert.equal(run.d, LENGTH);
    assert.equal(run.finished, true);
    assert.equal(run.hits, 0);
    assert.equal(run.route, route);
    assert.equal(run.bricks, run.items.filter((item) => item.kind === 'brick' && item.used).length);
    assert.equal(count('brick') + count('bank'), run.bricks);
    assert.equal(count('boost'), 6);
    assert.equal(run.bank, 50 * count('bank') + 80 * count('boost'));
    assert.equal(run.score, Math.round(20 * run.bricks + run.bank + 38 * (60 - run.time) + 300));
    const target = parseChallenge(challengeHash(run.result));
    assert.deepEqual(target, run.result);
    run.advance(1);
    assert.deepEqual(run.result, target, 'settled runs cannot keep scoring');
  }
});

test('springs jump and land once per gap while wide wheels stay grounded and collect extra bricks', () => {
  const spring = play('SSS');
  const wide = play('WWW');
  assert.equal(spring.count('jump'), 3);
  assert.equal(spring.count('land'), 3);
  assert.ok(spring.peak > 3);
  assert.equal(spring.sand, 0);
  assert.equal(wide.count('sand'), 3);
  assert.equal(wide.peak, 0);
  assert.ok(wide.sand > 0);
  assert.ok(spring.run.time < wide.run.time);
  assert.ok(spring.run.bricks < wide.run.bricks);
});

test('automatic assignment completes all three gates despite conflicting manual input', () => {
  const { run } = play('WSS', { automatic: true });
  assert.equal(run.route, 'SWW');
  assert.ok(run.finished);
  assert.equal(run.hits, 0);
});

test('three impacts stop the car and do not award a finish bonus', () => {
  const { run, count } = play('SSS', { steer: () => 0 });
  assert.equal(count('hit'), 3);
  assert.ok(run.crashed && !run.finished);
  assert.equal(run.hits, 3);
  assert.equal(run.score, run.bricks * 20 + run.bank);
  const result = run.result;
  run.advance(10);
  assert.deepEqual(run.result, result);
});

test('10 to 144 fps retains the same route, event sequence and pickup totals', () => {
  // Hold a stable outside line so input timing near a pickup edge cannot skew the comparison.
  const steer = (_, side) => 3.6 * side;
  for (const route of ['SWS', 'WSW']) {
    const baseline = play(route, { steer });
    for (const fps of [10, 24, 30, 90, 120, 144]) {
      const { run, events } = play(route, { fps, steer });
      assert.equal(run.route, route);
      assert.deepEqual(events, baseline.events);
      assert.equal(run.bricks, baseline.run.bricks);
      assert.ok(Math.abs(run.time - baseline.run.time) < 0.15);
    }
  }
});

test('route lock prevents a last-second change that would teleport to the opposite lane', () => {
  const run = new RallyRun(undefined,false,null);
  for (let frame = 0; frame < 600 && run.d < GATES[0] - 3; frame++) {
    if (run.waitingGate === 0) run.choose(-1);
    run.advance(1 / 60);
  }
  assert.ok(run.d < GATES[0] && run.d >= GATES[0] - 3);
  run.choose(1);
  run.steer(5);
  for (let i = 0; i < 60; i++) run.advance(1 / 60);
  assert.equal(run.route, 'S');
  assert.ok(run.x < 0);
});

test('the seam between two side-by-side barriers only costs one life', () => {
  // First two centre hits are followed by the exact seam between x = -3.6 and x = 0.
  const { run, count } = play('SSS', {
    steer: (r) => (r.route.length === 2 && r.offset > 68 ? -1.8 : 0),
  });
  assert.ok(run.crashed);
  assert.ok(Math.abs(run.d - (GATES[1] + 84)) < 2);
  assert.equal(run.hits, 3);
  assert.equal(count('hit'), 3);
});
