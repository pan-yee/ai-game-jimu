import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import esbuild from 'esbuild';

const source = await esbuild.build({
  entryPoints: [path.resolve(import.meta.dirname, '../src/rally/RallyRecords.ts')],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
});
const { RallyRecords, challengeHash, parseChallenge } = await import(
  'data:text/javascript;base64,' + Buffer.from(source.outputFiles[0].contents).toString('base64')
);

const sample = { route: 'SWS', score: 1520, seconds: 45.5, hits: 1, bricks: 21 };

function browser(t) {
  const saved = new Map([['block_squad_jimu_save_v1', 'untouched']]);
  const storage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  const win = new EventTarget();
  const events = [];
  win.addEventListener('rally-metric', (e) => events.push(e.detail));
  for (const [name, value] of Object.entries({ localStorage: storage, window: win })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, name, old);
      else delete globalThis[name];
    });
  }
  return { saved, storage, events };
}

test('challenge URLs round-trip both boundary scores without recording a run or personal data', (t) => {
  const { saved, events } = browser(t);
  for (const result of [
    sample,
    { route: 'WWW', seconds: 10, bricks: 0, hits: 0, score: 0 },
    { route: 'SSS', seconds: 180, bricks: 300, hits: 50, score: 10000 },
    { ...sample, seconds: 46.12345678901234 },
  ]) {
    const hash = challengeHash({ ...result, playerName: 'private' });
    assert.ok(hash.startsWith('#rally=1-'));
    assert.ok(!hash.includes('private'));
    assert.deepEqual(parseChallenge(hash), result);
    assert.deepEqual(parseChallenge(hash.slice(1)), result);
  }
  assert.equal(new RallyRecords('manual').best, null);
  assert.equal(saved.size, 1);
  assert.equal(events.length, 0);
});

test('challenge parser rejects invalid lengths, injected text, malformed numbers and out-of-range fields', () => {
  for (const hash of [
    null,
    '',
    'rally=',
    '#rally=2-SWS-45.5-21-1-1520',
    '#rally=1-WXW-45.5-21-1-1520',
    '#rally=1-SWSW-45.5-21-1-1520',
    '#rally=1-SWS-09-21-1-1520',
    '#rally=1-SWS-181-21-1-1520',
    '#rally=1-SWS-1e2-21-1-1520',
    '#rally=1-SWS-45-301-1-1520',
    '#rally=1-SWS-45-21-51-1520',
    '#rally=1-SWS-45-21-1-10001',
    '#rally=1-SWS-45-21-1--1',
    '#rally=1-SWS-45-21-1-1.5',
    challengeHash(sample) + '<img>',
    challengeHash(sample) + '&name=x',
    challengeHash(sample) + '0'.repeat(1024),
  ])
    assert.equal(parseChallenge(hash), null, hash);
  for (const field of [{ score: NaN }, { seconds: Infinity }, { route: '<x>' }, { bricks: 1.5 }]) {
    assert.equal(challengeHash({ ...sample, ...field }), '');
  }
});

test('records keep the fastest tied best, unique finished routes and separate isolated variants', (t) => {
  const { saved, events } = browser(t);
  const manual = new RallyRecords('manual');
  manual.start();
  assert.deepEqual(manual.finish(sample), { newBest: true, changedRoute: false });
  assert.deepEqual(manual.finish(sample), { newBest: false, changedRoute: false });
  manual.start();
  const fast = { ...sample, seconds: 41 };
  assert.deepEqual(manual.finish(fast), { newBest: true, changedRoute: false });
  manual.start();
  const lower = { ...sample, score: 650, route: 'WWW' };
  assert.deepEqual(manual.finish(lower), { newBest: false, changedRoute: true });
  manual.best.score = 1;
  manual.playedRoutes.pop();
  assert.deepEqual(manual.best, fast);
  assert.deepEqual(manual.playedRoutes, ['SWS', 'WWW']);
  const auto = new RallyRecords('auto');
  assert.equal(auto.best, null);
  auto.start();
  auto.choose('wide', 0);
  assert.equal(events.at(-1).variant, 'auto');
  const next = new RallyRecords('manual');
  assert.deepEqual(next.best, fast);
  assert.deepEqual(next.last, lower);
  assert.equal(next.stats.finishes, 3);
  assert.equal(next.stats.secondChangedRoute, false);
  assert.equal(saved.get('block_squad_jimu_save_v1'), 'untouched');
});

test('restart within 180 seconds uses the first two starts even after reloading and ignores duplicate gates', (t) => {
  const { events } = browser(t);
  let now = 123456;
  t.mock.method(Date, 'now', () => now);
  const first = new RallyRecords('manual');
  first.start();
  first.choose('spring', 0);
  first.choose('wide', 0);
  first.choose('spring', 3);
  assert.equal(first.stats.firstAssembly, true);
  const retry = new RallyRecords('manual');
  now += 180000;
  retry.start();
  assert.equal(retry.stats.secondChangedRoute, null);
  retry.choose('wide', 0);
  assert.equal(retry.stats.secondWithin180s, true);
  assert.equal(retry.stats.secondChangedRoute, true);
  retry.finish({ ...sample, route: 'WWW' });
  assert.deepEqual(
    events.map((e) => e.event),
    ['start', 'choose', 'start', 'choose', 'finish'],
  );
  assert.deepEqual(events.at(-1).stats, retry.stats);
  now += 500000;
  retry.start();
  retry.finish(sample);
  assert.deepEqual(retry.stats, {
    starts: 3,
    finishes: 2,
    firstAssembly: true,
    secondWithin180s: true,
    secondChangedRoute: true,
  });
});

test('late restart and abandoned first gate never inflate assembly or route metrics', (t) => {
  browser(t);
  let now = 0;
  t.mock.method(Date, 'now', () => now);
  const records = new RallyRecords('manual');
  records.start();
  now += 180001;
  records.start();
  records.choose('spring', 0);
  records.finish(sample);
  assert.equal(records.stats.secondWithin180s, false);
  assert.equal(records.stats.firstAssembly, false);
  assert.equal(records.stats.secondChangedRoute, null);
});

test('corrupt storage, denied reads and failed writes do not break play or erase in-memory records', (t) => {
  const { storage } = browser(t);
  storage.getItem = () => 'not JSON';
  assert.equal(new RallyRecords('auto').best, null);
  storage.getItem = () => '{"starts":0,"best":{"route":"malformed"}}';
  assert.deepEqual(new RallyRecords('manual').playedRoutes, []);
  storage.getItem = storage.setItem = () => {
    throw new Error('blocked');
  };
  const records = new RallyRecords('manual');
  records.start();
  records.finish({ ...sample, seconds: 1 });
  assert.equal(records.best, null);
  records.finish(sample);
  assert.deepEqual(records.best, sample);
});

test('challenge input accepts a copied code or a URL and rejects malformed input', async () => {
  const { outputFiles } = await esbuild.build({
    entryPoints: [path.resolve(import.meta.dirname, '../src/rally/RallyBook.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
  });
  const book = await import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
  );
  const code = '#rally=1-SWW-38.04-54-0-3145';
  assert.equal(book.readChallengeInput('  ' + code + '  ').score, 3145);
  assert.equal(book.readChallengeInput('https://example.org/game/' + code).route, 'SWW');
  assert.equal(book.readChallengeInput(code + '<script>'), null);
  assert.equal(book.nextRoute(['SSS'], 'SSS')[0], 'W');
  assert.equal(
    book.nextRoute(['SSS', 'SWW', 'SSW', 'SWS', 'WWW', 'WSW', 'WSS', 'WWS'], 'SSS'),
    undefined,
  );
});
