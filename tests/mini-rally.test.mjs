import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import os from 'node:os';
import { writeMiniPackage } from '../scripts/build-platform.mjs';

// Load the actual CommonJS package, deliberately providing no window/document/localStorage.
function launch(dir, platform, saved) {
  const listeners = {}, frames = [], labels = new Map();
  const blank = () => {};
  let clock = 0, painted = 0, shares = 0;
  const pen = {
    fillRect() { painted++; },
    fillText(title, x, y) { labels.set(title, { clientX: x, clientY: y }); },
    scale: blank, rotate: blank, save: blank, restore: blank, translate: blank,
    beginPath: blank, moveTo: blank, lineTo: blank, quadraticCurveTo: blank, fill: blank,
  };
  const sdk = {
    createCanvas: () => ({ getContext: kind => kind === '2d' ? pen : null }),
    getSystemInfoSync: () => ({ windowWidth: 812, windowHeight: 375, pixelRatio: 2 }),
    showShareMenu() { shares++; },
    getStorageSync: key => saved.get(key),
    setStorageSync: (key, value) => saved.set(key, value),
  };
  for (const name of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'Hide', 'Show', 'WindowResize']) {
    sdk['on' + name] = handler => { listeners[name] = handler; };
  }
  const context = vm.createContext({
    [platform]: sdk, console, requestAnimationFrame: fn => frames.push(fn),
  });
  function load(file) {
    const src = fs.readFileSync(path.join(dir, file), 'utf8');
    const module = { exports: {} };
    const fn = vm.runInContext('(function(module, exports, require){' + src + '\n})', context, { filename: file });
    fn(module, module.exports, name => load(name.endsWith('.js') ? name : name + '.js'));
    return module.exports;
  }
  load('game.js');
  assert.equal(shares, 1);
  assert.ok(painted > 50, 'must draw the track and vehicle');
  function tick() {
    assert.equal(frames.length, 1, 'one and only one animation loop');
    labels.clear();
    clock += 100;
    frames.shift()(clock);
  }
  const label = pattern => [...labels.keys()].find(key => pattern.test(key));
  function tap(pattern) {
    const key = label(pattern);
    assert.ok(key, 'Expected ' + pattern + ', saw ' + [...labels.keys()]);
    const p = labels.get(key);
    listeners.TouchStart({ touches: [p], changedTouches: [p] });
    listeners.TouchEnd({});
    tick();
  }
  function until(pattern) {
    for (let i = 0; i < 250 && !label(pattern); i++) tick();
    assert.ok(label(pattern), 'Expected ' + pattern + ', saw ' + [...labels.keys()]);
  }
  return { tick, tap, until, listeners, label, frames };
}

for (const [target, platform] of [['wechat', 'wx'], ['douyin', 'tt'], ['xiaohongshu', 'xhs']]) {
  test(platform + ': native launch, pause, choose all gates, finish and reload', t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-' + platform + '-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    writeMiniPackage(target, dir);
    const saved = new Map();
    const { tick, tap, until, listeners, frames, label } = launch(dir, platform, saved);
    tap(/开始飞驰/);
    until(/选择零件.*1 \/ 3/);
    listeners.Hide();
    tick();
    assert.equal(frames.length, 0);
    listeners.Show();
    tick();
    tap(/继续比赛/);
    tap(/弹簧 · 飞越/);
    until(/选择零件.*2 \/ 3/);
    tap(/宽胎 · 沙地/);
    until(/选择零件.*3 \/ 3/);
    tap(/弹簧 · 飞越/);
    until(/再来一局/);
    const stored = () => JSON.parse(saved.get('block_squad_rally_v1_manual'));
    assert.equal(stored().last.route, 'SWS');
    assert.equal(stored().finishes, 1);
    assert.ok(stored().best.score > 0);
    tap(/再来一局/);
    assert.equal(stored().starts, 2);
    // A suspended host may drop the pending animation request or deliver it late.
    for (const late of [false, true]) {
      listeners.Hide();
      const pending = frames.shift();
      listeners.Show();
      if (late) pending(1234567);
      tick();
      tap(/继续比赛/);
      assert.equal(stored().starts, 2);
    }
    listeners.WindowResize({ windowWidth: 375, windowHeight: 812 });
    tick();
    tap(/暂停/);
    tap(/返回首页/);
    assert.ok(label(/路线 1 \/ 8/));
    assert.ok(launch(dir, platform, saved).label(/路线 1 \/ 8/));
  });
}
