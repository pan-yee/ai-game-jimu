import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export * from './src/rally/Blueprints';
      export * from './src/rally/SmashFinale';
      export * from './src/rally/i18n';
      export * from './src/rally/RallyLogo';
      export * from './src/rally/TourPanel';
      export * from './src/rally/TourSeason';
      export * from './src/rally/TourStages';
      export * from './src/rally/Career';
      export * from './src/rally/TimeTrial';
      export * from './src/rally/Showroom';
      export * from './src/rally/RallyBook';
      export * from './src/rally/RallyRecords';
      export * from './src/rally/RallyRun';
      export * from './src/rally/Workshop';
    `,
  },
  write: false,
  format: 'esm',
  bundle: true,
});

const mod = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

function makeMemoryStore() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
  };
}

test('Stage 1 starter chassis and 1-tap Rocket Booster slot stay valid 16-char designs', () => {
  assert.ok(mod.validDesign(mod.STARTER_TRUCK_DESIGN));
  assert.equal(mod.hasBoosterMounted(mod.STARTER_TRUCK_DESIGN), false);
  const boosted = mod.attachBoosterToDesign(mod.STARTER_TRUCK_DESIGN);
  assert.ok(mod.validDesign(boosted));
  assert.equal(mod.hasBoosterMounted(boosted), true);
  assert.equal(boosted[mod.BOOSTER_SLOT_INDEX], '3');
  // Also upgrades STOCK cleanly into ready-to-drive boosted truck
  const fromStock = mod.attachBoosterToDesign(mod.STOCK);
  assert.ok(mod.validDesign(fromStock));
  assert.equal(mod.hasBoosterMounted(fromStock), true);
});

test('Castle-smash slow-mo finale produces a crisp 0.55s time-scale dip and scales demolished bricks', () => {
  assert.equal(mod.CASTLE_SLOWMO_DURATION, 0.55);
  const atImpact = mod.castleSlowMoScale(0.05, false, false);
  const mid = mod.castleSlowMoScale(0.35, false, false);
  const after = mod.castleSlowMoScale(0.56, false, false);
  assert.ok(atImpact < 0.3, `Expected deep slow-mo dip, got ${atImpact}`);
  assert.ok(mid > atImpact && mid < 1, `Expected smooth recovery, got ${mid}`);
  assert.equal(after, 1);
  // Reduced-motion disables time-scale dip cleanly
  assert.equal(mod.castleSlowMoScale(0.05, true, false), 1);

  const weak = mod.computeDemolishedBricks({ smashed: 1, bricks: 10, boosts: 1, tricks: 0, hits: 2 });
  const strong = mod.computeDemolishedBricks({ smashed: 3, bricks: 60, boosts: 6, tricks: 3, hits: 0 });
  assert.equal(mod.computeDemolishedBricks({ smashed: 0, bricks: 50, boosts: 6, tricks: 3, hits: 0 }), 0);
  assert.ok(weak >= 40 && strong > weak + 60);
  assert.ok(mod.castleImpactShake(3, 0) > mod.castleImpactShake(1, 0));

  const run = new mod.RallyRun();
  run.smashed = 2;
  run.smashAge = 0.1;
  run.bricks = 40;
  run.boosts = 4;
  const finale = mod.evaluateSmashFinale(run, false);
  assert.equal(finale.active, true);
  assert.ok(finale.timeScale < 0.35);
  assert.ok(finale.demolishedBricks >= 80);
});

test('Garage Blueprint Milestones unlock via destroyed bricks or stars and persist cleanly', () => {
  for (const m of mod.BLUEPRINT_MILESTONES) {
    assert.ok(mod.validDesign(m.design), `Invalid blueprint design for ${m.id}`);
    assert.ok(m.zhName.length > 0 && m.enName.length > 0);
  }
  const p0 = mod.getBlueprintProgress(0, 0);
  assert.equal(p0.unlocked.length, 1);
  assert.equal(p0.next?.id, 'twin_rocket');
  assert.equal(p0.progressPct, 0);

  const pMid = mod.getBlueprintProgress(30, 0);
  assert.equal(pMid.progressPct, 50);

  // Unlock via stars OR bricks
  const byStars = mod.getBlueprintProgress(0, 6);
  assert.ok(byStars.unlocked.some((m) => m.id === 'plasma_wing'));

  const store = makeMemoryStore();
  const tracker = new mod.BlueprintTracker(store);
  const newly = tracker.recordDemolition(75, 0);
  assert.equal(newly.length, 1);
  assert.equal(newly[0].id, 'twin_rocket');
  const reloaded = new mod.BlueprintTracker(store);
  assert.equal(reloaded.destroyedBricks, 75);
});

test('Daily Seed Challenge is deterministic per date and awards first-clear blueprint bricks once', () => {
  const d1 = new Date(2026, 11, 26, 9, 0);
  const d2 = new Date(2026, 11, 26, 22, 30);
  const dNext = new Date(2026, 11, 27, 9, 0);
  const s1 = mod.getDailySeedChallenge(d1);
  const s2 = mod.getDailySeedChallenge(d2);
  const sNext = mod.getDailySeedChallenge(dNext);

  assert.equal(s1.seedCode, s2.seedCode);
  assert.equal(s1.stage.id, s2.stage.id);
  assert.equal(s1.targetScore, s2.targetScore);
  assert.notEqual(s1.seedCode, sNext.seedCode);
  assert.match(s1.seedCode, /^BSQ-20261226-/);

  const store = makeMemoryStore();
  const tracker = new mod.BlueprintTracker(store);
  const first = tracker.recordDailySeedRun(s1, 3200, true);
  assert.equal(first.clearedNow, true);
  assert.equal(tracker.destroyedBricks, s1.bonusBricksReward);
  assert.equal(tracker.isDailySeedCleared(s1), true);
  // Repeating same day updates best score without double-granting bonus bricks
  const repeat = tracker.recordDailySeedRun(s1, 4100, true);
  assert.equal(repeat.clearedNow, false);
  assert.equal(repeat.newBest, true);
  assert.equal(tracker.destroyedBricks, s1.bonusBricksReward);
});

test('EN mode has zero CJK leaks across logo, tour, career, showroom, and route book', () => {
  const CJK = /[\u4e00-\u9fff]/;
  mod.setLang('en');
  try {
    const store = makeMemoryStore();
    const season = new mod.TourSeason(store);
    const career = new mod.Career(store);
    const trial = new mod.TimeTrial(0, store);
    const records = new mod.RallyRecords('manual', store, 0);
    const run = new mod.RallyRun(undefined, false, { course: 0, design: mod.STARTER_TRUCK_DESIGN }, mod.stages[0], 0);
    run.route = 'SWS';

    const surfaces = [
      mod.rallyLogo(true),
      mod.rallyLogo(false),
      mod.tourPanel(season, 'tour', 0, 0, mod.STOCK, '', ''),
      mod.tourPanel(season, 'weekly', 0, 0, mod.STOCK, '', ''),
      mod.tourPanel(season, 'endless', 0, 0, mod.STOCK, '', ''),
      mod.tourPanel(season, 'closet', 0, 0, mod.STOCK, '', ''),
      mod.careerPanel(career, trial, 0),
      mod.showroomPanel(run, false, true),
      mod.routeBook(records, null),
    ];
    for (const html of surfaces) {
      assert.doesNotMatch(html, CJK, `Found CJK leak in EN HTML:\n${html.slice(0, 300)}`);
    }
  } finally {
    mod.setLang('zh');
  }
});
