import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { buildSync } from 'esbuild';
import { summarize } from '../scripts/rally-metrics.mjs';

const { outputFiles } = buildSync({
  entryPoints: ['src/rally/RallyMetrics.ts'],
  bundle: true,
  write: false,
  format: 'esm',
});
const { RallyMetrics, isMetricsSnapshot } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

const date = (offset, hour = 12) => new Date(2026, 2, 7 + offset, hour).getTime();
function harness(at = date(0)) {
  const store = {
    writes: 0,
    saved: null,
    getItem() {
      return this.saved;
    },
    setItem(_k, value) {
      this.saved = value;
      this.writes++;
    },
  };
  const init = () => new RallyMetrics(store, () => at);
  const m = init();
  return {
    m,
    init,
    store,
    set: (ms) => {
      at = ms;
    },
    snap: () => {
      const data = JSON.parse(m.exportJSON());
      assert.ok(isMetricsSnapshot(data));
      return data;
    },
  };
}

test('first gate, first finish and intentional replay survive reload, without counting duplicate events', () => {
  const { m, set, init, snap } = harness();
  m.gate(true);
  m.tick(10);
  m.finish(false, false);
  m.start('race');
  m.tick(3.75);
  m.gate(false);
  m.gate(true);
  m.finish(true, false);
  m.finish(false, false);
  m.tick(8);
  m.share();
  set(date(0) + 180000);
  m.start('friend');
  m.finish(true, true);
  m.abandon();
  const data = snap();
  assert.equal(data.firstGate, false);
  assert.equal(data.firstFinish, true);
  assert.equal(data.finished, 2);
  assert.equal(data.quick, 'replay');
  assert.equal(data.replays, 1);
  assert.equal(data.quit, 0);
  assert.equal(data.activeMs, 3750);
  assert.deepEqual(JSON.parse(init().exportJSON()), data);
  assert.equal(m.lines.length, 4);
  const report = summarize([{ data }]);
  assert.equal(report.shareIntent.yes, 1);
  assert.equal(report.friendStarts.yes, 1);
  assert.equal(report.secondStart180s.eligible, 0);
  assert.equal(report.firstGatePassedOfReached.pct, 0);
  set(date(0) + 180001);
  assert.equal(summarize([{ data: snap() }]).secondStartAfterResult180s.pct, 100);
});

test('mid-run restart, quit, crash, unmet goal and clear have distinct stage outcomes', () => {
  const { m, snap, set } = harness();
  m.start('tour', 0);
  m.start('tour', 0);
  m.gate(true);
  m.gate(false);
  m.abandon();
  m.abandon();
  m.start('tour', 0);
  m.finish(false, false);
  m.start('tour', 0);
  m.finish(true, false);
  m.start('tour', 0);
  m.finish(true, true);
  set(date(1));
  m.start('weekly');
  m.abandon();
  const data = snap();
  assert.equal(data.firstFinish, false);
  assert.equal(data.firstGate, null);
  assert.equal(data.replays, 2);
  assert.equal(data.quit, 2);
  assert.deepEqual(data.tour[0], {
    starts: 5,
    cleared: 1,
    unmet: 1,
    crashed: 1,
    restarted: 1,
    quit: 1,
    gates: 2,
    missed: 1,
  });
  const report = summarize([{ data }]);
  assert.equal(report.tour[0].failuresOfSettled.pct, 66.67);
  assert.equal(report.tour[0].missedOfGates.pct, 50);
  assert.equal(report.firstGateReached.pct, 0);
  assert.equal(report.firstGatePassedOfReached.pct, null);
  assert.equal(report.secondStartMidRun180s.yes, 1);
  assert.equal(report.secondStartAfterResult180s.yes, 0);
});

test('home after result, reload during play and returning after 180s do not inflate direct replays', () => {
  const { m, init, set } = harness();
  m.start('weekly');
  m.finish(true, true);
  m.abandon();
  m.start('tour', 7);
  const copy = init();
  copy.start('race');
  copy.finish(false, false);
  set(date(0) + 180001);
  copy.start('race');
  const data = JSON.parse(copy.exportJSON());
  assert.ok(isMetricsSnapshot(data));
  assert.equal(data.replays, 0);
  assert.equal(data.quick, 'other');
  assert.equal(data.restarted, 0);
  assert.equal(data.tour[7].quit, 1);
  assert.equal(data.quit, 1);
});

test('active seconds are checkpointed, persist fractional frame duration and use local calendar days', () => {
  const { m, snap, set, store } = harness(date(0, 23));
  m.start('endless');
  for (let i = 0; i < 600; i++) m.tick(1 / 60);
  for (const invalid of [NaN, -50, Infinity, 0]) m.tick(invalid);
  assert.ok(store.writes < 6);
  set(date(1, 0));
  m.tick(2.125);
  m.finish(true, true);
  const data = snap();
  assert.equal(data.activeMs, 12125);
  assert.deepEqual(data.dailyMs.slice(0, 2), [10000, 2125]);
  assert.equal(data.dayMask, 1);
  assert.equal(summarize([{ data }]).day0ActiveSeconds.mean, 10);
});

test('D1 and D7 require entire calendar windows, regardless of whether a return has been observed', () => {
  const a = harness(date(0, 23)),
    b = harness(date(0, 23));
  a.m.start('race');
  a.m.finish(true, true);
  b.m.start('race');
  b.m.abandon();
  a.set(date(1, 0));
  a.m.start('race');
  a.m.abandon();
  const report = () => summarize([{ data: a.snap() }, { data: b.snap() }]);
  assert.deepEqual(report().d1, { yes: 0, eligible: 0, pending: 2, pct: null });
  a.set(date(2));
  b.set(date(2));
  assert.equal(report().d1.pct, 50);
  b.set(date(7, 23));
  b.m.start('weekly');
  b.m.finish(true, true);
  assert.equal(report().d7.pct, null);
  a.set(date(8, 0));
  b.set(date(8, 0));
  assert.equal(report().d7.pct, 50);
});

test('cumulative snapshots, cross-device cohorts and ties in the first 100 do not double-count', () => {
  const a = harness(),
    b = harness(date(1));
  a.m.start('race');
  a.m.tick(8);
  const old = a.snap();
  a.m.finish(true, true);
  a.set(date(8));
  b.m.start('friend');
  b.m.finish(false, false);
  b.set(date(8));
  const merged = summarize([a.snap(), b.snap(), old, old].map((data) => ({ data, group: 'one' })));
  assert.equal(merged.sample.duplicateSnapshots, 2);
  assert.equal(merged.sample.included, 1);
  assert.equal(merged.totals.starts, 2);
  assert.equal(merged.firstFinish.pct, 100);
  assert.equal(merged.d1.pct, 100);
  assert.equal(merged.d7.pct, 0);
  assert.equal(merged.totals.activeSeconds, 8);
  assert.throws(() =>
    summarize([
      { data: old, group: 'a' },
      { data: old, group: 'b' },
    ]),
  );
  const rows = Array.from({ length: 101 }, (_, i) => {
    const c = harness(date(0) + i * 1000);
    c.m.start('race');
    c.m.finish(i !== 100, true);
    return { data: c.snap() };
  });
  const report = summarize(rows.reverse());
  assert.equal(report.sample.included, 100);
  assert.equal(report.firstFinish.pct, 100);
  assert.equal(report.totals.starts, 100);
});

test('only allow-listed metrics are exported or accepted, including when browser storage fails', () => {
  const m = new RallyMetrics({
    getItem() {
      throw Error('blocked');
    },
    setItem() {
      throw Error('quota');
    },
  });
  m.start('race');
  m.finish(false, false);
  const data = JSON.parse(m.exportJSON());
  assert.ok(isMetricsSnapshot(data));
  for (const invalid of [
    null,
    {},
    { ...data, name: 'secret' },
    { ...data, version: 2 },
    { ...data, starts: 1.5 },
    { ...data, modes: null },
    { ...data, firstAt: -1 },
    { ...data, dayMask: 300 },
    { ...data, tour: { 0: {} } },
    { ...data, tour: { constructor: 0 } },
    { ...data, dailyMs: [1] },
  ]) {
    assert.throws(() => summarize([{ data: invalid }]));
    const clean = new RallyMetrics({ getItem: () => JSON.stringify(invalid), setItem() {} });
    assert.equal(JSON.parse(clean.exportJSON()).starts, 0);
  }
  assert.equal(summarize([{ data: harness().snap() }]).sample.included, 0);
});

test('offline CLI merges explicit participant folders without printing codes or file names', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rally-study-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const sub = path.join(dir, 'p-01');
  fs.mkdirSync(sub);
  const a = harness(),
    b = harness(date(0) + 10000);
  a.m.start('tour', 1);
  a.m.finish(true, true);
  a.set(date(0) + 20000);
  a.m.start('tour', 2);
  a.m.abandon();
  b.m.start('race');
  b.m.abandon();
  a.set(date(1));
  b.set(date(1));
  fs.writeFileSync(path.join(sub, 'a.json'), a.m.exportJSON());
  fs.writeFileSync(path.join(sub, 'b.json'), b.m.exportJSON());
  const cli = () =>
    spawnSync(process.execPath, ['scripts/rally-metrics.mjs', '--by-player', dir], { encoding: 'utf8' });
  const { status, stdout, stderr } = cli();
  assert.equal(status, 0, stderr);
  assert.ok(!stdout.includes(a.snap().id));
  assert.ok(!stdout.includes('p-01'));
  const report = JSON.parse(stdout);
  assert.equal(report.sample.devices, 2);
  assert.equal(report.sample.participants, 1);
  assert.equal(report.secondStart180s.pct, 100);
  assert.equal(report.secondStartAfterResult180s.pct, 0);
  fs.writeFileSync(path.join(sub, 'bad.json'), '{');
  assert.notEqual(cli().status, 0);
});
