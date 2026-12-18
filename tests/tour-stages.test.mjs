import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `export * from './src/rally/RallyRun';
      export * from './src/rally/TourStages';
      export * from './src/rally/Workshop';`,
    resolveDir: process.cwd(),
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const {
  RallyRun,
  sideOfSpring,
  GATES,
  FENCES,
  gateLane,
  courseItems,
  STOCK,
  combinations,
  moduleAt,
  stages,
  chassisNames,
  chassisHints,
  moduleNames,
  moduleHints,
  treasureBricks,
  starsFor,
  goalMet,
  goalProgress,
  freeRide,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

function drive(
  stage,
  chassis = 0,
  { route = stage.route, fps = 60, delay = 0.45, mistakes = 0, tricks = true } = {},
) {
  const r = new RallyRun(undefined, false, { course: stage.course, design: STOCK }, stage, chassis);
  let last = null,
    tapAt = -1,
    row = 0;
  for (let f = 0; f < fps * 70 && !r.over; f++) {
    const gate = r.waitingGate;
    if (gate >= 0 && !r.pending && r.fitDistance <= 12)
      r.choose(sideOfSpring(gate) * (route[gate] === 'S' ? 1 : -1));
    if (tricks && r.canTrick) r.trick();
    if (last !== r.targetLane) {
      last = r.targetLane;
      if (last !== null) {
        assert.equal(last, stage.lanes[row++]);
        tapAt = f + Math.round(delay * fps);
      }
    }
    if (f === tapAt) r.tapLane(row <= mistakes ? (last ? 0 : 1) : Math.sign(last));
    r.advance(1 / fps);
  }
  return r;
}

test('eight worlds feature 64 distinct layouts, all loadouts and short, playable goals', () => {
  assert.equal(stages.length, 64);
  assert.equal(new Set(stages.map((s) => s.title)).size, 64);
  assert.equal(new Set(stages.map((s) => s.lanes.join())).size, 64);
  assert.equal(new Set(stages.map((s) => s.targets[0].kind)).size, 10);
  for (const [id, s] of stages.entries()) {
    assert.equal(s.id, id);
    assert.equal(s.world, Math.floor(id / 8));
    assert.equal(s.course, [0, 1, 0, 2, 0, 1, 0, 2][s.world]);
    assert.ok(!id || s.speed > stages[id - 1].speed);
    assert.equal(s.goals.length, 3);
    assert.ok(s.goals.every((g) => g.length && g.length <= 10));
    assert.equal(new Set(s.targets.map((t) => t.kind)).size, 3);
    assert.deepEqual(
      s.tips,
      [...s.route].map((p, i) => moduleAt(i, p).name),
    );
    assert.equal(s.lanes.length, 6);
    assert.ok(s.lanes.every((x, i) => [-4, 0, 4].includes(x) && (i % 2 === 0 || x !== s.lanes[i - 1])));
    if (id % 8 === 7)
      assert.deepEqual(
        stages
          .slice(id - 7, id + 1)
          .map((v) => v.route)
          .sort(),
        combinations,
      );
  }
  assert.equal(chassisNames.length, 4);
  assert.equal(chassisHints.length, 4);
  for (const [c, names] of moduleNames.entries()) {
    assert.equal(names.length, 6);
    for (const [slot, name] of names.entries()) {
      assert.ok(name.endsWith(moduleAt(slot >> 1, slot % 2 ? 'W' : 'S').name));
      assert.ok(name.length <= 5 && moduleHints[c][slot]);
    }
  }
});

test('rendered openings, the lead-in and finish pickups, and the guidance share a single layout', () => {
  for (const stage of stages) {
    const r = new RallyRun(undefined, false, undefined, stage);
    assert.equal(r.build.course, stage.course);
    for (const [i, x] of stage.lanes.entries()) {
      const fork = i >> 1,
        row = i % 2;
      const d = GATES[fork] + FENCES[row];
      assert.equal(x, gateLane(stage.course, fork, row, stage));
      const line = r.items.filter((item) => item.d === d);
      assert.equal(line.filter((item) => item.kind === 'barrier').length, 2);
      assert.deepEqual(
        line.filter((item) => item.kind === 'boost').map((item) => item.x),
        [x],
      );
      const lead = r.items.filter((item) => item.d >= d - 9 && item.d < d);
      assert.deepEqual(
        lead.map((item) => item.x),
        [x, x, x],
      );
    }
    const tail = r.items.filter((item) => item.d > GATES[2] + FENCES[1]);
    assert.deepEqual(
      tail.map((item) => item.x),
      Array(4).fill(stage.lanes[5]),
    );
  }
});

test('all 64 stages offer three stars with each chassis at low and high frame rates', () => {
  for (const stage of stages)
    for (const chassis of chassisNames.keys())
      for (const fps of [10, 11, 30, 60, 144]) {
        const r = drive(stage, chassis, { fps });
        const label = [stage.id, stage.title, chassis, fps].join(' / ');
        assert.ok(r.finished && !r.tourFailure && !r.hits, label);
        assert.equal(r.boosts, 6, label);
        assert.equal(starsFor(stage, r), 3, label);
        assert.equal(r.items.filter((item) => item.kind === 'boost' && item.used).length, 6);
      }
});

test('a tap 700 ms after each arrow still clears all six rows with every chassis and part combination', () => {
  for (const s of stages)
    for (const c of chassisNames.keys())
      for (const route of combinations) {
        // Remove the time limit so slow, deliberately mismatched parts reach the final row.
        const r = drive(freeRide(s), c, { route, fps: 11, delay: 0.7 });
        assert.ok(r.finished && !r.hits && r.boosts === 6, [s.id, c, route].join(' / '));
        if (route === s.route) assert.ok(starsFor(s, r) >= 1);
      }
});

test('each part earns route bonuses, with different tradeoffs for speed, gold and stunt chassis', () => {
  for (const route of ['SSS', 'WWW']) {
    const s = freeRide(stages.find((s) => s.route === route));
    const mismatch = { ...s, route: route === 'SSS' ? 'WWW' : 'SSS' };
    const standard = drive(s),
      racing = drive(s, 1),
      treasure = drive(s, 2),
      stunt = drive(s, 3);
    const wrong = drive(mismatch, 0, { route });
    assert.ok(standard.time < wrong.time);
    assert.ok(racing.time < standard.time && treasure.time > standard.time);
    assert.ok(treasure.bricks > standard.bricks);
    assert.ok(stunt.time < standard.time);
    assert.ok(drive(s, 3, { tricks: false }).time > drive(s, 0, { tricks: false }).time);
    for (const [i, d] of GATES.entries()) {
      const side = sideOfSpring(i) * (route[i] === 'S' ? 1 : -1);
      const count = (r) =>
        r.items.filter(
          (item) => item.kind === 'brick' && item.d >= d && item.d <= d + 46 && side * item.x > 0,
        ).length;
      assert.equal(count(standard) - count(wrong), 3);
      assert.equal(count(treasure) - count(standard), treasureBricks[i * 2 + Number(route[i] === 'W')]);
    }
  }
});

test('finishing and the main goal are mandatory, and either bonus star can be earned independently', () => {
  const stage = stages[1]; // collect, match two parts, take six gates
  const fresh = new RallyRun(undefined, false, undefined, stage);
  assert.equal(starsFor(stage, fresh), 0);
  assert.equal(goalProgress(stage, fresh, 1), '0/2');
  for (const route of ['WWW', 'SSS'])
    for (const mistakes of [0, 1]) {
      const r = drive(stage, 0, { route, mistakes });
      assert.ok(r.finished && goalMet(stage, r, 0));
      assert.equal(starsFor(stage, r), 1 + Number(route === 'WWW') + Number(!mistakes));
    }
  const assembly = stages[3];
  const miss = drive(assembly, 0, { route: 'SWW' });
  assert.ok(miss.finished && goalMet(assembly, miss, 1) && goalMet(assembly, miss, 2));
  assert.equal(starsFor(assembly, miss), 0);
});

test('a mandatory deadline and survival cap end a race early without simulating a wreck', () => {
  const sprint = stages.find((s) => s.targets[0].kind === 'time');
  const idle = new RallyRun(undefined, false, undefined, sprint);
  idle.advance(65);
  assert.equal(idle.tourFailure, '超时');
  assert.ok(idle.over && !idle.crashed && !idle.finished && idle.waitingGate === 0);
  assert.equal(starsFor(sprint, idle), 0);
  const untimed = new RallyRun(undefined, false, undefined, freeRide(sprint));
  untimed.advance(65);
  assert.ok(!untimed.over);
  for (const limit of [0, 1]) {
    const s = stages.find((s) => s.targets[0].kind === 'hits' && s.targets[0].value === limit);
    const r = drive(s, 0, { mistakes: limit + 1 });
    assert.equal(r.tourFailure, '碰撞超限');
    assert.ok(r.over && !r.crashed && !r.finished && !starsFor(s, r));
    assert.equal(r.hits, limit + 1);
    const result = r.result;
    r.advance(60);
    assert.deepEqual(r.result, result);
    assert.ok(drive(s, 0, { mistakes: limit }).finished);
    assert.ok(drive(freeRide(s), 0, { mistakes: limit + 1 }).finished);
    assert.equal(s.targets[0].kind, 'hits');
  }
});

test('tour chassis effects cannot leak into regular runs or legacy challenges', () => {
  for (const build of [null, ...[0, 1, 2].map((course) => ({ course, design: STOCK }))]) {
    const plain = new RallyRun(undefined, true, build);
    plain.advance(70);
    for (const c of [1, 2, 3]) {
      const other = new RallyRun(undefined, true, build, undefined, c);
      assert.deepEqual(other.items, courseItems(build));
      other.advance(70);
      assert.deepEqual(other.result, plain.result);
      assert.deepEqual(other.items, plain.items);
    }
  }
});

test('all eight builds have score-winning events and no single setup dominates speed or score', () => {
  const wins = new Map(),
    fastest = new Map();
  for (const s of stages) {
    const runs = combinations
      .map((route) => drive(s, 0, { route, delay: 0.5 }))
      .filter((r) => starsFor(s, r) > 0);
    assert.ok(runs.length);
    const top = runs.sort((a, b) => b.score - a.score)[0].route;
    const quick = runs.sort((a, b) => a.result.seconds - b.result.seconds)[0].route;
    wins.set(top, (wins.get(top) || 0) + 1);
    fastest.set(quick, (fastest.get(quick) || 0) + 1);
  }
  assert.equal(wins.size, 8);
  assert.ok(Math.max(...wins.values()) <= 16);
  assert.ok(Math.max(...fastest.values()) <= 24);
});
