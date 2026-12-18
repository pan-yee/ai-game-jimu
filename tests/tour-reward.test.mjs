import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/systems/PlatformBridge.ts'],
  bundle: true,
  format: 'iife',
  globalName: 'api',
  write: false,
});

// PlatformBridge detects its SDK when the singleton is constructed. Use a fresh
// browser-like global for each test and advance the watchdog without real delays.
async function host(ad, init = () => Promise.resolve()) {
  const timers = new Map();
  const gameplay = [];
  const sandbox = {
    setTimeout(callback, delay) {
      timers.set(callback, delay);
      return callback;
    },
    clearTimeout(callback) {
      timers.delete(callback);
    },
  };
  if (ad) {
    sandbox.CrazyGames = {
      SDK: {
        init,
        ad,
        game: {
          gameplayStart: () => gameplay.push('start'),
          gameplayStop: () => gameplay.push('stop'),
        },
      },
    };
  }
  vm.runInNewContext(outputFiles[0].text, sandbox);
  await new Promise((resolve) => setImmediate(resolve));
  return { bridge: sandbox.api.platformBridge, timers, gameplay };
}

test('tour credit requires a ready rewarded SDK, even when ordinary web bonuses are available', async () => {
  const withoutSDK = await host();
  const unsupported = await host({});
  const failed = await host({ requestAd: assert.fail }, () => Promise.reject(new Error('init failed')));
  for (const { bridge, gameplay, timers } of [withoutSDK, unsupported, failed]) {
    assert.equal(bridge.tourAdAvailable, false);
    assert.equal(await bridge.watchTourReward(), false);
    assert.equal(timers.size, 0);
    assert.deepEqual(gameplay, []);
  }
});

test('only completed videos earn credit, and results never resume gameplay', async () => {
  const requests = [];
  const { bridge, gameplay, timers } = await host({
    requestAd(type, callbacks) {
      requests.push(type);
      callbacks.adStarted?.();
      callbacks.adFinished();
      callbacks.adFinished();
      callbacks.adError(new Error('late failure'));
    },
  });
  assert.equal(bridge.tourAdAvailable, true);
  assert.equal(await bridge.watchTourReward(), true);
  assert.equal(bridge.tourAdAvailable, true);
  assert.deepEqual(requests, ['rewarded']);
  assert.deepEqual(gameplay, []);
  assert.equal(timers.size, 0);
});

test('thrown SDK errors, ad errors and cancellations release the slot without awarding credit', async () => {
  let count = 0;
  const { bridge, timers, gameplay } = await host({
    requestAd(_type, callbacks) {
      count++;
      if (count === 1) throw new Error('SDK unavailable');
      if (count === 2) callbacks.adError(new Error('no fill'));
      if (count === 3) callbacks.adError({ code: 'adCancelled' });
      callbacks.adFinished();
    },
  });
  for (const expected of [false, false, false, true]) {
    assert.equal(await bridge.watchTourReward(), expected);
    assert.equal(bridge.tourAdAvailable, true);
    assert.equal(timers.size, 0);
  }
  assert.equal(count, 4);
  assert.deepEqual(gameplay, []);
});

test('concurrent requests are rejected and stale callbacks cannot unlock a later request', async () => {
  const callbacks = [];
  const { bridge, timers } = await host({
    requestAd(_type, callback) {
      callbacks.push(callback);
    },
  });
  const first = bridge.watchTourReward();
  assert.equal(bridge.tourAdAvailable, false);
  assert.equal(await bridge.watchTourReward(), false);
  assert.equal(callbacks.length, 1);
  assert.equal(timers.size, 1);
  callbacks[0].adFinished();
  assert.equal(await first, true);
  const second = bridge.watchTourReward();
  callbacks[0].adFinished();
  callbacks[0].adError(new Error('late error'));
  assert.equal(bridge.tourAdAvailable, false);
  assert.equal(await bridge.watchTourReward(), false);
  assert.equal(callbacks.length, 2);
  assert.equal(timers.size, 1);
  callbacks[1].adError(new Error('cancel'));
  assert.equal(await second, false);
  assert.equal(bridge.tourAdAvailable, true);
  assert.equal(timers.size, 0);
});

test('abandoned videos time out without credit and ignore late completion', async () => {
  const callbacks = [];
  const { bridge, timers, gameplay } = await host({
    requestAd(_type, callback) {
      callbacks.push(callback);
    },
  });
  const abandoned = bridge.watchTourReward();
  const [[expire, delay]] = timers;
  assert.ok(delay > 0 && delay <= 90000);
  expire();
  assert.equal(await abandoned, false);
  assert.equal(timers.size, 0);
  const retry = bridge.watchTourReward();
  callbacks[0].adFinished();
  assert.equal(bridge.tourAdAvailable, false);
  callbacks[1].adFinished();
  assert.equal(await retry, true);
  assert.equal(bridge.tourAdAvailable, true);
  assert.equal(timers.size, 0);
  assert.deepEqual(gameplay, []);
});
