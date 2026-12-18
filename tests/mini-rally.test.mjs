import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import os from 'node:os';
import { writeMiniPackage } from '../scripts/build-platform.mjs';

// Load the actual CommonJS package, deliberately providing no window/document/localStorage.
function launch(dir, platform, saved, extra = {}) {
  const listeners = {},
    frames = [],
    keys = [],
    labels = new Map();
  const blank = () => {};
  let clock = 0,
    painted = 0,
    shares = 0;
  const pen = {
    fillRect() {
      painted++;
    },
    fillText(title, x, y) {
      labels.set(title, { clientX: x, clientY: y });
      if (['左转', '中路', '右转'].includes(title))
        keys.push({ title, clientX: x, clientY: y, color: this.fillStyle });
    },
    scale: blank,
    rotate: blank,
    save: blank,
    restore: blank,
    translate: blank,
    beginPath: blank,
    moveTo: blank,
    lineTo: blank,
    quadraticCurveTo: blank,
    fill: blank,
  };
  const sdk = {
    createCanvas: () => ({ getContext: (kind) => (kind === '2d' ? pen : null) }),
    getSystemInfoSync: () => ({ windowWidth: 812, windowHeight: 375, pixelRatio: 2 }),
    showShareMenu() {
      shares++;
    },
    getStorageSync: (key) => saved.get(key),
    setStorageSync: (key, value) => saved.set(key, value),
    ...extra,
  };
  for (const name of [
    'TouchStart',
    'TouchMove',
    'TouchEnd',
    'TouchCancel',
    'Hide',
    'Show',
    'WindowResize',
  ]) {
    sdk['on' + name] = (handler) => {
      listeners[name] = handler;
    };
  }
  const context = vm.createContext({
    [platform]: sdk,
    console,
    requestAnimationFrame: (fn) => frames.push(fn),
  });
  if (platform === 'wx') {
    for (const key of [
      'window',
      'document',
      'location',
      'navigator',
      'localStorage',
      'performance',
      'URLSearchParams',
    ]) {
      Object.defineProperty(context, key, { get: () => undefined });
    }
  }
  function load(file) {
    const src = fs.readFileSync(path.join(dir, file), 'utf8');
    const module = { exports: {} };
    const fn = vm.runInContext('(function(module, exports, require){' + src + '\n})', context, {
      filename: file,
    });
    fn(module, module.exports, (name) => load(name.endsWith('.js') ? name : name + '.js'));
    return module.exports;
  }
  load('game.js');
  assert.equal(shares, 1);
  assert.ok(painted > 50, 'must draw the track and vehicle');
  function tick() {
    assert.equal(frames.length, 1, 'one and only one animation loop');
    labels.clear();
    keys.length = 0;
    clock += 100;
    frames.shift()(clock);
  }
  const label = (pattern) => [...labels.keys()].find((key) => pattern.test(key));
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
  function lane(x) {
    const touch = { identifier: 1, clientX: x, clientY: 170 };
    listeners.TouchStart({ touches: [touch], changedTouches: [touch] });
    listeners.TouchEnd({ touches: [], changedTouches: [touch] });
    tick();
  }
  return { tick, tap, until, lane, listeners, label, frames, labels, keys, painted: () => painted };
}

test('WeChat keeps an animated lobby without WebGL, fits the capsule, previews parts and imports rally goals', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-native-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  writeMiniPackage('wechat', dir);
  for (const file of [
    'audio/bgm_lobby.mp3',
    'audio/bgm_battle.mp3',
    'audio/bgm_boss.mp3',
    'atlas/cars.webp',
    'atlas/fleet.webp',
    'atlas/track.webp',
    'atlas/vertical.webp',
  ]) {
    assert.ok(fs.statSync(path.join(dir, file)).size > 1000, file);
  }
  const saved = new Map();
  const tracks = [];
  const { tick, tap, until, listeners, label, labels, painted, keys } = launch(dir, 'wx', saved, {
    getMenuButtonBoundingClientRect: () => ({ left: 695, bottom: 44 }),
    createInnerAudioContext: () => ({
      play() {
        tracks.push(this.src);
      },
      pause() {},
    }),
    getClipboardData: ({ success }) => success({ data: '#rally=1-SWS-45.5-12-0-910' }),
  });
  const before = painted();
  tick();
  tick();
  assert.ok(painted() > before);
  assert.ok(labels.get('路线 0 / 8').clientX < 695 - 50);
  tap(/^弹簧$/);
  listeners.TouchStart({ touches: [{ identifier: 3, pageX: 451, pageY: 185 }] });
  listeners.TouchMove({ touches: [{ identifier: 3, pageX: 502, pageY: 185 }] });
  listeners.TouchEnd({});
  tick();
  assert.equal(saved.has('block_squad_rally_v1_manual'), false);
  tap(/^宽胎$/);
  tap(/路线 0/);
  assert.ok(label(/路线册/));
  tap(/粘贴挑战码/);
  assert.ok(label(/好友挑战 · 910/));
  assert.equal(saved.has('block_squad_rally_v1_manual'), false, 'targets never replace local records');
  tap(/接受挑战/);
  assert.ok(tracks.includes('audio/bgm_lobby.mp3') && tracks.includes('audio/bgm_battle.mp3'));
  assert.deepEqual(keys.map((k) => k.title), ['左转', '右转'], 'legacy challenges use continuous steering');
  const held = { identifier: 3, ...labels.get('右转') };
  listeners.TouchStart({ changedTouches: [held] });
  until(/选择零件/);
  listeners.TouchEnd({ changedTouches: [held] });
  for (let i = 0; i < 45; i++) tick();
  assert.ok(label(/选择零件/), 'a held legacy arrow must stop before the fork');
  tap(/^弹簧$/);
  until(/弹簧就位/);
  until(/飞越断桥/);
});

for (const [target, platform] of [
  ['wechat', 'wx'],
  ['douyin', 'tt'],
  ['xiaohongshu', 'xhs'],
]) {
  test(platform + ': two-thumb steering, sliding and a separate stunt survive partial touch releases', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-thumbs-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    writeMiniPackage(target, dir);
    const { tick, tap, until, listeners, labels, label, keys } = launch(dir, platform, new Map());
    tap(/开始飞驰/);
    const centres = keys.filter((k) => k.title === '中路');
    assert.equal(centres.length, 2, 'each thumb can reach the middle lane');
    assert.ok(centres[0].clientX < 270 && centres[1].clientX > 542);
    const idle = centres[0].color;
    const pressed = (title) => keys.some((k) => k.title === title && k.color !== idle);
    // Include the enlarged outer hit zones, beyond the visible arrow faces.
    const left = { identifier: 0, pageX: 16, pageY: 270 };
    const right = { identifier: 7, x: 796, y: 270 };
    listeners.TouchStart({ changedTouches: [left] });
    tick();
    assert.ok(pressed('左转'));
    listeners.TouchStart({ touches: [right, left] });
    listeners.TouchEnd({ changedTouches: [left] });
    tick();
    assert.ok(pressed('右转'));
    listeners.TouchStart({ changedTouches: [left] });
    listeners.TouchCancel({ changedTouches: [right] });
    tick();
    assert.ok(pressed('左转'));
    listeners.TouchMove({ changedTouches: [{ ...centres[0], identifier: 0 }] });
    tick();
    assert.ok(pressed('中路'));
    listeners.TouchMove({ touches: [{ ...right, identifier: 0 }] });
    tick();
    assert.ok(pressed('右转'));
    // Holding through the fork, then releasing inside it, must not pick a part.
    until(/金区选择零件/);
    listeners.TouchEnd({ touches: [] });
    until(/现在选择零件/);
    tap(/^弹簧$/);
    assert.ok(label(/完美拼装/));
    until(/点按后空翻/);
    const mid = { identifier: 4, ...labels.get('中路') };
    const trick = { identifier: 6, ...labels.get(label(/点按后空翻/)) };
    listeners.TouchStart({ changedTouches: [mid, trick] });
    tick();
    assert.ok(pressed('中路') && label(/准备后空翻/));
    listeners.TouchEnd({ touches: [mid] });
    tick();
    assert.ok(pressed('中路'), 'ending only the stunt leaves steering pressed');
    listeners.TouchCancel();
    tick();
    assert.equal(pressed('中路'), false);
    until(/特技成功 .*100/);
    until(/走中门/);
    tap(/^中路$/);
    assert.ok(label(/已预选中路/));
    until(/走右侧/);
    const oldTap = { identifier: 2, clientX: 38, clientY: 170 };
    listeners.TouchStart({ changedTouches: [oldTap] });
    listeners.TouchStart({ changedTouches: [right] });
    listeners.TouchEnd({ changedTouches: [oldTap] });
    tick();
    assert.ok(pressed('右转'));
    listeners.TouchEnd({ changedTouches: [right] });
    until(/绿门 2\/6/);
  });

  test(platform + ': native launch, pause, choose all gates, finish and reload', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-' + platform + '-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    writeMiniPackage(target, dir);
    const saved = new Map();
    const { tick, tap, until, lane, listeners, frames, label } = launch(dir, platform, saved);
    tap(/开始飞驰/);
    until(/选择零件.*1 \/ 3/);
    assert.ok(label(/断桥 · 快速飞跃/) && label(/沙地 · 更多金砖/));
    listeners.Hide();
    tick();
    assert.equal(frames.length, 0);
    listeners.Show();
    tick();
    tap(/继续比赛/);
    tap(/^弹簧$/);
    until(/走中门/);
    lane(405);
    until(/走右侧/);
    lane(715);
    until(/选择零件.*2 \/ 3/);
    tap(/^浮筒$/);
    until(/走中门/);
    lane(405);
    until(/走左侧/);
    lane(100);
    until(/选择零件.*3 \/ 3/);
    tap(/^涡轮$/);
    until(/走中门/);
    lane(405);
    until(/走右侧/);
    lane(715);
    until(/再来一局/);
    assert.ok(label(/最高连收/) && label(/刷新个人最佳/) && label(/探索路线 1\/8/));
    const stored = () => JSON.parse(saved.get('block_squad_rally_v2_0_manual'));
    assert.equal(stored().last.route, 'SWS');
    assert.equal(stored().finishes, 1);
    assert.equal(stored().last.hits, 0);
    assert.equal(stored().last.build.course, 0);
    assert.ok(label(/城堡.*绿门 6/));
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

test('portrait stunt and return-to-centre do not overlap, and a held exit is queued after the cue', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-portrait-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  writeMiniPackage('wechat', dir);
  const { tick, tap, until, listeners, label, labels, keys } = launch(dir, 'wx', new Map(), {
    getSystemInfoSync: () => ({
      windowWidth: 375,
      windowHeight: 812,
      pixelRatio: 2,
      safeArea: { left: 0, top: 44, right: 375, bottom: 778 },
    }),
  });
  tap(/开始飞驰/);
  assert.equal(keys.filter((k) => k.title === '中路').length, 1);
  until(/金区选择零件/);
  const cancelled = { identifier: 0, clientX: 70, clientY: 250 };
  listeners.TouchStart({ changedTouches: [cancelled] });
  listeners.TouchCancel({ changedTouches: [cancelled] });
  until(/现在选择零件/);
  tap(/^宽胎$/);
  until(/点按甩尾/);
  const mid = { identifier: 0, ...labels.get('中路') };
  const trick = labels.get(label(/点按甩尾/));
  assert.ok(mid.clientY - trick.clientY > 70 && mid.clientY < 778);
  listeners.TouchStart({ changedTouches: [mid] });
  tick();
  assert.ok(label(/点按甩尾/), 'the steering contact must not fire a stunt');
  const stunt = { identifier: 5, ...trick };
  listeners.TouchStart({ changedTouches: [stunt] });
  listeners.TouchCancel({ changedTouches: [stunt] });
  until(/特技成功 .*100/);
  until(/走中门/);
  assert.ok(label(/^已预选$/));
  listeners.TouchEnd({ changedTouches: [mid] });
  until(/走右侧/);
  tap(/^右转$/);
  until(/绿门 2\/6/);
});

test('mini garage, course selection, local stats and warm challenge resume keep separate state', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-mini-workshop-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  writeMiniPackage('wechat', dir);
  const saved = new Map();
  const { tap, label, listeners, tick } = launch(dir, 'wx', saved);
  tap(/^造车台$/);
  tap(/^皇冠$/);
  tap(/^保存并装车$/);
  tap(/选图/);
  // The daily challenge heading can start with the same course name.
  tap(/^熔岩峡谷\s+高速连续变道$/);
  const personal = () => JSON.parse(saved.get('block_squad_workshop_v2')).build;
  assert.equal(personal().course, 2);
  assert.equal(personal().design, '0011101232101110');
  tap(/路线 0/);
  tap(/本机记录/);
  assert.ok(label(/开局 0/));
  tap(/返回图鉴/);
  tap(/返回首页/);
  listeners.Show({ query: { rally: '2-0-1111111111111111-WSS-39.1-52-0-3201' } });
  tick();
  assert.ok(label(/好友挑战 · 3201/));
  tap(/退出挑战/);
  assert.equal(personal().course, 2);
  assert.ok(label(/熔岩峡谷/));
});
