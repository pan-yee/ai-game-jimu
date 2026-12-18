import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `export { RaceTouch } from './src/rally/RaceTouch';
                export { RallyRun } from './src/rally/RallyRun';`,
    resolveDir: process.cwd(),
  },
  write: false,
  bundle: true,
  format: 'esm',
});
const { RaceTouch, RallyRun } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);
const portrait = { leftEnd: 135, rightStart: 255 };

test('a second thumb immediately overrides the first and release events cannot reverse a turn', () => {
  const run = new RallyRun(),
    pad = new RaceTouch();
  pad.begin(run, 1, 60, -1, portrait);
  assert.equal(run.target, -4);
  pad.begin(run, 2, 330, 1, portrait);
  assert.equal(run.target, 4);
  pad.move(run, 1, 190, 390, true);
  pad.end(run, 1, 390);
  pad.cancel(1);
  assert.equal(pad.held(run), 1);
  assert.equal(run.target, 4);
  pad.begin(run, 3, 180, 0, portrait);
  assert.equal(run.target, 0);
  pad.cancel(3);
  pad.move(run, 2, 330, 390, true);
  pad.end(run, 2, 390);
  assert.equal(pad.held(run), null);
  assert.equal(run.target, 0);
});

test('a thumb still held when the green arrow appears selects the exit, an earlier tap does not', () => {
  for (const released of [true, false]) {
    const run = new RallyRun(),
      pad = new RaceTouch();
    run.advance(2.6);
    run.choose(-1);
    run.advance(1.8);
    pad.begin(run, 1, 330, 1, portrait);
    assert.equal(run.innerLine, true);
    if (released) pad.end(run, 1, 390);
    while (run.offset < 43) {
      run.advance(1 / 60);
      pad.held(run);
    }
    assert.equal(run.queuedLane, released ? null : 1);
    pad.end(run, 1, 390);
    run.advance(1.5);
    assert.ok(released ? run.x < -1 : run.x > 3.5);
  }
});

test('one thumb can slide across three stable lanes without oscillating at their edges', () => {
  for (const [width, leftEnd, rightStart] of [
    [390, 135, 255],
    [844, 265, 579],
  ]) {
    const run = new RallyRun(),
      pad = new RaceTouch();
    pad.begin(run, 7, 60, -1, { leftEnd, rightStart });
    for (const [x, target] of [
      [leftEnd + 3, -4],
      [leftEnd + 9, 0],
      [leftEnd - 3, 0],
      [rightStart + 9, 4],
      [leftEnd - 10, -4],
    ]) {
      pad.move(run, 7, x, width, true);
      assert.equal(run.target, target);
    }
    pad.end(run, 7, width);
    assert.equal(run.target, -4);
  }
});

test('held direction does not auto-pick a part and a previous tap cannot fire after the fork', () => {
  const run = new RallyRun(),
    pad = new RaceTouch();
  pad.begin(run, 1, 60, -1, portrait);
  run.advance(2.6);
  assert.equal(run.waitingGate, 0);
  pad.move(run, 1, 340, 390, true);
  pad.end(run, 1, 390);
  assert.equal(run.pending, null);
  pad.begin(run, 2, 340, null);
  run.choose(-1);
  run.advance(1.8);
  assert.equal(run.route, 'S');
  pad.end(run, 2, 390);
  assert.equal(run.target, -3.5);
  assert.equal(run.perfectCount, 1);
});

test('small touch jitter remains a tap and a short deliberate drag reaches the adjacent lane', () => {
  const run = new RallyRun(),
    pad = new RaceTouch();
  pad.begin(run, 1, 50, null);
  pad.move(run, 1, 59, 390, true);
  pad.end(run, 1, 390);
  assert.equal(run.target, -4);
  pad.begin(run, 2, 300, null);
  pad.move(run, 2, 228, 844, true);
  pad.end(run, 2, 844);
  assert.equal(run.target, -4);
  pad.begin(run, 3, 100, null);
  pad.move(run, 3, 172, 844, true);
  assert.equal(run.target, 4);
  pad.cancel();
  pad.move(run, 3, 110, 844, true);
  assert.equal(run.target, 4);
});

test('a thumb on the course can be superseded without misinterpreting the old release as a tap', () => {
  const run = new RallyRun(),
    pad = new RaceTouch();
  pad.begin(run, 41, 20, null);
  pad.begin(run, 42, 350, 1, portrait);
  pad.end(run, 42, 390);
  pad.end(run, 41, 390);
  assert.equal(run.target, 4);
  const old = new RallyRun(undefined, false, null);
  pad.begin(old, 52, 40, -1);
  assert.equal(pad.held(old), -1);
  assert.equal(old.target, -2.2);
  pad.cancel();
  assert.equal(pad.held(old), null);
});
