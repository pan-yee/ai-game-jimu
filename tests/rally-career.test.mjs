import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/rally/Career';
      export * from './src/rally/RallyRun';
      export * from './src/rally/Workshop';
    `,
    resolveDir: process.cwd(),
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const { Career, RallyRun, combinations, STOCK, sideOfSpring, TRICK } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

function storage() {
  const data = new Map();
  return { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
}

// Use the public control surface, never synthetic results or injected counters.
function drive(course, route, { fps = 60, chooseAt = 12, trickAt = 0, misses = 0, auto = false } = {}) {
  const events = [],
    names = [];
  const run = new RallyRun((e) => events.push(e), auto, { course, design: STOCK });
  let lastLane = null,
    row = 0,
    progress = 0;
  assert.equal(run.trick(), false);
  for (let f = 0; f < fps * 100 && !run.over; f++) {
    const i = run.waitingGate;
    if (!auto && i >= 0 && !run.pending && run.fitDistance <= chooseAt)
      run.choose(sideOfSpring(i) * (route[i] === 'S' ? 1 : -1));
    if (run.lane && run.offset >= trickAt && run.trick()) {
      assert.ok(run.offset >= TRICK.open && run.offset <= TRICK.close);
      names.push(run.trickName);
      assert.equal(run.canTrick, false);
      assert.equal(run.trick(), false, 'one trick per part even with a held control');
      assert.equal(run.tricks, names.length - 1, 'no credit before landing');
    }
    if (run.trickArmed) {
      assert.ok(run.trickProgress >= progress && run.trickProgress <= 1);
      progress = run.trickProgress;
    } else progress = 0;
    if (run.targetLane !== lastLane) {
      lastLane = run.targetLane;
      if (lastLane !== null) run.tapLane(++row <= misses ? (lastLane === 0 ? -1 : 0) : Math.sign(lastLane));
    }
    run.advance(1 / fps);
  }
  assert.ok(run.over);
  assert.equal(run.trick(), false);
  return { run, events, names };
}

test('all 24 course and loadout pairs support three distinct timed tricks and six green gates', () => {
  const moves = new Set();
  for (const course of [0, 1, 2]) {
    for (const route of combinations) {
      for (const fps of [10, 60, 144]) {
        // Try early presses and also late presses after the jump or drift has started.
        const { run, events, names } = drive(course, route, { fps, trickAt: fps === 60 ? 22 : 0 });
        assert.ok(run.finished && !run.hits, course + route);
        assert.equal(run.route, route);
        assert.equal(run.perfectCount, 3);
        assert.equal(run.tricks, 3);
        assert.equal(run.boosts, 6);
        assert.equal(run.trickArmed, false);
        assert.equal(new Set(names).size, 3);
        names.forEach((n) => moves.add(n));
        assert.deepEqual(
          events.filter((e) => e.startsWith('trick')),
          ['trick', 'trickLand', 'trick', 'trickLand', 'trick', 'trickLand'],
        );
        const chain = events.filter((e) => e === 'bank').length;
        assert.equal(run.bank, 3 * TRICK.points + 6 * 80 + chain * 50 + run.smashed * 150);
        const career = new Career(storage());
        career.finish(run);
        assert.equal(career.goals(course)[2].done, true);
      }
    }
  }
  assert.equal(moves.size, 6);
});

test('all nine medals and three badge tiers unlock through finishes, persist and never double count', () => {
  const store = storage();
  const career = new Career(store);
  assert.equal(career.count, 0);
  assert.equal(career.badge, 0);
  career.importFinish(0);
  career.importFinish(0);
  assert.deepEqual(
    career.goals(0).map((g) => g.done),
    [true, false, false],
  );
  assert.equal(career.badge, 1);
  const ice = drive(1, 'SSS').run;
  assert.equal(ice.hits, 0);
  assert.equal(career.finish(ice), 3);
  assert.equal(career.finish(ice), 0);
  assert.equal(career.count, 4);
  assert.equal(career.badge, 2);
  career.toggle('ghost');
  career.toggle('equipped');

  const restored = new Career(store);
  assert.equal(restored.ghost, false);
  assert.equal(restored.level, 2);
  assert.equal(restored.badge, 0);
  const lava = drive(2, 'SSS').run;
  assert.ok(lava.result.seconds <= 32);
  assert.equal(restored.finish(lava), 3);
  const bay = drive(0, 'WWW').run;
  assert.ok(bay.maxStreak >= 20);
  assert.equal(restored.finish(bay), 2);
  assert.equal(restored.count, 9);
  assert.equal(restored.badge, 0);
  restored.toggle('equipped');
  const gold = new Career(store);
  assert.equal(gold.badge, 3);
  assert.equal(gold.count, 9);
  for (const course of [0, 1, 2]) assert.ok(gold.goals(course).every((g) => g.done));
  assert.equal(gold.finish(bay), 0);
  const fresh = new Career(storage());
  for (const run of [bay, ice, lava]) assert.equal(fresh.finish(run), 3);
  assert.equal(fresh.badge, 3, 'all medals are reachable with no prior saves');
});

test('partial goals cannot combine into an ace, and course-specific goals remain independent', () => {
  const career = new Career(storage());
  const late = drive(0, 'SSS', { trickAt: TRICK.close + 1 }).run;
  assert.ok(late.finished && late.maxStreak < 20 && late.tricks === 0);
  assert.equal(career.finish(late), 1);
  const early = drive(0, 'WWW', { chooseAt: 20 }).run;
  assert.ok(!early.perfectCount && early.tricks === 3 && early.boosts === 6);
  assert.equal(career.finish(early), 1);
  assert.equal(career.goals(0)[2].done, false);
  const damaged = drive(1, 'SSS', { misses: 1 }).run;
  assert.ok(damaged.hits === 1 && damaged.tricks === 3 && damaged.perfectCount === 3);
  assert.equal(career.finish(damaged), 1);
  const slow = drive(2, 'WWW', { trickAt: Infinity, chooseAt: 20 }).run;
  assert.ok(slow.result.seconds > 32);
  assert.equal(career.finish(slow), 1);
  for (const c of [1, 2])
    assert.deepEqual(
      career.goals(c).map((g) => g.done),
      [true, false, false],
    );
});

test('automatic, unfinished and crashed runs award nothing, denied storage still allows local progress', () => {
  const denied = () => {
    throw new Error('storage disabled');
  };
  const career = new Career({ getItem: denied, setItem: denied });
  const automatic = drive(1, '', { auto: true }).run;
  assert.ok(automatic.finished && !automatic.hits && !automatic.tricks);
  const crash = drive(0, 'WWW', { misses: 3 }).run;
  assert.ok(crash.crashed);
  for (const r of [automatic, crash, new RallyRun()]) assert.equal(career.finish(r), 0);
  assert.equal(career.count, 0);
  assert.equal(career.finish(drive(2, 'SSS').run), 3);
  assert.equal(career.badge, 1);
  for (const mask of [-1, 512, 1.5, '511']) {
    assert.equal(new Career({ getItem: () => JSON.stringify({ mask }) }).count, 0);
  }
});
