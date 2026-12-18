import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import os from 'node:os';
import { writeMiniPackage } from '../scripts/build-platform.mjs';

// Load the actual CommonJS package, deliberately providing no window/document/localStorage.
function launch(dir, platform, saved, extra = {}, clockType = Date) {
  const listeners = {},
    frames = [],
    keys = [],
    images = [],
    labels = new Map();
  const blank = () => {};
  let clock = 0,
    painted = 0,
    shares = 0;
  const pen = {
    drawImage(image) {
      images.push(image.src);
    },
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
    Date: clockType,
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
  if (extra.createImage) {
    assert.ok(images.includes('atlas/cars.webp') && images.includes('atlas/track.webp'));
  } else assert.ok(painted > 50, 'must draw the track and vehicle');
  function tick() {
    assert.equal(frames.length, 1, 'one and only one animation loop');
    labels.clear();
    images.length = 0;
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
  return { tick, tap, until, lane, listeners, label, frames, labels, keys, images, painted: () => painted };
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
    const beforeReplay = saved.get('block_squad_rally_v2_0_manual');
    tap(/^终点回放$/);
    assert.ok(label(/终点冲刺 · 回放/) && !label(/^暂停$/));
    tap(/^跳过$/);
    assert.equal(saved.get('block_squad_rally_v2_0_manual'), beforeReplay);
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

  test(
    platform + ': native tour selection, tuning, suspension and results stay separate from free racing',
    (t) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-tour-'));
      t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
      writeMiniPackage(target, dir);
      const saved = new Map();
      const { tap, tick, until, label, listeners } = launch(dir, platform, saved);
      const season = () => JSON.parse(saved.get('block_squad_tour_v3'));
      tap(/选图/);
      tap(/^熔岩峡谷\s+高速连续变道$/);
      const garage = saved.get('block_squad_workshop_v2');
      tap(/^巡回赛$/);
      assert.ok(label(/海螺启程/) && label(/抵达终点/));
      tap(/^上一章$/);
      assert.ok(label(/星云之巅/));
      tap(/^第64关$/);
      assert.ok(label(/星巅总决赛/) && !label(/^挑战第/));
      tap(/去第 1 关解锁/);
      for (const [i, chassis] of ['标准', '竞速', '特技', '寻宝'].entries()) {
        tap(new RegExp('^' + chassis + '底盘$'));
        assert.equal(season().chassis, [0, 1, 3, 2][i]);
      }
      tap(/挑战第 1 关/);
      until(/^探宝弹簧$/);
      listeners.Hide();
      tick();
      listeners.Show();
      tick();
      assert.ok(label(/海螺启程/) && label(/加星目标/));
      tap(/重新出发/);
      until(/^探宝弹簧$/);
      finishTourStage({ tap, tick, until, label });
      assert.ok(label(/挑战成功/) && label(/经验/) && !label(/挑战好友/));
      assert.equal(season().stars[0], 3);
      assert.equal(season().catalogue.length, 1);
      const xp = season().xp;
      tick();
      assert.equal(season().xp, xp);
      tap(/^下一关$/);
      assert.ok(label(/1-2 · 收集/));
      tap(/^暂停$/);
      tap(/返回选关/);
      assert.ok(label(/贝壳栈桥/));
      tap(/回首页/);
      assert.ok(label(/熔岩峡谷/) && label(/第 2 \/ 64 关/));
      assert.equal(saved.get('block_squad_workshop_v2'), garage);
      assert.ok(![...saved.keys()].some((k) => k.includes('rally_v2') || k.includes('playtest')));
      const again = launch(dir, platform, saved);
      again.tap(/^巡回赛$/);
      assert.ok(again.label(/贝壳栈桥/) && again.label(/岔路多金砖/));
      again.tap(/回首页/);
      again.tap(/开始飞驰/);
      again.until(/^弹簧$/);
      assert.ok(!again.label(/推荐/) && saved.has('block_squad_rally_v2_2_manual'));
    },
  );
}

// Drive by visible native controls at 10 fps. No direct access to the simulated run.
function finishTourStage({ tap, tick, until, label }, done = /^重试$/, missFirst = false) {
  for (let gate = 0; gate < 3; gate++) {
    until(/现在选择零件/);
    tap(/^★ 推荐$/);
    until(/^点按.*\+220$/);
    tap(/^点按.*\+220$/);
    const lane = /走中门|走左侧|走右侧/;
    for (let row = 0; row < 2; row++) {
      until(lane);
      const hint = label(lane);
      if (missFirst && !gate && !row) tap(hint.includes('走中门') ? /^左转$/ : /^中路$/);
      else tap(hint.includes('走中门') ? /^中路$/ : hint.includes('走左侧') ? /^左转$/ : /^右转$/);
      for (let i = 0; i < 50 && label(lane) === hint; i++) tick();
    }
  }
  until(done);
}

for (const [target, platform] of [
  ['wechat', 'wx'],
  ['douyin', 'tt'],
  ['xiaohongshu', 'xhs'],
]) {
  test(
    platform + ': local weekly challenge, ghost import, replay and relay keep tour and free records intact',
    (t) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-native-events-'));
      t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
      writeMiniPackage(target, dir);
      let cup = '';
      const saved = new Map(),
        key = 'block_squad_tour_v3';
      const data = () => JSON.parse(saved.get(key));
      const game = launch(dir, platform, saved, {
        setClipboardData: ({ data }) => {
          cup = data;
        },
        getSystemInfoSync: () => ({
          windowWidth: 375,
          windowHeight: 812,
          pixelRatio: 2,
          safeArea: { left: 0, top: 44, right: 375, bottom: 778 },
        }),
        getMenuButtonBoundingClientRect: () => ({ left: 260, bottom: 76 }),
      });
      const { tap, label, until } = game;
      tap(/^巡回赛$/);
      tap(/^寻宝底盘$/);
      tap(/^周赛$/);
      assert.ok(label(/本周赛道.*标准底盘/));
      tap(/^开始周赛$/);
      assert.ok(label(/周赛 · 标准底盘/));
      finishTourStage(game, /^再战一局$/);
      assert.ok(label(/本周最佳/));
      assert.equal(data().chassis, 2);
      assert.deepEqual(data().stars, Array(64).fill(0));
      assert.ok(![...saved.keys()].some((k) => k.includes('trial') || k.includes('rally_v2')));
      const first = saved.get(key);
      tap(/^终点回放$/);
      game.listeners.Hide();
      game.tick();
      game.listeners.Show({ query: { cup: 'not-a-real-cup' } });
      game.tick();
      assert.ok(label(/终点冲刺 · 回放/));
      until(/^再战一局$/);
      assert.equal(first, saved.get(key), 'replay must never settle a second time');
      tap(/^复制周赛码$/);
      assert.ok(cup.startsWith('#cup=') && cup === data().cup);
      const warm = launch(dir, platform, new Map());
      warm.listeners.Show({ query: { cup: cup.slice(5) } });
      warm.tick();
      assert.ok(warm.label(/挑战幽灵车/));
      const recipient = new Map();
      const friend = launch(dir, platform, recipient, {
        getLaunchOptionsSync: () => ({ query: { cup: cup.slice(5) } }),
      });
      assert.ok(friend.label(/已选择好友幽灵车/));
      friend.tap(/^挑战幽灵车$/);
      assert.ok(friend.label(/周赛幽灵车/));
      friend.listeners.Show({ query: { cup: 'bad' } });
      friend.tick();
      assert.ok(friend.label(/周赛幽灵车/) && !friend.label(/过期/));
      friend.tap(/^暂停$/);
      friend.tap(/^周赛榜$/);
      assert.equal(JSON.parse(recipient.get(key)).friends.length, 1);
      friend.tap(/^挑战幽灵车$/);
      finishTourStage(friend, /^再战一局$/, true);
      assert.ok(friend.label(/对比幽灵车 · 落后/));
      assert.equal(JSON.parse(recipient.get(key)).friends.length, 1);
      tap(/^周赛榜$/);
      tap(/^无尽$/);
      tap(/^开始接力$/);
      assert.ok(label(/第 1 棒 · 0 米/));
      finishTourStage(game, /^下一棒$/, true);
      assert.ok(label(/累计损伤 1\/3/));
      assert.equal(data().endless, 366);
      tap(/^下一棒$/);
      assert.ok(label(/第 2 棒 · 366 米 · 损伤 1\/3/));
      finishTourStage(game, /^下一棒$/);
      assert.equal(data().endless, 732);
      assert.equal(data().cup, cup);
      tap(/^下一棒$/);
      tap(/^暂停$/);
      tap(/^从头重开$/);
      assert.ok(label(/第 1 棒 · 0 米 · 损伤 0\/3/));
      for (let gate = 0; gate < 2; gate++) {
        until(/现在选择零件/);
        tap(/^★ 推荐$/);
        for (let j = 0; j < (gate === 0 ? 2 : 1); j++) {
          const direction = /走左侧|走右侧|走中门/;
          until(direction);
          const hint = label(direction);
          tap(hint.includes('走中门') ? /^左转$/ : /^中路$/);
          for (let i = 0; i < 45 && label(direction) === hint; i++) game.tick();
        }
      }
      until(/^重新接力$/);
      assert.ok(!label(/^下一棒$|终点回放/) && label(/接力结束/));
      tap(/^重新接力$/);
      assert.ok(label(/第 1 棒 · 0 米 · 损伤 0\/3/));
      tap(/^暂停$/);
      tap(/^返回首页$/);
      tap(/^开始飞驰$/);
      until(/^弹簧$/);
      assert.ok(!label(/推荐|周赛|接力/));
      assert.equal(data().endless, 732);
    },
  );
}

test('weekly clipboard import accepts web links, ignores delayed responses and rejects stale weeks', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-week-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  writeMiniPackage('wechat', dir);
  let now = new Date(2026, 11, 15, 10).getTime();
  class StudyDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
  }
  const key = 'block_squad_tour_v3';
  const src = new Map();
  const a = launch(dir, 'wx', src, {}, StudyDate);
  a.tap(/^巡回赛$/);
  a.tap(/^周赛$/);
  a.tap(/^开始周赛$/);
  finishTourStage(a, /^再战一局$/);
  const cup = JSON.parse(src.get(key)).cup;
  assert.match(cup, /^#cup=/);
  const saved = new Map();
  let answer;
  const b = launch(
    dir,
    'wx',
    saved,
    {
      getClipboardData: ({ success }) => {
        answer = () => success({ data: 'https://example.org/play/' + cup });
      },
    },
    StudyDate,
  );
  const { tap, tick, label } = b;
  tap(/^巡回赛$/);
  tap(/^周赛$/);
  tap(/^粘贴周赛码$/);
  tap(/^收藏$/);
  tap(/^周赛$/);
  answer();
  tick();
  assert.ok(!label(/挑战幽灵车/) && !saved.has(key));
  tap(/^粘贴周赛码$/);
  answer();
  tick();
  assert.ok(label(/挑战幽灵车/));
  tap(/^挑战幽灵车$/);
  now += 7 * 86400000;
  finishTourStage(b, /^再战一局$/);
  assert.ok(label(/跨周/) && !label(/复制周赛码/));
  const stats = JSON.parse(saved.get(key));
  assert.equal(stats.cup, '');
  assert.deepEqual(stats.friends, []);
  tap(/^周赛榜$/);
  tap(/^粘贴周赛码$/);
  answer();
  tick();
  assert.ok(label(/无效或已过期/) && label(/开始周赛/));
});

test('32 collectible roofs use workshop storage and a single local coin purchase, including narrow layouts', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-roofs-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  writeMiniPackage('wechat', dir);
  const saved = new Map(),
    key = 'block_squad_tour_v3';
  const data = () => JSON.parse(saved.get(key));
  const game = launch(dir, 'wx', saved, {
    getSystemInfoSync: () => ({ windowWidth: 568, windowHeight: 320, pixelRatio: 2 }),
    getMenuButtonBoundingClientRect: () => ({ left: 447, bottom: 47 }),
  });
  const { tap, label, labels, listeners, tick } = game;
  tap(/^巡回赛$/);
  tap(/^收藏$/);
  assert.ok(labels.get('收藏').clientX < 447);
  tap(/^上一页$/);
  tap(/^款式 32$/);
  assert.ok(label(/龙脊/) && label(/还差/));
  tap(/^选关$/);
  tap(/^挑战第 1 关$/);
  finishTourStage(game);
  const prior = saved.get(key);
  tap(/^终点回放$/);
  tap(/^跳过$/);
  assert.equal(saved.get(key), prior);
  const coins = data().coins;
  tap(/^选关$/);
  tap(/^收藏$/);
  tap(/^下一页$/);
  listeners.WindowResize({ windowWidth: 320, windowHeight: 568 });
  tick();
  tap(/^款式 2$/);
  tap(/^兑换并装车$/);
  assert.equal(data().coins, coins - 30);
  assert.deepEqual(data().skins, [0, 1]);
  const personal = () => JSON.parse(saved.get('block_squad_workshop_v2')).build.design;
  const equipped = personal();
  assert.equal(equipped[0], '1');
  const again = launch(dir, 'wx', saved);
  for (const n of [1, 2]) {
    again.tap(/^巡回赛$/);
    again.tap(/^收藏$/);
    again.tap(new RegExp('^款式 ' + n + ' '));
    again.tap(/^装上车顶$/);
    assert.equal(data().coins, coins - 30);
  }
  assert.equal(personal(), equipped);
});

test('WeChat 2D portrait tour can progress through all 64 stages and preserves medals on failure', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-full-tour-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  writeMiniPackage('wechat', dir);
  const saved = new Map();
  const game = launch(dir, 'wx', saved, {
    getSystemInfoSync: () => ({
      windowWidth: 375,
      windowHeight: 812,
      pixelRatio: 2,
      safeArea: { left: 0, top: 44, right: 375, bottom: 778 },
    }),
    getMenuButtonBoundingClientRect: () => ({ left: 262, bottom: 81 }),
  });
  const { tap, tick, until, label } = game;
  const season = () => JSON.parse(saved.get('block_squad_tour_v3'));
  tap(/^巡回赛$/);
  tap(/挑战第 1 关/);
  for (let i = 0; i < 64; i++) {
    finishTourStage(game);
    assert.equal(season().stars[i], 3, 'stage ' + (i + 1));
    if (i < 63) tap(/^下一关$/);
  }
  assert.ok(label(/巡回赛通关/) && !label(/^下一关$/));
  assert.ok(label(/累计 ★ 192/));
  tap(/^重试$/);
  for (let i = 0; i < 320 && !label(/^重试$/); i++) tick();
  assert.ok(label(/超时/) && !label(/^下一关$/));
  assert.equal(season().stars[63], 3);
  tap(/^选关$/);
  tap(/^第60关$/);
  tap(/挑战第 60 关/);
  until(/现在选择零件/);
  tap(/^★ 推荐$/);
  until(/走左侧/);
  tap(/^右转$/);
  until(/^重试$/);
  assert.ok(label(/碰撞超限/) && !label(/车身散架/));
  assert.equal(season().stars[59], 3);
});

test('2D tour preview uses the selected world even with all lobby assets loaded and base course zero', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jimu-tour-art-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  writeMiniPackage('wechat', dir);
  const { tap, label, labels, images, tick } = launch(dir, 'wx', new Map(), {
    getSystemInfoSync: () => ({ windowWidth: 568, windowHeight: 320, pixelRatio: 2 }),
    getMenuButtonBoundingClientRect: () => ({ left: 447, bottom: 47 }),
    createImage: () => ({
      get src() {
        return this.file;
      },
      set src(value) {
        this.file = value;
        this.onload();
      },
    }),
  });
  assert.ok(images.includes('atlas/track.webp'));
  tap(/^巡回赛$/);
  tick();
  tick();
  assert.ok(labels.get('下一章').clientX + 30 < 447);
  tap(/^下一章$/);
  tap(/^下一章$/);
  assert.ok(label(/琥珀沙丘/));
  assert.ok(images.includes('atlas/cars.webp') && !images.includes('atlas/track.webp'));
  tap(/^回首页$/);
  assert.ok(images.includes('atlas/track.webp'));
  tap(/^巡回赛$/);
  tap(/^竞速底盘$/);
  tap(/^挑战第 1 关$/);
  assert.ok(images.includes('atlas/fleet.webp'));
});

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
