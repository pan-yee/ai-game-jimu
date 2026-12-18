import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/rally/TimeTrial';
      export * from './src/rally/RallyRun';
      export * from './src/rally/Workshop';
      export { readDuel, readChallengeInput } from './src/rally/RallyBook';
      export { challengeHash } from './src/rally/RallyRecords';
      export { GhostCar } from './src/rally/GhostCar';
      export { drawTrack } from './src/rally/CanvasTrack';
      export { roadX } from './src/rally/Road';
    `,
    resolveDir: process.cwd(),
  },
  write: false,
  format: 'esm',
  bundle: true,
});
const {
  TimeTrial,
  readReplay,
  RallyRun,
  sideOfSpring,
  patterns,
  combinations,
  LENGTH,
  readDuel,
  readChallengeInput,
  challengeHash,
  GhostCar,
  drawTrack,
  roadX,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

function storage() {
  const data = new Map();
  return { data, getItem: (k) => data.get(k), setItem: (k, value) => data.set(k, value) };
}

// Drive through the real gates. Keep observations independent of the recorder
// so the replay can be compared against the car the player actually drove.
function drive(
  trial,
  route,
  {
    course = 0,
    fps = 60,
    design = patterns[1],
    miss = 0,
    skipBricks = false,
    auto = false,
    wait = false,
  } = {},
) {
  const run = new RallyRun(undefined, auto, { course, design });
  const samples = [];
  trial.begin();
  let previous = null,
    row = 0;
  for (let i = 0; i < fps * 100 && !run.over; i++) {
    const index = run.waitingGate;
    if (index >= 0 && run.fitDistance <= 12 && (!wait || i > 12 * fps)) {
      run.choose(sideOfSpring(index) * (route[index] === 'S' ? 1 : -1));
    }
    if (run.canTrick) run.trick();
    if (skipBricks && run.lane && run.offset < 40) run.steer(run.lane * 5.7);
    if (previous !== run.targetLane) {
      previous = run.targetLane;
      if (previous !== null) run.tapLane(++row <= miss ? (previous === 0 ? 1 : 0) : Math.sign(previous));
    }
    run.advance(1 / fps);
    if (!run.over || fps === 60) trial.record(run);
    const { time, d, x, air, yaw, route: parts, hits } = run;
    samples.push({ time, d, x, air, yaw, route: parts, hits });
  }
  assert.ok(run.over);
  const best = trial.finish(run); // Also captures the final frame.
  return { run, best, samples };
}

test('personal ghost preserves jumps, damage and steering on the race clock, including a gate stop', () => {
  const store = storage();
  const trial = new TimeTrial(0, store);
  assert.equal(trial.ghostAt(0), null);
  assert.equal(trial.fastest, null);
  assert.equal(trial.exportReplay(), '');
  const { run, best, samples } = drive(trial, 'SWS', { miss: 2, fps: 10, wait: true });
  assert.ok(best && run.finished && run.hits === 2);
  const saved = new TimeTrial(0, store);
  assert.deepEqual(saved.fastest, run.result);
  assert.equal(saved.exportReplay(), '', 'a stored personal best cannot impersonate the latest finish');
  assert.deepEqual(saved.ghostAt(0), { x: 0, d: 0, air: 0, yaw: 0, route: '', hits: 0 });
  assert.equal(saved.ghostAt(-1), null);
  assert.equal(saved.ghostAt(NaN), null);
  assert.equal(saved.ghostAt(run.time + 1), null);
  assert.equal(saved.ghostAt(run.result.seconds).d, LENGTH);
  const middle = saved.ghostAt(0.15);
  assert.ok(Math.abs(middle.d - (samples[0].d + samples[1].d) / 2) < 0.001);
  for (const s of samples.filter((s) => s.time > 10)) {
    const frame = saved.ghostAt(s.time);
    for (const key of ['d', 'x', 'air', 'yaw']) assert.ok(Math.abs(s[key] - frame[key]) < 0.001);
    assert.equal(frame.route, s.route);
    assert.equal(frame.hits, s.hits);
  }
  saved.fastest.build.design = 'bad';
  saved.board[0].score = -1;
  saved.ghostAt(0).hits = 7;
  assert.deepEqual(saved.board, [run.result]);
  assert.equal(saved.ghostAt(0).hits, 0);
});

test('top five rank by time then score, with designs, one settlement, and no stale or mixed attempts', () => {
  const store = storage(),
    trial = new TimeTrial(0, store);
  const first = drive(trial, 'SSS', { skipBricks: true });
  const winner = drive(trial, 'SSS', { design: patterns[3] });
  assert.equal(first.run.result.seconds, winner.run.result.seconds);
  assert.ok(winner.run.score > first.run.score && winner.best);
  assert.equal(trial.finish(winner.run), false);
  assert.equal(drive(trial, 'SSS', { design: patterns[3] }).best, false);
  assert.equal(trial.board.length, 2);
  const results = [first.run.result, winner.run.result];
  for (const r of combinations.slice(1)) results.push(drive(trial, r).run.result);
  results.sort((a, b) => a.seconds - b.seconds || b.score - a.score);
  assert.deepEqual(trial.board, results.slice(0, 5));
  assert.deepEqual(new TimeTrial(0, store).board, trial.board);
  assert.deepEqual(new TimeTrial(1, store).board, []);
  for (const opts of [{ course: 1 }, { auto: true }, { miss: 3 }]) {
    assert.equal(drive(trial, 'SSS', opts).best, false);
    assert.equal(trial.exportReplay(), '');
  }
  trial.begin();
  trial.record(new RallyRun());
  assert.equal(trial.finish(winner.run), false);
  trial.begin();
  assert.equal(trial.finish(winner.run), false, 'no invented trajectory after a missing recording');
  assert.deepEqual(trial.board, results.slice(0, 5));
});

test('corrupt, cross-course or denied storage cannot inject ghosts or prevent in-memory play', () => {
  const store = storage();
  const { run } = drive(new TimeTrial(2, store), 'WSW', { course: 2 });
  const raw = [...store.data.values()][0];
  const read = (text, course = 2) => new TimeTrial(course, { getItem: () => text });
  assert.deepEqual(read(raw).fastest, run.result);
  assert.equal(read(raw, 0).fastest, null);
  for (const poison of [
    (v) => (v.ghost[2].ms = 0),
    (v) => (v.ghost[2].x = 100),
    (v) => (v.ghost[2].air = null),
    (v) => (v.ghost[2].route = '<script>'),
    (v) => v.ghost.pop(),
    (v) => v.board.push(v.board[0]),
    (v) => (v.board[0] = null),
  ]) {
    const data = JSON.parse(raw);
    poison(data);
    assert.equal(read(JSON.stringify(data)).ghostAt(1), null);
  }
  assert.equal(read('{').fastest, null);
  const denied = () => {
    throw new Error('disabled');
  };
  const memory = new TimeTrial(0, { getItem: denied, setItem: denied });
  assert.equal(drive(memory, 'WWW').best, true);
  assert.equal(memory.ghostAt(memory.fastest.seconds).d, LENGTH);
});

test('shared URLs and pasted codes round-trip both the latest drive and a restored personal record', () => {
  const store = storage();
  const trial = new TimeTrial(0, store);
  drive(trial, 'SSS');
  const last = drive(trial, 'WWW', { wait: true }).run.result;
  const restored = new TimeTrial(0, store);
  assert.notEqual(restored.fastest.seconds, last.seconds);
  for (const [run, trace] of [
    [last, trial.exportReplay()],
    [restored.fastest, restored.exportFastest()],
  ]) {
    const hash = challengeHash(run);
    const url = new URL('https://example.com/game/');
    url.hash = hash + '~' + trace;
    const duel = readDuel(url.href);
    assert.deepEqual(duel.goal, run);
    assert.equal(duel.hash, url.hash);
    assert.equal(duel.replay(run.seconds).d, LENGTH);
    assert.deepEqual(readChallengeInput('  ' + duel.hash + '  '), run);
    assert.equal(readDuel(hash).replay, null);
    for (const bad of [
      hash + '~',
      url.hash + '~',
      url.hash.slice(0, -1),
      hash + '~<script>',
      hash + '~' + trace.repeat(10),
    ]) {
      assert.equal(readDuel(bad), null);
    }
  }
});

test('ghost follows the same bend in both renderers and fades on top of the driver', () => {
  const ghost = new GhostCar();
  for (const course of [0, 1, 2]) {
    const run = new RallyRun(undefined, false, { course, design: patterns[0] });
    run.d = 52;
    const frame = { d: 58, x: -3.5, yaw: 0.12, air: 2.8, hits: 0, route: 'S' };
    ghost.update(frame, run);
    assert.equal(ghost.root.visible, true);
    assert.equal(ghost.root.position.x, roadX(frame.d, course) + frame.x);
    assert.equal(ghost.root.position.y, frame.air + 0.09);
    const translations = [];
    let depth = 0;
    const ctx = {
      save() {
        depth++;
      },
      restore() {
        depth--;
      },
      rotate() {},
      scale() {},
      fillText() {},
      fillRect(...args) {
        assert.ok(args.every(Number.isFinite));
      },
      translate(x, y) {
        translations.push([x, y]);
      },
    };
    drawTrack(ctx, 320, 568, run, false, 'wide', 0, 0, false, false, false, frame, 3);
    assert.equal(depth, 0);
    assert.equal(translations.length, 2);
    const expected = 160 + ((frame.x + roadX(frame.d, course) - roadX(run.d, course)) * 20 * 12) / 18;
    assert.ok(Math.abs(translations[0][0] - expected) < 1e-6);
    for (const other of [
      null,
      { ...frame, d: run.d, x: 0, air: 0 },
      { ...frame, d: run.d - 5 },
      { ...frame, d: LENGTH },
    ]) {
      ghost.update(other, run);
      assert.equal(ghost.root.visible, false);
    }
  }
  ghost.dispose();
});

test('friend replay follows the latest actual drive, fits the URL, and is bound to that result', () => {
  for (const course of [0, 1, 2]) {
    const trial = new TimeTrial(course, storage());
    for (const [i, route] of combinations.entries()) {
      const { run, samples } = drive(trial, route, { course, fps: [10, 30, 60, 144][i % 4], miss: i % 3 });
      const code = trial.exportReplay();
      assert.match(code, /^[a-zA-Z0-9_-]{1,1100}$/);
      const ghost = readReplay(code, run.result);
      assert.ok(ghost, course + route);
      assert.equal(ghost(run.result.seconds).d, LENGTH);
      assert.equal(ghost(run.result.seconds + 0.1), null);
      for (const s of samples) {
        if (s.time > run.result.seconds) continue;
        const f = ghost(s.time);
        for (const k of ['d', 'x', 'air']) {
          assert.ok(Math.abs(f[k] - s[k]) < 0.35, [course, route, s.time, k, f[k], s[k]].join(' '));
        }
        if (s.time > 0.01) {
          const before = ghost(s.time - 0.01);
          assert.ok(s.route.startsWith(before.route) && s.hits >= before.hits);
        }
      }
      assert.equal(readReplay(code, { ...run.result, score: run.score + 1 }), null);
      for (const bad of [
        '',
        code.slice(0, -8),
        code + '~',
        code + 'A'.repeat(1100),
        code.slice(0, 3) + (code[3] === 'A' ? 'B' : 'A') + code.slice(4),
      ]) {
        assert.equal(readReplay(bad, run.result), null);
      }
    }
  }
});
