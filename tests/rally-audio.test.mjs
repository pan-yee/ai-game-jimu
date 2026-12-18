import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/audio/AudioManager.ts'],
  write: false,
  bundle: true,
  format: 'esm',
});
const { AudioManager } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

// Capture the scheduled audio graph, without opening a sound device.
function audioClock() {
  const sources = [];
  const param = () => ({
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
      ...node(), playbackRate: param(), frequency: param(),
      start(at = 0) { this.startAt = at; },
      stop(at) {
        assert.equal(this.stopAt, undefined);
        this.stopAt = at;
      },
    };
    sources.push(s);
    return s;
  }
  return {
    currentTime: 0, state: 'running', destination: {}, sources,
    createBuffer: (_channels, n) => {
      const samples = new Float32Array(n);
      return { getChannelData: () => samples };
    },
    createGain: () => ({ ...node(), gain: param() }),
    createBufferSource: source,
    createOscillator: source,
  };
}

test('rally loops respond to speed, grip and flight, then release on pause and mute', () => {
  const sound = new AudioManager();
  const clock = audioClock();
  sound.attachNativeSfx(clock);
  sound.updateDrive(8, false, 0, 0);
  const [motor, road] = clock.sources;
  const bus = motor.next.next;
  assert.equal(road.next.next, bus);
  assert.equal(bus.next, clock.destination);
  for (const src of [motor, road]) {
    assert.ok(src.loop);
    const data = src.buffer.getChannelData(0);
    assert.ok(data.every(Number.isFinite) && data.some(x => Math.abs(x) > 0.1));
  }
  const initialPitch = motor.playbackRate.target;
  const rolling = road.next.gain.target;
  clock.currentTime += 0.1;
  sound.updateDrive(13, true, 0, -1);
  assert.ok(motor.playbackRate.target > initialPitch);
  assert.ok(road.next.gain.target > rolling);
  const grounded = motor.next.gain.target;
  clock.currentTime += 0.1;
  sound.updateDrive(13, true, 2, 1);
  assert.ok(motor.next.gain.target < grounded);
  assert.equal(clock.sources.length, 2);

  sound.stopDrive();
  sound.stopDrive();
  for (const src of [motor, road]) {
    assert.ok(src.stopAt > clock.currentTime && src.stopAt < clock.currentTime + 0.1);
    assert.equal(src.next.gain.target, 0);
    src.onended();
    assert.equal(src.next, null);
  }
  clock.currentTime += 1;
  sound.updateDrive(7, false, 0, 0);
  assert.equal(clock.sources[2].buffer, motor.buffer);
  sound.setVolumes(0.5, 0);
  assert.equal(bus.gain.value, 0);
  assert.ok(clock.sources[2].stopAt && clock.sources[3].stopAt);
  sound.updateDrive(10, true, 0, 0);
  sound.playRallyImpact('smash');
  assert.equal(clock.sources.length, 4);
});

test('impact envelopes are finite and short, with no playback when suspended or unavailable', () => {
  const sound = new AudioManager();
  sound.unlock();
  sound.updateDrive(10, false, 0, 0);
  sound.playRallyImpact('hit');
  const clock = audioClock();
  clock.state = 'suspended';
  sound.attachNativeSfx(clock);
  sound.updateDrive(9, false, 0, 0);
  sound.playRallyImpact('land');
  assert.equal(clock.sources.length, 0);
  clock.state = 'running';
  sound.updateDrive(0, false, 0, 0);
  assert.equal(clock.sources.length, 0);
  for (const kind of ['land', 'hit', 'boost', 'smash', 'trick']) {
    const start = clock.sources.length;
    sound.playRallyImpact(kind);
    const voices = clock.sources.slice(start);
    assert.ok(voices.length > 0);
    for (const voice of voices) {
      assert.ok(voice.stopAt > voice.startAt && voice.stopAt < 0.5);
      assert.ok(voice.frequency.start > 0 && voice.frequency.end > 0);
      if (kind === 'trick') assert.ok(voice.frequency.start <= voice.frequency.end);
      else assert.equal(voice.frequency.start < voice.frequency.end, kind === 'boost');
      assert.ok(voice.next.gain.peak < 0.5 && voice.next.gain.end <= 0.001);
    }
  }
});
