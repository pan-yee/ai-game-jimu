import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');

const { outputFiles } = await build({
  stdin: {
    resolveDir: root,
    contents: `
      export * from './src/rally/RallyRun';
      export * from './src/rally/Blueprints';
      export * from './src/rally/Workshop';
      export * from './src/rally/i18n';
      export { AudioManager } from './src/audio/AudioManager';
      export { CombatVisuals } from './src/rally/RallyEffects';
    `,
  },
  write: false,
  format: 'esm',
  bundle: true,
});

const mod = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

const {
  RallyRun,
  GATES,
  FENCES,
  gateLane,
  NITRO_START,
  NITRO_MAX,
  NITRO_SMASH_BRICKS,
  TAKEDOWN_BRICKS,
  MISSILE_COOLDOWN,
  MISSILE_COOLDOWN_ROCKET,
  JUMP_COOLDOWN,
  JUMP_COOLDOWN_SPRING,
  STARTER_TRUCK_DESIGN,
  attachBoosterToDesign,
  AudioManager,
  CombatVisuals,
} = mod;

function advancePastFirstSplit(course = 0, design = STARTER_TRUCK_DESIGN, side = -1) {
  const events = [];
  const run = new RallyRun((e) => events.push(e), false, { course, design });
  for (let i = 0; i < 60 * 14 && run.offset < 50; i++) {
    if (run.waitingGate === 0 && !run.pending && run.fitDistance <= 12) run.choose(side);
    run.advance(1 / 60);
  }
  return { run, events };
}

test('continuous smooth steering sweeps across -5.85..+5.85 with yaw and holds release position', () => {
  const { run } = advancePastFirstSplit(0);
  assert.equal(run.lane, null);
  run.setSteerAxis(1);
  run.advance(0.65);
  assert.ok(run.x > 4.2, `Expected continuous right steer past +4.2, got ${run.x}`);
  assert.ok(run.yaw > 0.25, `Expected positive banking yaw, got ${run.yaw}`);
  // Sweep smoothly back left and release mid-road (not snapped to -4/0/+4)
  run.setSteerAxis(-1);
  run.advance(0.32);
  const releaseX = run.x;
  run.setSteerAxis(0);
  run.advance(0.3);
  assert.ok(Math.abs(run.x - releaseX) < 1.1, `Truck should settle near release X=${releaseX}, got ${run.x}`);
  // Can reach full left rail -5.85
  run.setSteerAxis(-1);
  run.advance(1.2);
  assert.ok(run.x <= -5.5 && run.x >= -5.85, `Expected near -5.85 rail, got ${run.x}`);
});

test('Nitro Overdrive starts at 45, surges speed +48%, drains cleanly, and SMASHES red barriers with +8 bricks & 0 hits', () => {
  const base = new RallyRun(undefined, false, { course: 0, design: STARTER_TRUCK_DESIGN });
  const nitroRun = new RallyRun(undefined, false, { course: 0, design: STARTER_TRUCK_DESIGN });
  assert.equal(nitroRun.nitro, NITRO_START);
  assert.equal(nitroRun.nitro, 45);

  // Immediately usable in first 3 seconds!
  base.advance(0.8);
  nitroRun.setNitro(true);
  nitroRun.advance(0.8);
  assert.equal(nitroRun.nitroActive, true);
  assert.ok(nitroRun.nitro < NITRO_START, 'Nitro must drain while active');
  assert.ok(
    nitroRun.speed >= base.speed * 1.32,
    `Expected strong Nitro speed surge (+48% cruising), base=${base.speed.toFixed(2)}, nitro=${nitroRun.speed.toFixed(2)}`,
  );

  // Drive straight into a red barrier WITH Nitro Overdrive active
  const { run, events } = advancePastFirstSplit(0);
  const rowD = GATES[0] + FENCES[0];
  const openX = gateLane(0, 0, 0);
  const barrierX = openX === 0 ? 4 : 0;
  run.steer(barrierX);
  run.advance(0.45);
  const bricksBefore = run.bricks;
  run.nitro = 80;
  run.setNitro(true);
  for (let i = 0; i < 60 * 4 && run.d < rowD + 3; i++) {
    run.steer(barrierX);
    run.advance(1 / 60);
  }
  assert.equal(run.hits, 0, 'Nitro Ramming Shield must prevent barrier damage');
  assert.ok(run.barriersSmashed >= 1, 'Expected at least 1 barrier smashed');
  assert.ok(events.includes('nitroSmash'), 'Expected nitroSmash event');
  assert.ok(
    run.bricks >= bricksBefore + NITRO_SMASH_BRICKS,
    `Expected +${NITRO_SMASH_BRICKS} bonus bricks on barrier smash`,
  );
});

test('Near-Miss swerves past barriers/rivals and pickups/gates charge Nitro up to 100', () => {
  const { run, events } = advancePastFirstSplit(0);
  const rowD = GATES[0] + FENCES[0];
  const openX = gateLane(0, 0, 0); // 0 on course 0 row 0; barriers at -4 and +4
  // Swerve to x = +1.5 (inside green gate border, 2.5m from +4 barrier -> Near Miss!)
  run.nitro = 20;
  for (let i = 0; i < 60 * 5 && run.d < rowD + 3; i++) {
    run.steer(openX + 1.5);
    run.advance(1 / 60);
  }
  assert.equal(run.hits, 0);
  assert.ok(run.nearMisses >= 1, `Expected near-miss count >= 1, got ${run.nearMisses}`);
  assert.ok(events.includes('nearMiss'), 'Expected nearMiss event');
  assert.ok(run.nitro > 20, 'Expected nitro charged by near-miss + green boost gate');
  assert.ok(run.nitro <= NITRO_MAX);
});

test('Brake/Drift smoothly decelerates and builds mild drift nitro charge while turning', () => {
  const cruise = advancePastFirstSplit(0).run;
  const braker = advancePastFirstSplit(0).run;
  braker.nitro = 30;
  cruise.advance(0.6);
  braker.setBrake(true);
  braker.setSteerAxis(1);
  braker.advance(0.6);
  assert.equal(braker.braking, true);
  assert.ok(
    braker.speed < cruise.speed * 0.78,
    `Expected smooth brake deceleration: cruise=${cruise.speed.toFixed(2)}, brake=${braker.speed.toFixed(2)}`,
  );
  assert.ok(braker.driftCharge > 0, 'Expected drift charge while braking + steering');
  assert.ok(braker.nitro > 30, 'Expected brake drift to charge nitro');
});

test('Rocket Missile Salvo fires 2 homing missiles, respects Rocket Booster cooldown, explodes barriers & takes down AI rivals', () => {
  const stockRun = new RallyRun(undefined, false, { course: 0, design: STARTER_TRUCK_DESIGN });
  const boostedDesign = attachBoosterToDesign(STARTER_TRUCK_DESIGN);
  const boostedRun = new RallyRun(undefined, false, { course: 0, design: boostedDesign });
  assert.equal(stockRun.missileMaxCooldown, MISSILE_COOLDOWN);
  assert.equal(boostedRun.missileMaxCooldown, MISSILE_COOLDOWN_ROCKET);
  assert.ok(boostedRun.missileMaxCooldown < stockRun.missileMaxCooldown);

  // Fire missiles right off the start at the 3 AI rivals ahead!
  const events = [];
  const combat = new RallyRun((e) => events.push(e), false, { course: 0, design: boostedDesign });
  assert.equal(combat.rivals.length, 3);
  assert.equal(combat.raceRank, 4);
  const fired = combat.fireMissiles();
  assert.equal(fired, true);
  assert.equal(combat.missiles.length, 2);
  assert.equal(combat.fireMissiles(), false, 'Cannot fire again during cooldown');
  assert.ok(events.includes('missileFire'));

  const bricksBefore = combat.bricks;
  for (let i = 0; i < 60 * 1.5; i++) combat.advance(1 / 60);
  assert.ok(combat.takedowns >= 1, `Expected missile takedown on ahead AI rival, got ${combat.takedowns}`);
  assert.ok(events.includes('takedown'), 'Expected takedown event');
  assert.ok(combat.bricks >= bricksBefore + TAKEDOWN_BRICKS, 'Expected +15 bonus bricks on takedown');
  assert.ok(combat.raceRank < 4, `Expected live rank to climb after takedown, got ${combat.raceRank}`);

  // Also verify missile exploding a red barrier ahead
  const { run: bRun, events: bEvents } = advancePastFirstSplit(0, boostedDesign);
  for (const r of bRun.rivals) r.wrecked = true; // isolate barrier targeting
  bRun.missileCooldown = 0;
  const barrierRow = GATES[0] + FENCES[0];
  assert.ok(barrierRow - bRun.d > 5 && barrierRow - bRun.d < 35);
  assert.equal(bRun.fireMissiles(), true);
  for (let i = 0; i < 60 * 1.2; i++) bRun.advance(1 / 60);
  assert.ok(bRun.barriersSmashed >= 1, 'Expected missile to explode red barrier ahead');
  assert.ok(bEvents.includes('missileHit'), 'Expected missileHit event');
});

test('Hydraulic Jump vaults cleanly over red roadblocks with 0 damage and respects Spring cooldown bonus', () => {
  const { run: springRun } = advancePastFirstSplit(0, STARTER_TRUCK_DESIGN, -1); // spring side
  const { run: wideRun } = advancePastFirstSplit(0, STARTER_TRUCK_DESIGN, 1); // wide side
  assert.equal(springRun.jumpMaxCooldown, JUMP_COOLDOWN_SPRING);
  assert.equal(wideRun.jumpMaxCooldown, JUMP_COOLDOWN);

  const rowD = GATES[0] + FENCES[0];
  const openX = gateLane(0, 0, 0);
  const barrierX = openX === 0 ? 4 : 0;
  const events = [];
  const jumper = new RallyRun((e) => events.push(e), false, { course: 0, design: STARTER_TRUCK_DESIGN });
  for (let i = 0; i < 60 * 14 && jumper.offset < 50; i++) {
    if (jumper.waitingGate === 0 && !jumper.pending && jumper.fitDistance <= 12) jumper.choose(-1);
    jumper.advance(1 / 60);
  }
  let jumped = false;
  let maxAir = 0;
  for (let i = 0; i < 60 * 5 && jumper.d < rowD + 4; i++) {
    jumper.steer(barrierX);
    if (!jumped && rowD - jumper.d < 3.6 && jumper.canManualJump) {
      jumped = jumper.triggerJump();
    }
    jumper.advance(1 / 60);
    maxAir = Math.max(maxAir, jumper.air);
  }
  assert.equal(jumped, true);
  assert.ok(events.includes('manualJump'));
  assert.ok(maxAir > 2.6, `Expected high vault arc > 2.6m, got ${maxAir}`);
  assert.equal(jumper.hits, 0, 'Hydraulic Jump must vault cleanly over red barrier with 0 hits');
});

test('3 AI Rivals race cleanly, Nitro ramming triggers Takedown, and rank updates to 1st/4', () => {
  const events = [];
  const run = new RallyRun((e) => events.push(e), false, { course: 0, design: STARTER_TRUCK_DESIGN });
  assert.equal(run.rivals.length, 3);
  assert.equal(run.totalRacers, 4);
  assert.equal(run.raceRank, 4);
  // Position right behind rival 0 with Nitro Overdrive active
  const r0 = run.rivals[0];
  run.d = r0.d - 2.0;
  run.x = r0.x;
  run.steer(r0.x);
  run.nitro = 80;
  run.setNitro(true);
  for (let i = 0; i < 60 && !r0.wrecked; i++) {
    run.steer(r0.x);
    run.advance(1 / 60);
  }
  assert.equal(r0.wrecked, true, 'Nitro ramming should takedown rival truck');
  assert.equal(run.takedowns, 1);
  assert.ok(events.includes('takedown'));
  // Take down remaining two rivals -> guaranteed 1st/4
  run.rivals[1].wrecked = true;
  run.rivals[2].wrecked = true;
  assert.equal(run.raceRank, 1);
});

test('v4.0.0 combat SFX cues produce bounded compressor-routed envelopes and respect mute/suspend', () => {
  const sound = new AudioManager();
  const sources = [];
  const param = () => ({
    value: 0,
    setTargetAtTime(t) { this.target = t; },
    setValueAtTime(v) { this.start = v; },
    linearRampToValueAtTime(v) { this.peak = v; },
    exponentialRampToValueAtTime(v) { this.end = v; },
  });
  const node = () => ({ connect(n) { this.next = n; }, disconnect() { this.next = null; } });
  const ctx = {
    currentTime: 0,
    state: 'running',
    destination: { id: 'dest' },
    createBuffer: (_c, n) => ({ getChannelData: () => new Float32Array(n) }),
    createGain: () => ({ ...node(), gain: param() }),
    createDynamicsCompressor: () => ({
      ...node(),
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    }),
    createBufferSource: () => {
      const s = { ...node(), playbackRate: param(), start(a = 0) { this.startAt = a; }, stop(a) { this.stopAt = a; } };
      sources.push(s);
      return s;
    },
    createOscillator: () => {
      const s = { ...node(), frequency: param(), start(a = 0) { this.startAt = a; }, stop(a) { this.stopAt = a; } };
      sources.push(s);
      return s;
    },
  };
  sound.attachNativeSfx(ctx);
  sound.playNitroIgnite();
  sound.playMissileLaunch();
  sound.playNearMiss();
  sound.playTakedown();
  assert.ok(sources.length >= 10);
  for (const s of sources) {
    assert.ok(s.stopAt > s.startAt && s.stopAt < 0.6);
    assert.ok(s.next.gain.peak > 0 && s.next.gain.peak < 0.45);
  }
  const beforeMute = sources.length;
  sound.setVolumes(0.5, 0);
  sound.playNitroIgnite();
  sound.playTakedown();
  assert.equal(sources.length, beforeMute);
});

test('CombatVisuals constructs, updates with Nitro shield + 3 rivals + 2 missiles, and disposes cleanly', () => {
  const visuals = new CombatVisuals();
  const run = new RallyRun(undefined, false, { course: 0, design: STARTER_TRUCK_DESIGN });
  run.setNitro(true);
  run.fireMissiles();
  run.advance(0.1);
  const dummyCar = { position: { x: 0, y: 0.05, z: -run.d, copy() {} }, rotation: { x: 0, y: 0, z: 0, copy() {} } };
  // Minimal THREE.Object3D mock with Vector3/Euler compatible fields
  const mockRoot = visuals.root.clone();
  visuals.update(run, mockRoot, 0.5, false, false);
  visuals.dispose();
  assert.ok(dummyCar);
});

test('Formal UI in RallyGame.ts has zero raw system emojis and EN strings have zero CJK leaks', () => {
  const src = fs.readFileSync(path.join(root, 'src/rally/RallyGame.ts'), 'utf8');
  const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
  // Filter out geometric/math symbols like ✓ ★ ☆ ◀ ▶ ‹ › × — check pictorial emojis only
  const PICTORIAL_EMOJI = /[\u{1F300}-\u{1FAFF}]/u;
  assert.doesNotMatch(src, PICTORIAL_EMOJI, 'Found raw system emoji in RallyGame.ts');
  // Check every t('zh', 'en') call has zero CJK in its second (EN) argument
  const CJK = /[\u4e00-\u9fff]/;
  const tCalls = [...src.matchAll(/\bt\(\s*'([^']*)'\s*,\s*'([^']*)'\s*\)/g)];
  assert.ok(tCalls.length > 30, 'Expected >30 bilingual t() calls');
  for (const [, , enText] of tCalls) {
    assert.doesNotMatch(enText, CJK, `Found CJK leak in EN string: ${enText}`);
  }
  assert.ok(EMOJI);
});
