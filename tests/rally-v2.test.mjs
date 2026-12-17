import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents:
      "export * from './src/rally/RallyRun';export * from './src/rally/Workshop';export * from './src/rally/RallyRecords';",
    resolveDir: process.cwd(),
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const {
  RallyRun,
  GATES,
  FIT,
  fitFraction,
  Workshop,
  combinations,
  patterns,
  STOCK,
  stack,
  sideOfSpring,
  challengeHash,
  parseChallenge,
  RallyRecords,
  validDesign,
  dayTask,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

function drive(course, route, { fps = 60, style = 'correct', delay = 0.36 } = {}) {
  const events = [];
  const run = new RallyRun((e) => events.push(e), false, { course, design: patterns[1] });
  let last = null,
    tapAt = -1,
    row = 0;
  for (let f = 0; f < fps * 100 && !run.over; f++) {
    const idx = run.waitingGate;
    if (idx >= 0 && !run.pending && run.d >= GATES[idx] - 12)
      run.choose(sideOfSpring(idx) * (route[idx] === 'S' ? 1 : -1));
    if (run.targetLane !== last) {
      last = run.targetLane;
      if (last !== null) {
        tapAt = f + Math.round(delay * fps);
        row++;
      }
    }
    if (f === tapAt && last !== null && style !== 'idle')
      run.tapLane(style === 'damage' && row <= 2 ? (last === 0 ? 1 : 0) : Math.sign(last));
    run.advance(1 / fps);
  }
  return { run, events };
}

test('24 track and car combinations require steering, and can all finish at 10–144 fps', () => {
  for (let course = 0; course < 3; course++)
    for (const route of combinations) {
      const idle = drive(course, route, { style: 'idle' });
      assert.ok(idle.run.crashed && !idle.run.finished, course + route);
      assert.equal(idle.run.smashed, 0);
      for (const fps of [10, 30, 60, 144]) {
        const { run, events } = drive(course, route, { fps });
        assert.ok(run.finished, course + route);
        assert.equal(run.hits, 0);
        assert.equal(run.boosts, 6);
        assert.equal(run.route, route);
        assert.equal(run.smashed, 3);
        assert.equal(events.filter((e) => e === 'smash').length, 1);
        assert.equal(run.bank, run.boosts * 80 + events.filter((e) => e === 'bank').length * 50 + 450);
        assert.deepEqual(parseChallenge(challengeHash(run.result)), run.result);
        const final = run.result;
        run.advance(5);
        assert.deepEqual(run.result, final);
      }
    }
});
test('builds retain all three modules, favor different goals and can finish on one wheel', () => {
  const fast = drive(0, 'SSS').run;
  const hoard = drive(0, 'WWW').run;
  assert.ok(fast.turbine && fast.wings && !fast.float && !fast.magnet);
  assert.ok(hoard.magnet && hoard.float && !hoard.wings && !hoard.turbine);
  assert.ok(fast.time < hoard.time && fast.bricks < hoard.bricks);
  const wounded = drive(0, 'WSW', { style: 'damage' }).run;
  assert.ok(wounded.finished && wounded.wheels === 1 && wounded.hits === 2);
  assert.ok(wounded.score < drive(0, 'WSW').run.score);
});

test('the fit marker tracks the playable window, rewarding a first timed choice exactly once', () => {
  assert.equal(fitFraction(FIT.approach), 0);
  assert.equal(fitFraction(FIT.stop), 1);
  assert.ok(fitFraction(FIT.begin) < fitFraction(FIT.end));
  for (const fps of [10, 30, 60, 144]) {
    for (const course of [0, 1, 2]) {
      const { run } = drive(course, 'SWS', { fps });
      assert.equal(run.perfectCount, 3);
      assert.equal(run.boosts, 6);
      assert.equal(run.perfectPending, false);
      const early = new RallyRun(undefined, false, { course, design: STOCK });
      for (let f = 0; f < 8 * fps && !early.route; f++) {
        if (early.waitingGate >= 0) early.choose(-1);
        early.advance(1 / fps);
      }
      assert.equal(early.route, 'S');
      assert.equal(early.bricks, 5);
      assert.equal(early.perfectCount, 0);
      assert.equal(early.boost, 0);
    }
  }
});

test('holding a perfect choice keeps the bonus, but reversing it, waiting and legacy runs do not', () => {
  for (const mode of ['hold', 'reverse', 'late', 'v1']) {
    const run = new RallyRun(undefined, false, mode === 'v1' ? null : { course: 0, design: STOCK });
    run.advance(mode === 'late' ? 12 : 2.6);
    assert.equal(run.inWindow, mode === 'hold' || mode === 'reverse');
    run.choose(1);
    run.choose(mode === 'reverse' ? -1 : 1);
    assert.equal(run.perfectPending, mode === 'hold');
    run.advance(mode === 'late' ? 1.1 : 1.8);
    assert.equal(run.route, mode === 'reverse' ? 'S' : 'W');
    assert.equal(run.perfectCount, mode === 'hold' ? 1 : 0);
    assert.equal(run.boost > 0, mode === 'hold');
    assert.equal(run.boosts, 0);
  }
});
test('v2 challenges carry a bounded custom car, isolate track scores and preserve v1', () => {
  const saved = new Map([['block_squad_rally_v1_manual', 'old']]);
  const store = { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) };
  const { result } = drive(1, 'SWS').run;
  const hash = challengeHash(result);
  assert.ok(hash.startsWith('#rally=2-1-'));
  assert.equal(parseChallenge(hash.replace('2-1-', '2-3-')), null);
  assert.equal(parseChallenge(hash.replace(patterns[1], '4'.repeat(16))), null);
  assert.equal(parseChallenge(hash + '<'), null);
  const rec = new RallyRecords('manual', store, 1);
  rec.start();
  rec.finish(result);
  rec.best.build.course = 0;
  assert.deepEqual(rec.best, result);
  assert.deepEqual(new RallyRecords('manual', store, 1).best, result);
  assert.equal(new RallyRecords('manual', store, 0).best, null);
  assert.equal(saved.get('block_squad_rally_v1_manual'), 'old');
  rec.start();
  rec.crash(108, 14);
  rec.finish(result);
  assert.equal(rec.stats.finishes, 1);
});
test('workshop validates all 15 studs, caps saved designs and awards one star per local day', () => {
  assert.ok(patterns.every(validDesign));
  assert.equal(stack(stack(stack(stack(STOCK, 15), 15), 15), 15), STOCK);
  const saved = new Map();
  const store = { getItem: (key) => saved.get(key), setItem: (key, value) => saved.set(key, value) };
  const workshop = new Workshop(store);
  for (let i = 1; i <= 8; i++) workshop.save({ course: 1, design: stack(STOCK, i) }, true);
  assert.equal(workshop.collection.length, 6);
  const { course } = workshop.daily;
  assert.equal(workshop.complete((course + 1) % 3, 70, 6, 0), false);
  assert.equal(workshop.complete(course, 70, 6, 0), true);
  assert.equal(workshop.complete(course, 70, 6, 0), false);
  const reloaded = new Workshop(store);
  assert.deepEqual(reloaded.build, workshop.build);
  assert.deepEqual(reloaded.collection, workshop.collection);
  assert.equal(reloaded.medals, 1);
  assert.ok(reloaded.done);
  assert.equal(dayTask(new Date(2026, 11, 31, 23, 50)).day + 1, dayTask(new Date(2027, 0, 1)).day);
});

test('cross-course manual restarts count once, exclude auto runs, preserve local challenge totals', () => {
  const map = new Map();
  const store = { getItem: (k) => map.get(k), setItem: (k, v) => map.set(k, v) };
  const first = new RallyRecords('manual', store, 0);
  first.start();
  first.finish(drive(0, 'WSS').run.result);
  const auto = new RallyRecords('auto', store, 0);
  auto.start();
  auto.crash(90, 11);
  const second = new RallyRecords('manual', store, 1);
  second.start(true);
  second.crash(110, 14);
  second.crash(110, 14);
  const lines = second.playtest.lines.join(' ');
  assert.match(lines, /开局 2 +冲线 1 +散架 1/);
  assert.match(lines, /首局冲线 是 +3 分钟再开 是/);
  assert.match(lines, /好友挑战 1 局/);
});
