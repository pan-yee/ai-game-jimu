import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export { AudioManager } from './src/audio/AudioManager';
      export { platformBridge } from './src/systems/PlatformBridge';
      export { Shockwaves } from './src/rally/RallyEffects';
      export { Track } from './src/rally/Track';
      export { RallyScene } from './src/rally/RallyScene';
      export { RallyRun, LENGTH } from './src/rally/RallyRun';
      export { stages } from './src/rally/TourStages';
    `,
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const { AudioManager, platformBridge, Shockwaves, Track, RallyScene, RallyRun, LENGTH, stages } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

function makeAudioMock(withCompressor = false) {
  const sources = [];
  const compressors = [];
  const param = () => ({
    value: 0,
    setTargetAtTime(target) { this.target = target; },
    setValueAtTime(value) { this.start = value; },
    linearRampToValueAtTime(value) { this.peak = value; },
    exponentialRampToValueAtTime(value) { this.end = value; },
  });
  const node = () => ({
    connect(next) { this.next = next; },
    disconnect() { this.next = null; },
  });
  function source() {
    const s = {
      ...node(),
      playbackRate: param(),
      frequency: param(),
      start(at = 0) { this.startAt = at; },
      stop(at) { this.stopAt = at; },
    };
    sources.push(s);
    return s;
  }
  const ctx = {
    currentTime: 0,
    state: 'running',
    destination: { id: 'dest' },
    createBuffer: (_ch, n) => ({ getChannelData: () => new Float32Array(n) }),
    createGain: () => ({ ...node(), gain: param() }),
    createBufferSource: source,
    createOscillator: source,
  };
  if (withCompressor) {
    ctx.createDynamicsCompressor = () => {
      const c = {
        ...node(),
        threshold: param(),
        knee: param(),
        ratio: param(),
        attack: param(),
        release: param(),
      };
      compressors.push(c);
      return c;
    };
  }
  return { ctx, sources, compressors };
}

test('PlatformBridge.vibrate skips vibration before user activation', (t) => {
  const origNav = globalThis.navigator;
  let calls = 0;
  let active = false;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      vibrate: () => { calls++; return true; },
      get userActivation() { return { hasBeenActive: active }; },
    },
  });
  t.after(() => {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNav });
  });
  platformBridge.vibrate('light');
  assert.equal(calls, 0);
  active = true;
  platformBridge.vibrate('light');
  assert.equal(calls, 1);
});

test('new rally SFX cues and compressor limiter produce bounded envelopes and respect mute/suspend', () => {
  const sound = new AudioManager();
  const { ctx, sources, compressors } = makeAudioMock(true);
  sound.attachNativeSfx(ctx);

  // Suspended context emits zero voices
  ctx.state = 'suspended';
  sound.playGoldWindowCue();
  sound.playTrickLaunch(true);
  sound.playGateStreak(6);
  sound.playStarChime();
  assert.equal(sources.length, 0);

  // Running context routes through the DynamicsCompressor limiter
  ctx.state = 'running';
  sound.playGoldWindowCue();
  sound.playTrickLaunch(true);
  sound.playTrickLaunch(false);
  sound.playGateStreak(3);
  sound.playGateStreak(6);
  sound.playStarChime();
  assert.equal(compressors.length, 1);
  assert.equal(compressors[0].next, ctx.destination);
  assert.ok(sources.length >= 9);
  for (const s of sources) {
    assert.ok(s.stopAt > s.startAt && s.stopAt < 0.5);
    assert.ok(s.frequency.start > 0);
    assert.ok(s.next.gain.peak > 0 && s.next.gain.peak < 0.4);
  }

  // Muted emits zero new voices
  const count = sources.length;
  sound.setVolumes(0.5, 0);
  sound.playGoldWindowCue();
  sound.playGateStreak(6);
  sound.playStarChime();
  assert.equal(sources.length, count);

  // BGM ducking updates volume smoothly and restores cleanly
  sound.duckBgm(50, 0.4);
  assert.equal(sound._duckFactor, 0.4);
  if (sound._duckTimer) clearTimeout(sound._duckTimer);
});

test('Shockwaves pool spawns, expands, expires, resets, and disposes cleanly', () => {
  const waves = new Shockwaves(4);
  let disposed = false;
  waves.mesh.geometry.addEventListener('dispose', () => { disposed = true; });
  waves.spawn(0, 0.2, 0, 0xffdf32, 4, 0.4);
  waves.spawn(1, 0.2, 0, 0x3effa8, 5, 0.5, Math.PI / 2);
  waves.update(0.1);
  assert.equal(waves.mesh.visible, true);
  assert.equal(waves.mesh.count, 2);
  waves.update(0.5);
  assert.equal(waves.mesh.visible, false);
  assert.equal(waves.mesh.count, 0);
  waves.spawn(0, 0, 0, 0xffffff, 3, 0.3);
  waves.reset();
  assert.equal(waves.mesh.count, 0);
  waves.dispose();
  assert.equal(disposed, true);
});

test('Track builds headless and hides finishArch on podium and showroom', () => {
  const track = new Track(0, 0);
  const run = new RallyRun(undefined, false, undefined, stages[0], 0);
  run.d = LENGTH;
  track.update(run, 1, false, false, false);
  assert.equal(track.finishArch.visible, true);
  track.update(run, 1, false, false, true);
  assert.equal(track.finishArch.visible, false);
  track.update(run, 1, true, false, false);
  assert.equal(track.finishArch.visible, false);
  track.dispose();
});

test('RallyScene showroom/lobby emits zero exhaust particles even with turbine equipped', () => {
  const scene = Object.create(RallyScene.prototype);
  let bursts = 0;
  scene.chips = [];
  scene.dust = 1;
  scene.debris = { update() {} };
  scene.waves = { update() {} };
  scene.flecks = {
    count: 0,
    instanceMatrix: { needsUpdate: false },
    instanceColor: { needsUpdate: false },
  };
  scene.burst = () => { bursts++; };
  const run = new RallyRun(undefined, false, undefined, stages[0], 0);
  run.route = 'WSS'; // equips turbine
  scene.particles(run, 0.05, true);
  assert.equal(bursts, 0);
  scene.particles(run, 0.05, false);
  assert.equal(bursts, 1);
});
