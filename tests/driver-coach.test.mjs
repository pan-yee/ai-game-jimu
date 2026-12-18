import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    export * from './src/rally/DriverCoach';
    export * from './src/rally/RallyRun';
    export * from './src/rally/TourStages';
  `,
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const { RallyRun, DriverCoach, stages, freeRide, sideOfSpring, LENGTH, GATES, FENCES } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

function race(stage, guided = true) {
  const r = new RallyRun(undefined, false, undefined, stage);
  return { r, c: new DriverCoach(r, guided) };
}
function step({ r, c }, dt = 1 / 60) {
  r.advance(dt * c.rate());
  c.update(dt);
}
function until(game, target) {
  for (let f = 0; f < 1800 && !game.r.over && !target(game.r); f++) step(game);
  assert.ok(target(game.r));
}
function drive(
  game,
  { route = game.r.stage?.route ?? 'SSS', miss = 0, perfect = true, trick = true } = {},
) {
  const { r, c } = game;
  let last = null,
    row = 0;
  for (let f = 0; f < 3600 && !r.over; f++) {
    const i = r.waitingGate;
    if (i >= 0 && !r.pending && (!perfect || r.fitDistance <= 12))
      r.choose(sideOfSpring(i) * (route[i] === 'S' ? 1 : -1));
    if (trick && r.canTrick) r.trick();
    if (r.targetLane !== last) {
      last = r.targetLane;
      if (last !== null) r.tapLane(++row === miss ? (last ? 0 : 1) : Math.sign(last));
    }
    step(game);
  }
  assert.ok(r.over);
  assert.equal(c.rate(), 1);
  assert.equal(c.hint, '');
  return game;
}

test('each first-fork lesson releases immediately, including a queued centre exit', () => {
  const game = race(stages[0]),
    { r, c } = game;
  const start = c.splits;
  assert.deepEqual(start, Array(6).fill('wait'));
  assert.equal(c.summary, '');
  until(game, (r) => r.inWindow);
  assert.equal(c.splits, start);
  assert.ok(c.rate() < 1);
  assert.match(c.hint, /弹簧/);
  r.choose(-1);
  assert.equal(c.rate(), 1);
  until(game, (r) => r.canTrick);
  assert.ok(c.rate() < 1);
  assert.ok(c.hint.includes(r.trickName));
  r.trick();
  assert.equal(c.rate(), 1);
  until(game, (r) => r.targetLane !== null);
  assert.ok(c.rate() < 1);
  assert.equal(c.splits[0], 'middle');
  assert.equal(start[0], 'wait');
  assert.match(c.hint, /第1道.*中路/);
  r.tapLane(1);
  assert.ok(c.rate() < 1);
  r.tapLane(0);
  assert.equal(r.queuedLane, 0);
  assert.equal(c.rate(), 1);
  assert.equal(c.hint, '');
  until(game, (r) => r.boosts === 1);
  assert.deepEqual(c.splits, ['pass', 'right', 'wait', 'wait', 'wait', 'wait']);
  assert.ok(c.rate() < 1);
  r.steer(4.3);
  assert.equal(c.rate(), 1);
  until(game, (r) => r.boosts === 2);
  until(game, (r) => r.inWindow);
  assert.equal(c.rate(), 1);
  assert.equal(c.hint, '');
});

test('unanswered prompts have a fixed real-time budget without choosing, steering or triggering tricks', () => {
  for (const fps of [10, 30, 60, 144]) {
    const game = race(stages[0]),
      { r, c } = game;
    const windows = [0, 0, 0, 0];
    for (let i = 0; i < fps * 28 && !r.over; i++) {
      if (r.waitingGate === 0 && r.fitDistance < 6 && !r.pending) {
        assert.match(c.hint, /继续/);
        assert.equal(c.rate(), 1);
        r.choose(-1);
      }
      if (c.rate() < 1) {
        assert.ok(c.rate() > 0 && c.hint);
        const j = r.inWindow ? 0 : r.canTrick ? 1 : r.hits + 2;
        windows[j] += 1 / fps;
      }
      step(game, 1 / fps);
      assert.equal(r.tricks, 0);
      assert.equal(r.queuedLane, null);
      if (r.route) assert.equal(r.target, -3.5);
      if (r.waitingGate === 1) break;
    }
    assert.equal(r.route, 'S');
    assert.equal(r.hits, 2);
    assert.ok(
      windows.every((t) => t > 0 && t <= 1.25 + 1 / fps + 1e-6),
      String(windows),
    );
  }
});

test('holding the correct lane needs no slowdown, changing a choice cannot refill the same lesson', () => {
  const game = race(stages[8]),
    { r, c } = game;
  until(game, (r) => r.inWindow);
  r.choose(1);
  until(game, (r) => r.targetLane !== null);
  assert.equal(c.splits[0], 'right');
  assert.equal(c.rate(), 1);
  r.tapLane(-1);
  c.update(0);
  assert.ok(c.rate() < 1);
  for (let i = 0; i < 100; i++) {
    r.tapLane(i % 2 ? 1 : -1);
    step(game);
  }
  r.tapLane(-1);
  c.update(0);
  assert.equal(r.targetLane, 4);
  assert.equal(c.rate(), 1);
});

test('timed stars, weekly and endless free rides, legacy, auto and disabled runs never slow down', () => {
  for (const [r, guided] of [
    [new RallyRun(), false],
    [new RallyRun(undefined, false, null), true],
    [new RallyRun(undefined, true), true],
    ...[stages[5], stages[6], freeRide(stages[0]), freeRide(stages[7])].map((s) => [race(s).r, true]),
  ]) {
    const c = new DriverCoach(r, guided);
    for (let f = 0; f < 1800 && !r.over; f++) {
      assert.equal(c.rate(), 1);
      assert.equal(c.hint, '');
      if (r.waitingGate >= 0 && !r.pending && r.fitDistance < 10) r.choose(-1);
      r.advance(1 / 30);
      c.update();
    }
    if (!r.build) assert.deepEqual(c.splits, Array(6).fill('wait'));
  }
});

test('all 64 layouts report the actual missed gate and required turn even when coaching is off', () => {
  for (const stage of stages) {
    const miss = 1 + (stage.id % 6);
    const { r, c } = drive(race(freeRide(stage), false), { miss });
    assert.ok(r.finished && r.hits === 1);
    const expected = Array(6).fill('pass');
    expected[miss - 1] = 'miss';
    assert.deepEqual(c.splits, expected);
    const direction = ['左转', '中路', '右转'][1 + Math.sign(stage.lanes[miss - 1])];
    assert.ok(c.summary.includes('第' + miss + '道绿门') && c.summary.includes(direction), c.summary);
  }
});

test('delayed updates consume multiple real rows and inherited damage is not a missed gate', () => {
  const { r, c } = race(stages[0], false);
  r.advance(2.6);
  r.choose(-1);
  r.advance(15);
  c.update(17.6);
  assert.equal(r.waitingGate, 1);
  assert.deepEqual(c.splits, ['miss', 'miss', 'wait', 'wait', 'wait', 'wait']);
  const next = race(freeRide(stages[0]), false);
  next.r.hits = 2;
  drive(next, { miss: 1 });
  assert.ok(next.r.crashed);
  assert.deepEqual(next.c.splits, ['miss', 'wait', 'wait', 'wait', 'wait', 'wait']);
  assert.ok(next.r.repairWheel());
  next.c.update(0);
  assert.equal(next.c.splits[1], 'right');
  drive(next);
  assert.deepEqual(next.c.splits, ['miss', 'pass', 'pass', 'pass', 'pass', 'pass']);
  assert.equal(next.r.hits, 2);
  assert.match(next.c.summary, /第1道.*中路/);
});

test('a late but correctly aimed tap is distinct from choosing the wrong lane', () => {
  const game = race(stages[0], false),
    { r, c } = game;
  until(game, (r) => r.inWindow);
  r.choose(-1);
  until(game, (r) => r.d >= GATES[0] + FENCES[0] - 1.5);
  r.tapLane(0);
  until(game, (r) => r.hits === 1);
  drive(game);
  assert.match(c.summary, /第1道.*提前点中路/);
});

test('clean drives diagnose exact goal gaps and set a personal target for a perfect finish', () => {
  assert.match(drive(race(stages[2]), { trick: false }).c.summary, /差1次特技/);
  assert.match(drive(race(stages[0]), { perfect: false }).c.summary, /差2次完美拼装/);
  assert.match(drive(race(stages[3]), { route: 'SWW' }).c.summary, /差2件推荐零件.*第1次选宽胎/);
  const gold = drive(race(stages[58]), { route: 'SSS' });
  assert.ok(gold.c.summary.includes('差' + (74 - gold.r.bricks) + '块金砖'));
  const timed = race(stages[6]);
  timed.r.advance(60);
  timed.c.update(60);
  assert.ok(timed.c.summary.includes('超时还差' + Math.ceil(LENGTH - timed.r.d) + '米'));
  const clean = drive(race(stages[0]));
  assert.deepEqual(clean.c.splits, Array(6).fill('pass'));
  assert.ok(clean.c.summary.includes(clean.r.time.toFixed(2)));
});
