import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Exercise actual launch, relay and settlement handlers in Node. Replace just
// the host surface so tests don't need WebGL, sound, persistent storage or a browser.
const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    export * from './src/rally/RallyGame';
    export * from './src/rally/RallyRun';
    export * from './src/rally/TourStages';
    export * from './src/rally/TourSeason';
    export * from './src/rally/TourPanel';
    export * from './src/rally/FinishReplay';
    export * from './src/rally/TimeTrial';
    export * from './src/rally/Workshop';`,
  },
  banner: {
    js: `
    const location = { hash:'', search:'' }, window = { addEventListener() {} };
    const requestAnimationFrame = () => 0;
    const localStorage = { getItem: () => null, setItem() {} };
    const document = { ...window, createElement: () => ({
      ...window, querySelectorAll: () => [{ dataset:{stat:'hp'},
        children: Array.from({length:3}, () => ({classList:new Set()})) }],
    }) };`,
  },
  loader: { '.css': 'empty' },
  plugins: [
    {
      name: 'headless-rally',
      setup(b) {
        b.onResolve({ filter: /\/(RallyScene|CanvasScene|AudioManager|PlatformBridge)$/ }, () => ({
          path: 'host',
          namespace: 'test',
        }));
        b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
          contents: `
        export class RallyScene { reset(){} effect(){} render(){} preview(){} }
        export class CanvasScene extends RallyScene {}
        export const audioManager = new Proxy({}, { get: () => () => {} });
        export const platformBridge = { notifyGameplayStart(){}, notifyGameplayStop(){}, notifyHappytime(){} };
      `,
        }));
      },
    },
  ],
  format: 'esm',
  bundle: true,
  write: false,
});
const {
  RallyGame,
  RallyRun,
  TourSeason,
  FinishReplay,
  TimeTrial,
  LENGTH,
  STOCK,
  sideOfSpring,
  stages,
  freeRide,
  weekOf,
  cupStage,
  legStage,
  cupCode,
  readCup,
  skins,
  validDesign,
  tourPanel,
  tourResults,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

function memory() {
  const saved = new Map();
  return {
    saved,
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
}
function makeRun(stage, chassis = 0, design = STOCK) {
  return new RallyRun(undefined, false, { course: stage.course, design }, stage, chassis);
}
function drive(r, { miss = [], perfect = true, trick = true, route = r.stage.route, frame = () => {} } = {}) {
  let prev = null,
    row = 0;
  for (let f = 0; !r.over && f < 3600; f++) {
    const gate = r.waitingGate;
    if (gate >= 0 && !r.pending && (!perfect || r.fitDistance <= 12))
      r.choose(sideOfSpring(gate) * (route[gate] === 'S' ? 1 : -1));
    if (trick && r.canTrick) r.trick();
    if (r.targetLane !== prev) {
      prev = r.targetLane;
      if (prev !== null) r.tapLane(miss.includes(++row) ? (prev ? 0 : 1) : Math.sign(prev));
    }
    r.advance(1 / 60);
    frame(r);
  }
  assert.ok(r.over);
  return r;
}
function entry(week, { stage = freeRide(cupStage(week)), design = STOCK, chassis = 0, ...options } = {}) {
  const trial = new TimeTrial(stage.course, memory());
  trial.begin();
  const r = drive(makeRun(stage, chassis, design), { ...options, frame: (r) => trial.record(r) });
  assert.ok(trial.finish(r));
  const replay = trial.exportReplay();
  return { r, replay, code: cupCode(week, r.result, replay) };
}
class TestGame extends RallyGame {
  home() {}
  renderHud() {}
  constructor(mode) {
    super({ querySelector: () => null }, { appendChild() {} }, {});
    this.onEvent = () => {};
    this.season = new TourSeason(memory());
    this.season.select(2);
    this.tour(mode);
    this.press('launchTour');
  }
  press(action, value) {
    this.click({ target: { closest: () => ({ dataset: { do: action, value } }) } });
  }
  finish(miss = []) {
    drive(this.run, {
      miss,
      frame: (r) => {
        this.reel.capture(r);
        this.trial?.record(r);
      },
    });
    this.settle();
    assert.equal(this.state, 'result');
  }
}

test('a single finish and ad pay once, a new run earns only its improvement and normal race rewards', () => {
  const store = memory(),
    season = new TourSeason(store);
  const first = makeRun(stages[0]);
  assert.equal(season.settle(first, 'tour'), null);
  assert.equal(season.settle(drive(makeRun(stages[1])), 'tour'), null);
  assert.equal(season.settle(drive(makeRun(freeRide(stages[0]))), 'tour'), null);
  assert.equal(season.totalDistance, 0);
  drive(first, { perfect: false });
  const payout = season.settle(first, 'tour');
  assert.equal(payout.stars, 2);
  assert.equal(payout.improved, 2);
  assert.ok(payout.discovered);
  assert.equal(payout.coins, 5 + Math.floor(first.bricks / 12) + 20 + 5);
  assert.equal(payout.xp, 50);
  assert.match(tourResults(first, payout, 'tour', season, 0, true), /data-do="double"/);
  assert.equal(season.settle(first, 'tour'), null);
  assert.equal(season.double({ ...payout }), false);
  assert.equal(season.double(payout), true);
  assert.equal(season.double(payout), false);
  assert.equal(season.coins, 2 * payout.coins);
  assert.doesNotMatch(tourResults(first, payout, 'tour', season, 0, true), /data-do="double"/);
  const better = drive(makeRun(stages[0]));
  const improved = season.settle(better, 'tour');
  assert.equal(improved.stars, 3);
  assert.equal(improved.improved, 1);
  assert.equal(improved.discovered, false);
  assert.equal(improved.xp, 25);
  const retry = season.settle(drive(makeRun(stages[0]), { perfect: false }), 'tour');
  assert.equal(retry.improved, 0);
  assert.equal(retry.xp, 10);
  assert.equal(season.stars[0], 3);
  assert.equal(season.best[0], better.score);
  assert.equal(season.totalDistance, 3 * LENGTH);
  const restored = new TourSeason(store);
  assert.equal(restored.coins, season.coins);
  assert.equal(restored.xp, season.xp);
  assert.equal(restored.double(improved), false);
});

test('sequential racing survives reload through all 64 unlocks, 32 cars and ten season reward tiers', () => {
  const store = memory();
  let season = new TourSeason(store),
    bonuses = 0;
  for (const s of stages) {
    assert.equal(season.next, s.id);
    assert.ok(season.unlocked(s.id));
    assert.ok(!season.unlocked(s.id + 1));
    season.select(s.world % 4);
    const r = drive(makeRun(s, season.chassis));
    const p = season.settle(r, 'tour');
    bonuses += p.bonus;
    assert.equal(p.improved, 3);
    assert.equal(p.discovered, s.world < 4);
    const html = tourResults(r, p, 'tour', season, 0, false);
    assert.equal(html.includes('data-do="tourNext"'), s.id < 63);
    assert.match(html, /data-do="replay"/);
    season = new TourSeason(store);
    assert.equal(season.total, (s.id + 1) * 3);
    assert.equal(season.best[s.id], r.score);
    assert.equal(season.chassis, s.world % 4);
  }
  assert.equal(season.next, 63);
  assert.equal(season.total, 192);
  assert.equal(season.catalogue.size, 32);
  assert.equal(season.tier, 10);
  assert.equal(bonuses, 250);
  assert.ok(skins.every((s) => validDesign(s.design)));
  assert.equal(new Set(skins.map((s) => s.design)).size, 32);
  const coins = season.coins;
  assert.ok(season.purchase(31) && season.purchase(31));
  assert.ok(!season.purchase(-1) && !season.purchase(32));
  const restored = new TourSeason(store);
  assert.equal(restored.coins, coins - skins[31].price);
  assert.deepEqual([...restored.skins], [0, 31]);
});

test('invalid saves cannot skip chapters or buy a locked skin, and denied storage keeps the session playable', () => {
  const store = memory();
  const seed = new TourSeason(store);
  seed.select(1);
  const key = [...store.saved.keys()][0];
  store.setItem(
    key,
    JSON.stringify({ coins: -123, stars: [3, 0, 3], skins: [4, -1, 32], chassis: 20, cup: 'oops' }),
  );
  const recovered = new TourSeason(store);
  assert.equal(recovered.next, 1);
  assert.equal(recovered.total, 3);
  assert.ok(!recovered.unlocked(3));
  assert.equal(recovered.coins, 0);
  assert.ok(!recovered.purchase(31));
  assert.equal(recovered.chassis, 0);
  assert.deepEqual([...recovered.skins], [0, 4]);
  assert.deepEqual(recovered.board, []);
  store.setItem(key, '{');
  assert.equal(new TourSeason(store).next, 0);
  const deny = () => {
    throw Error('unavailable');
  };
  const local = new TourSeason({ getItem: deny, setItem: deny });
  local.settle(drive(makeRun(stages[0])), 'tour');
  assert.equal(local.total, 3);
  assert.ok(local.coins > 0);
});

test('a Monday cup carries real ghost frames and rejects stale weeks, changed prefixes and damaged replays', () => {
  assert.equal(weekOf(3) + 1, weekOf(4)); // Unix day 3 is Sunday
  assert.equal(weekOf(4), weekOf(10));
  const week = weekOf(),
    { r, code } = entry(week, { miss: [2] });
  const duel = readCup('https://example.org/game/' + code, week);
  assert.equal(duel.hash, code);
  assert.deepEqual(duel.goal, r.result);
  assert.equal(duel.replay(0).d, 0);
  const mid = duel.replay(r.time / 2);
  assert.ok(mid.d > 0 && mid.d < LENGTH);
  const end = duel.replay(r.result.seconds);
  assert.equal(end.d, LENGTH);
  assert.equal(end.route, r.route);
  assert.equal(end.hits, 1);
  assert.equal(duel.replay(r.result.seconds + 0.2), null);
  assert.equal(readCup(code, week + 1), null);
  let next = week + 1;
  while (cupStage(next).course !== r.build.course) next++;
  assert.equal(readCup(code.replace('#cup=' + week + '.', '#cup=' + next + '.'), next), null);
  assert.equal(readCup(code.slice(0, -1), week), null);
  assert.equal(readCup(code.split('~')[0], week), null);
  assert.equal(readCup(code + '<', week), null);
  assert.equal(cupCode(week, r.result, ''), '');
});

test('the weekly launcher uses a standard free ride and never overwrites regular ghosts or tour progress', () => {
  const game = new TestGame('weekly');
  const course = game.run.build.course;
  assert.deepEqual(game.run.stage, freeRide(cupStage(game.week)));
  assert.equal(game.run.chassis, 0);
  assert.equal(game.season.chassis, 2);
  assert.notEqual(game.trial, game.trials[course]);
  game.finish([1, 3]);
  assert.equal(game.payout.bonus, 30);
  assert.deepEqual(readCup(game.season.cup, game.week).goal, game.run.result);
  assert.equal(game.trials[course].fastest, null);
  assert.equal(game.season.total, 0);
  assert.equal(game.season.endless, 0);
  assert.match(game.view.innerHTML, /data-do="shareCup"/);
  assert.doesNotMatch(game.view.innerHTML, /data-do="tourNext"/);
  const before = game.run.score;
  const ghost = game.season.cup;
  game.opponent = ghost;
  game.press('retry');
  assert.equal(game.raceGhost(0).d, 0);
  assert.equal(game.raceGhost(readCup(ghost, game.week).goal.seconds).hits, 2);
  game.finish();
  assert.equal(game.payout.bonus, 0);
  assert.ok(game.run.score > before);
  assert.equal(game.season.board[0].goal.score, game.run.score);
  const record = game.season.cup;
  game.press('retry');
  game.finish([1, 2]);
  assert.equal(game.season.cup, record);
});

test('personal and friend weekly records are isolated, deduplicated and discarded on rollover', () => {
  const store = memory(),
    season = new TourSeason(store),
    week = season.week;
  const stage = cupStage(week);
  const invalid = [
    entry(week, { chassis: 1 }),
    entry(week, { stage: freeRide(stages[(stage.id + 1) % 64]) }),
    entry(week),
  ];
  invalid[2].replay = '';
  for (const { r, replay } of invalid) season.settle(r, 'weekly', replay);
  assert.equal(season.cup, '');
  const me = entry(week);
  season.settle(me.r, 'weekly', me.replay);
  assert.equal(season.cup, me.code);
  assert.equal(season.addFriend(me.code), false);
  assert.equal(season.addFriend('x'), false);
  for (const skin of skins.slice(0, 10)) {
    const f = entry(week, { design: skin.design, miss: [1] });
    assert.ok(season.addFriend(f.code));
    assert.ok(season.addFriend(f.code));
  }
  const loaded = new TourSeason(store);
  assert.equal(loaded.friends.length, 8);
  assert.equal(new Set(loaded.friends).size, 8);
  assert.equal(loaded.board.length, 9);
  assert.equal(loaded.board[0].owner, 0);
  assert.equal(loaded.board[0].hash, me.code);
  assert.ok(loaded.board.every((row) => row.replay(0).d === 0));
  assert.equal(loaded.total, 0);
  const xp = loaded.xp,
    coins = loaded.coins,
    next = week + 1;
  loaded.refresh(next);
  assert.equal(loaded.xp, xp);
  assert.equal(loaded.coins, coins);
  assert.equal(loaded.seasonXp, next % 4 === 0 ? 0 : xp);
  assert.equal(loaded.cup, '');
  assert.deepEqual(loaded.board, []);
  assert.equal(loaded.addFriend(me.code), false);
  const stale = entry(week);
  loaded.settle(stale.r, 'weekly', stale.replay, 0, week);
  assert.equal(loaded.cup, '');
  loaded.refresh(next + 4);
  assert.equal(loaded.seasonXp, 0);
  assert.ok(loaded.xp >= xp);
});

test('an endless relay carries lost wheels, records partial distance on a crash and restarts cleanly', () => {
  const game = new TestGame('endless');
  assert.deepEqual(game.run.stage, legStage(0));
  assert.equal(game.run.chassis, 2);
  game.finish([1, 2]);
  assert.equal(game.run.hits, 2);
  assert.equal(game.season.endless, LENGTH);
  assert.equal(game.season.total, 0);
  assert.match(game.view.innerHTML, /data-do="tourNext"/);
  game.press('tourNext');
  assert.deepEqual(game.run.stage, legStage(1));
  assert.equal(game.run.hits, 2);
  assert.equal(game.run.wheels, 1);
  assert.equal(game.hud.hp.children.filter((el) => el.classList.has('lost')).length, 2);
  game.finish([1]);
  assert.ok(game.run.crashed && !game.run.finished);
  assert.equal(game.payout.coins, 0);
  assert.equal(game.payout.stars, 0);
  const record = LENGTH + Math.floor(game.run.d);
  assert.equal(game.season.endless, record);
  assert.equal(game.season.totalDistance, record);
  assert.doesNotMatch(game.view.innerHTML, /data-do="tourNext"|data-do="replay"/);
  game.press('retry');
  assert.deepEqual(game.run.stage, legStage(0));
  assert.equal(game.run.hits, 0);
  game.finish();
  assert.equal(game.season.endless, record);
});

test('the tour panel shows locks, the three real goals, mode-specific controls and failure reasons', () => {
  const season = new TourSeason(memory());
  const panel = (mode, id = 0) => tourPanel(season, mode, id, 0, STOCK, '', '');
  const first = panel('tour');
  assert.equal(first.match(/data-do="level"/g).length, 8);
  assert.equal(first.match(/data-do="chassis"/g).length, 4);
  for (const g of stages[0].goals) assert.ok(first.includes(g));
  assert.match(first, /data-do="launchTour"/);
  assert.doesNotMatch(panel('tour', 1), /data-do="launchTour"/);
  assert.doesNotMatch(panel('weekly'), /data-do="chassis"/);
  assert.match(panel('weekly'), /data-do="acceptCup"/);
  assert.equal(panel('closet').match(/data-do="skin"/g).length, 32);
  const s = stages.find((s) => s.targets[0].kind === 'time');
  const idle = makeRun(s);
  idle.advance(60);
  const failed = tourResults(idle, { stars: 0, coins: 0 }, 'tour', season, 0, false);
  assert.ok(failed.includes(idle.tourFailure));
  assert.doesNotMatch(failed, /data-do="tourNext"|data-do="replay"|data-do="double"/);
});

test('finishing without the required parts leaves the next level locked', () => {
  const season = new TourSeason(memory());
  for (const stage of stages.slice(0, 3)) season.settle(drive(makeRun(stage)), 'tour');
  const s = stages[3];
  assert.equal(s.targets[0].kind, 'parts');
  const r = drive(makeRun(s), { route: 'SWW' });
  const payout = season.settle(r, 'tour');
  assert.ok(r.finished && !r.crashed);
  assert.equal(payout.stars, 0);
  assert.equal(season.best[s.id], 0);
  assert.equal(season.next, s.id);
  assert.equal(season.unlocked(s.id + 1), false);
  assert.doesNotMatch(tourResults(r, payout, 'tour', season, 0, false), /data-do="tourNext"/);
});

test('skipping or watching the finish restores the same result without awarding or recording a second race', () => {
  const game = new TestGame('tour');
  game.finish([6]);
  const screen = { remove() {} };
  game.view.firstElementChild = screen;
  game.view.replaceChildren = (node) => assert.equal(node, screen);
  const before = game.run.result,
    payout = game.payout,
    balance = game.season.coins;
  const metrics = JSON.parse(game.metrics.exportJSON());
  for (const skip of [true, false]) {
    game.press('replay');
    assert.equal(game.state, 'replay');
    if (skip) game.press('replayStop');
    else for (let f = 0; f < 600 && game.state === 'replay'; f++) game.tick(game.lastTick + 33);
    assert.equal(game.state, 'result');
    assert.equal(game.payout, payout);
    assert.equal(game.season.coins, balance);
    assert.deepEqual(game.run.result, before);
    const current = JSON.parse(game.metrics.exportJSON());
    for (const key of ['starts', 'finished', 'replays', 'activeMs']) assert.equal(current[key], metrics[key]);
  }
});

test('finishing replay shows the original pickup history, impact and smash without changing the live result', () => {
  const reel = new FinishReplay(),
    store = memory(),
    season = new TourSeason(store);
  const run = makeRun(stages[0]);
  const captured = [];
  drive(run, {
    miss: [6],
    frame: (r) => {
      reel.capture(r);
      if (r.d >= LENGTH - 48 && !captured.length) captured.push(r.items.filter((i) => i.used).length);
    },
  });
  assert.ok(reel.ready && run.finished);
  season.settle(run, 'tour');
  const result = run.result,
    saved = [...store.saved],
    used = run.items.map((i) => i.used);
  for (let pass = 0; pass < 2; pass++) {
    reel.begin();
    const first = reel.advance(0).sample;
    assert.equal(first.items.filter((i) => i.used).length, captured[0]);
    assert.ok(first.d < LENGTH && !first.smashed && !first.finished);
    assert.notEqual(first.items[0], run.items[0]);
    first.items[0].used = !first.items[0].used;
    first.bricks = 0;
    let lastD = 0,
      hits = 0,
      smashes = 0,
      done = false;
    for (let f = 0; f < 1200 && !done; f++) {
      const event = reel.advance(1 / 60);
      assert.ok(event.sample.d >= lastD);
      lastD = event.sample.d;
      hits += Number(event.hit);
      smashes += Number(event.smash);
      done = event.done;
      if (done) assert.deepEqual(event.sample.result, result);
    }
    assert.ok(done);
    assert.equal(hits, 1);
    assert.equal(smashes, 1);
    assert.deepEqual(run.result, result);
    assert.deepEqual(
      run.items.map((i) => i.used),
      used,
    );
    assert.deepEqual([...store.saved], saved);
  }
});

test('a rescue is optional, once per wrecked tour run and cannot bypass a survival goal', async () => {
  const g = new TestGame('tour');
  const r = drive(g.run, { miss: [1, 2, 3] });
  assert.ok(r.crashed && r.canRepair);
  g.state = 'repair';
  const button = { textContent: '' };
  g.watchReward = async () => false;
  await g.repair(button);
  assert.equal(g.state, 'repair');
  assert.equal(r.hits, 3);
  g.watchReward = async () => true;
  g.hud.hp.children[0].classList = { remove() {} };
  g.view.querySelector = () => ({ remove() {} });
  g.say = () => {};
  await g.repair(button);
  assert.equal(g.state, 'race');
  assert.equal(g.run, r);
  assert.equal(r.hits, 2);
  assert.equal(r.over, false);
  drive(r, { miss: [1, 2, 3] });
  assert.ok(r.crashed && !r.repairWheel());
  g.settle();
  assert.equal(g.season.total, 0);
  const limited = drive(makeRun(stages.find((s) => s.targets[0].kind === 'hits')), { miss: [1, 2, 3] });
  assert.ok(limited.tourFailure);
  assert.equal(limited.repairWheel(), false);
  for (const mode of ['weekly', 'endless']) {
    const other = new TestGame(mode);
    drive(other.run, { miss: [1, 2, 3] });
    other.state = 'repair';
    other.watchReward = async () => true;
    await other.repair(button);
    assert.ok(other.run.crashed);
  }
});

test('a video trial borrows one unowned roof only until the next start', async () => {
  const g = new TestGame('tour');
  g.tour('closet');
  g.skin = 5;
  const original = g.workshop.build.design;
  const panel = (available) => tourPanel(g.season, 'closet', 0, 5, original, '', '', available);
  assert.doesNotMatch(panel(false), /trialSkin/);
  assert.match(panel(true), /trialSkin/);
  g.watchReward = async () => false;
  await g.tryRoof({});
  assert.equal(g.state, 'book');
  g.watchReward = async () => true;
  await g.tryRoof({});
  assert.equal(g.state, 'race');
  assert.equal(g.run.build.design, skins[5].design);
  assert.equal(g.workshop.build.design, original);
  assert.equal(g.season.skins.has(5), false);
  g.start();
  assert.equal(g.run.build.design, original);
});

test('practice uses two real gates, no score, ghost, payouts or telemetry, and resets before tour', () => {
  const g = new TestGame('tour');
  g.metrics = new Proxy({}, { get: (_, key) => () => assert.fail('practice emitted ' + key) });
  g.view.querySelector = () => null;
  for (const steer of [false, true]) {
    g.press('practice');
    assert.equal(g.run.chassis, 0);
    assert.equal(g.trial, undefined);
    let now = g.lastTick;
    let slow = false;
    for (let i = 0; i < 1600 && g.state === 'race'; i++) {
      const r = g.run;
      if (g.coach.rate() < 1) slow = true;
      if (r.inWindow && !r.pending) r.choose(sideOfSpring(0));
      if (r.canTrick) r.trick();
      if (r.targetLane !== null) r.tapLane(steer ? Math.sign(r.targetLane) : r.targetLane ? 0 : -1);
      g.tick((now += 1000 / 60));
    }
    assert.equal(slow, true);
    assert.equal(g.state, 'book');
    assert.equal(g.run.route.length, 1);
    assert.equal(g.run.boosts, steer ? 2 : 0);
    assert.equal(g.run.hits, steer ? 0 : 2);
    assert.match(g.view.innerHTML, steer ? /四项全中/ : /第一道绿门/);
    assert.equal(g.season.total, 0);
    assert.equal(g.payout, undefined);
  }
  g.press('tour');
  g.metrics = { start() {} };
  g.press('launchTour');
  assert.equal(g.practice, false);
  assert.equal(g.run.chassis, 2);
  assert.equal(g.run.d, 0);
});

test('a showroom preview changes the actual car, but only the selected chassis persists', () => {
  const g = new TestGame('tour');
  g.tour();
  g.press('showroom');
  assert.equal(g.run.route, stages[0].route);
  g.press('sampleChassis', '3');
  g.press('samplePart', '1');
  g.press('samplePart', '2');
  g.press('samplePart', '5');
  assert.equal(g.run.chassis, 3);
  assert.equal(g.run.route, 'WSW');
  assert.equal(g.run.magnet, true);
  assert.equal(g.run.wings, true);
  assert.equal(g.season.chassis, 2);
  assert.match(g.view.innerHTML, /翻腾弹簧/);
  g.press('tourBack');
  g.press('showroom');
  assert.equal(g.run.chassis, 2);
  g.press('chassis', '3');
  g.press('launchTour');
  assert.equal(g.run.chassis, 3);
  assert.equal(g.run.route, '');
  g.finish();
  assert.match(g.view.innerHTML, /生成战报/);
  assert.equal(g.view.innerHTML.match(/class="pass"/g)?.length, 6);
  g.skin = 20;
  g.tour('closet');
  g.press('showroom', '0');
  assert.equal(g.run.build.design, skins[20].design);
  assert.equal(g.run.route, 'SSS');
  assert.equal(g.season.skins.has(20), false);
  assert.notEqual(g.workshop.build.design, skins[20].design);
});
