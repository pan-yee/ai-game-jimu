// 详情页完整玩法模块（由 main.js 动态 import('./scenes/detail.js') 挂载）
// 100% 保留原版《积木小队》完整玩法：
// - 64 关 8 大主题世界巡回赛 + 4 种底盘（标准/竞速/寻宝/特技）+ 三星目标
// - 3 条经典赛道自由飞驰 + 每日挑战 + 8 路线图鉴
// - 5×3 造车台（4 色涂装 + 15 格三层积木车顶 + 快捷蓝图 + 收藏）
// - 周赛（含本地最佳幽灵车同场竞速）、无尽接力（跨棒累积里程与损伤）、32 款车顶收藏
// - 终点城堡爆破慢动作回放 + 完整点按/滑动转向（严格遵守安全区与边缘手势避让）
// - 无自绘声音开关、无业务弹窗遮罩、无 Toast、无剪贴板自由文本输入

import {
  STOCK,
  STARTER_TRUCK_DESIGN,
  BOOSTER_SLOT_INDEX,
  BLUEPRINT_MILESTONES,
  CASTLE_ENDING_DURATION,
  attachBoosterToDesign,
  hasBoosterMounted,
  isMilestoneUnlocked,
  getDailySeedChallenge,
  computeDemolishedBricks,
  evaluateSmashFinale,
  clamp,
  patterns,
  paints,
  paintNames,
  courses,
  carName,
  equipment,
  moduleAt,
  stack,
  FIT,
  fitFraction,
  GATES,
  LENGTH,
  TRICK,
  lanePart,
  RallyRun,
  RaceTouch,
  routes,
  routeText,
  nextRoute,
  FinishReplay,
  TimeTrial,
  cupStage,
  legStage,
  readCup,
  skins,
  chapter,
  chassisNames,
  chassisHints,
  goalMet,
  goalProgress,
  moduleHints,
  moduleNames,
  stages,
  freeRide,
  worlds,
} from '../shared/jimu-sim.js';
import { preloadDetailAtlases } from '../shared/jimu-atlas.js';
import { RallyStageRenderer, RallyPaint, ink, sun, aqua, cream } from '../shared/jimu-render.js';

const captions = ['珊瑚浅湾', '灯塔岬角', '日光码头'];
const partName = (part) => (part === 'spring' ? '弹簧' : '宽胎');
const starStr = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

export async function prepareScene() {
  // 预加载详情专属 180 帧车队图集（fleet_0.png / fleet_1.png），不阻断容错降级
  await preloadDetailAtlases();
}

export function createScene() {
  let app = null;
  let renderer = null;
  let hud = null;
  let view = { w: 812, h: 375, left: 24, right: 788, top: 24, bottom: 351, toolsRight: 788 };

  let state = 'lobby';
  // 'lobby' | 'tour' | 'weekly' | 'endless' | 'closet' | 'daily' | 'garage' | 'book' | 'race' | 'ending' | 'result' | 'paused' | 'replay'
  let run = null;
  let award = null;
  let mode = undefined; // 'tour' | 'weekly' | 'endless' | undefined
  let leg = 0;
  let week = 0;
  let selectedStage = 0;
  let weeklyTrial = undefined;
  let duel = null;
  let replay = new FinishReplay();
  let sample = undefined;
  let draft = STOCK;
  let earnedDaily = false;
  let newBest = false;
  let previous = null;
  let closetSkin = 0;
  let weeklyRow = 0;
  let weeklyOpponent = '';
  let weeklyNote = '';
  let garageTab = 'studs'; // 'studs' | 'blueprints'
  let dailySeedActive = null;
  let lastDemolished = 0;
  let newlyUnlockedBp = null;

  let clock = 0;
  let age = 0;
  let angle = 0;
  let notice = '';
  let noticeAt = 0;
  let noticeUntil = 0;
  let pickup = 0;
  let turn = null;
  let nitroTapUntil = 0;
  const drive = new RaceTouch();
  const activePointers = new Set();
  const nitroPointers = new Set();
  const brakePointers = new Set();
  const steerPointers = new Map();

  function activeSteerSide() {
    let last = 0;
    for (const entry of steerPointers.values()) last = entry.side;
    return last;
  }

  function syncCombatInputs() {
    if (!run || state !== 'race') return;
    run.setNitro(nitroPointers.size > 0 || clock < nitroTapUntil);
    run.setBrake(brakePointers.size > 0);
    run.setSteerAxis(activeSteerSide());
  }

  function resetCombatInputs() {
    nitroPointers.clear();
    brakePointers.clear();
    steerPointers.clear();
    nitroTapUntil = 0;
    if (run) {
      run.setNitro(false);
      run.setBrake(false);
      run.setSteerAxis(0);
    }
  }

  function computeView() {
    if (!app) return;
    const safe = app.safe;
    const box = app.box || safe;
    // 取 safeArea 与避让区推导出的主交互区域，确保右侧 44pt / 左侧返回 / 顶部胶囊均被安全避让
    const padX = Math.max(8, (safe.right - safe.left) * 0.015);
    const padY = Math.max(6, (safe.bottom - safe.top) * 0.02);
    const left = Math.max(safe.left, box.left) + padX;
    const right = Math.min(safe.right, box.right) - padX;
    const top = Math.max(safe.top, box.top) + padY;
    const bottom = Math.min(safe.bottom, box.bottom) - padY;
    const spanW = Math.max(240, right - left);
    const spanH = Math.max(180, bottom - top);
    const u = Math.min(spanW / 520, spanH / 316, 1.38);

    // 顶部栏右端再次按顶部 Y 区间检查 avoidAreas，避免与宿主右上角「…」重合
    const topBand = app.centeredBand(top, top + 38 * u);
    const toolsRight = Math.min(right, Math.max(left + 180 * u, topBand.right));
    view = { w: app.w, h: app.h, left, right, top, bottom, toolsRight };
    if (hud) hud.u = u;
  }

  function currentRecords() {
    return app.store.getRecords(app.store.workshop.build.course);
  }

  function syncTrack() {
    if (!app) return;
    if (state === 'race' || state === 'ending' || state === 'replay') {
      const isBossCup = mode === 'weekly' || (run?.stage && run.stage.id % 8 === 7);
      app.audio.setTrack(isBossCup ? 'boss' : 'battle');
    } else {
      app.audio.setTrack('lobby');
    }
  }

  function change(next) {
    state = next;
    age = 0;
    turn = null;
    drive.cancel();
    resetCombatInputs();
    syncTrack();
    app?.invalidate();
  }

  function clearRace() {
    mode = undefined;
    weeklyTrial = undefined;
    sample = undefined;
    duel = null;
    leg = 0;
    award = null;
    dailySeedActive = null;
    lastDemolished = 0;
    newlyUnlockedBp = null;
    replay = new FinishReplay();
  }

  function home() {
    clearRace();
    app.store.workshop.refresh();
    run = new RallyRun(undefined, false, app.store.workshop.build);
    renderer.reset();
    change('lobby');
  }

  function openTour(id) {
    const stage = stages[id];
    if (!stage) return;
    clearRace();
    selectedStage = id;
    app.store.season.refresh();
    run = new RallyRun(undefined, false, app.store.workshop.build, stage, app.store.season.chassis);
    renderer.reset();
    change('tour');
  }

  function openPage(page) {
    if (page === 'tour') {
      openTour(selectedStage);
      return;
    }
    clearRace();
    const season = app.store.season;
    season.refresh();
    weeklyNote = '';
    const stage =
      page === 'weekly' ? freeRide(cupStage(season.week)) : page === 'endless' ? legStage(0) : undefined;
    run = new RallyRun(undefined, false, app.store.workshop.build, stage, page === 'endless' ? season.chassis : 0);
    renderer.reset();
    change(page);
  }

  function onRunEvent(name) {
    renderer.effect(name);
    const say = (label, seconds = 1.15) => {
      notice = label;
      noticeAt = clock;
      noticeUntil = clock + seconds;
    };
    switch (name) {
      case 'spring':
      case 'wide':
        if (!run.stage) currentRecords().choose(name, run.route.length - 1);
        if (run.lastPerfect) say('完美拼装 · 加速！', 1.15);
        else if (run.build && run.route.length > 1) say(equipment(run.route) + '！', 1.35);
        else say(name === 'spring' ? '弹簧就位 · 准备起跳' : '宽胎就位 · 沙地寻宝', 1.4);
        app.audio.playSfx('snap', 0.78);
        app.vibrate();
        break;
      case 'jump':
        if (run.trickArmed) say(run.trickName + '！');
        else {
          say(
            !run.build || run.currentTerrain === 0
              ? '飞越断桥！'
              : run.wings && run.currentTerrain === 1
                ? '滑翔翼展开！'
                : '涡轮起飞！',
          );
        }
        app.audio.playSfx('spring', 0.75);
        break;
      case 'land':
        if (!run.trickArmed) app.audio.playSfx('land', 0.65);
        break;
      case 'trick':
        say(run.trickName + '就绪！', 0.9);
        app.audio.playSfx('spring', 0.62);
        break;
      case 'trickLand':
        say('特技成功 +' + run.trickPoints + ' · 加速！');
        app.audio.playSfx('trick', 0.8);
        app.vibrate();
        break;
      case 'sand':
        if (run.trickArmed) say(run.trickName + '！');
        else {
          say(
            run.magnet
              ? '磁铁启动 · 自动吸附'
              : run.float
                ? '浮筒入水 · 乘浪寻宝'
                : '沿金砖路线开，连续收集加分',
            1.5,
          );
        }
        break;
      case 'brick':
      case 'bank':
        pickup = 0.22;
        app.audio.playSfx(name === 'bank' ? 'bank' : 'brick', 0.65);
        break;
      case 'boost':
        say('加速绿门 +80');
        app.audio.playSfx('boost', 0.74);
        break;
      case 'smash':
        say('城堡击破 +' + run.smashed * 150, 2.0);
        renderer.punchShake(0.46, 0.45);
        app.audio.playSfx('smash', 0.88);
        app.vibrate();
        break;
      case 'hit':
        say(
          run.crashed
            ? '车身散架了'
            : run.hits === 2
              ? '只剩一个轮子！'
              : '掉了一个轮子！',
          1.15,
        );
        app.audio.playSfx('hit', 0.78);
        app.vibrate();
        break;
      case 'nitroStart':
        say('氮气冲刺 · 撞盾开启！', 0.95);
        app.audio.playSfx('nitro', 0.78);
        app.vibrate();
        break;
      case 'nitroSmash':
        say('冲撞破障 +8 金砖！', 1.05);
        app.audio.playSfx('takedown', 0.8);
        app.vibrate();
        break;
      case 'nearMiss':
        say('擦身漂移 +氮气！', 0.9);
        app.audio.playSfx('nearmiss', 0.75);
        break;
      case 'missileFire':
        app.audio.playSfx('missile', 0.76);
        break;
      case 'missileHit':
        say('导弹爆破路障！', 0.95);
        app.audio.playSfx('smash', 0.76);
        break;
      case 'takedown':
        say('击毁对手 +15 金砖！', 1.15);
        app.audio.playSfx('takedown', 0.85);
        app.vibrate();
        break;
      case 'manualJump':
        say('液压起跳越障！', 0.8);
        app.audio.playSfx('spring', 0.75);
        app.vibrate();
        break;
    }
  }

  function raceWith(stage, kind = 'tour', damage = 0, seedChallenge = null) {
    const season = app.store.season;
    if (stage && kind === 'tour' && !seedChallenge && !season.unlocked(stage.id)) return;
    app.store.workshop.refresh();
    award = null;
    mode = stage ? kind : undefined;
    dailySeedActive = seedChallenge;
    lastDemolished = 0;
    newlyUnlockedBp = null;
    sample = undefined;
    weeklyTrial = undefined;
    duel = null;
    replay = new FinishReplay();

    if (stage) {
      season.refresh();
      run = new RallyRun(onRunEvent, false, app.store.workshop.build, stage, mode === 'weekly' ? 0 : season.chassis);
      if (mode === 'tour') selectedStage = stage.id;
      if (mode === 'endless') run.hits = damage;
      if (mode === 'weekly') {
        weeklyTrial = new TimeTrial(stage.course, { getItem: () => null, setItem: () => {} });
        weeklyTrial.begin();
        const ghostCode = weeklyOpponent || season.cup;
        duel = ghostCode ? readCup(ghostCode, week) : null;
      }
    } else {
      run = new RallyRun(onRunEvent, false, app.store.workshop.build);
      currentRecords().start(false);
    }
    pickup = 0;
    noticeUntil = 0;
    renderer.reset();
    app.audio.playSfx('snap', 0.75);
    change('race');
  }

  function launchEvent(nextLeg) {
    const kind = state === 'weekly' || state === 'endless' ? state : mode;
    if (kind !== 'weekly' && kind !== 'endless') return;
    const season = app.store.season;
    season.refresh();
    if (kind === 'weekly') {
      week = season.week;
      raceWith(freeRide(cupStage(week)), 'weekly');
      return;
    }
    if (nextLeg && (state !== 'result' || !award?.stars)) return;
    leg = nextLeg ? leg + 1 : 0;
    raceWith(legStage(leg), 'endless', nextLeg ? run.hits : 0);
  }

  function startCurrent() {
    if (mode === 'weekly' || mode === 'endless') launchEvent(false);
    else raceWith(run?.stage);
  }

  function playReplay() {
    if (state !== 'result' || !replay.ready) return;
    replay.begin();
    renderer.reset();
    change('replay');
  }

  function stopReplay() {
    if (state !== 'replay') return;
    sample = undefined;
    renderer.reset();
    change('result');
  }

  function drawSheet(height = 282, maxWidth = 438) {
    const { left, right, top, bottom } = view;
    const u = hud.u;
    const mx = (left + right) / 2;
    const k = Math.pow(1 - Math.min(1, age / 0.16), 3);
    const maxH = Math.max(180, bottom - top - 4 * u);
    const sh = Math.min(maxH, height * u);
    const my = (top + bottom) / 2 + 6 * u * k;
    const sw = Math.min(right - left - 6 * u, maxWidth * u);
    // 亮色漫画卡片，不铺满屏暗色弹窗遮罩，保持海湾底景通透明亮
    hud.rect(mx, my + 4 * u, sw, sh + 6 * u, ink, 22);
    hud.rect(mx, my, sw - 7 * u, sh - 7 * u, '#efd78b', 19);
    hud.rect(mx, my - 2 * u, sw - 7 * u, sh - 11 * u, cream, 19);
    return { mx, my, sw, sh, u };
  }

  function drawLobby() {
    const { w, h, left, right, top, bottom, toolsRight } = view;
    const u = hud.u;
    const wide = w / h >= 1.13;
    const avail = (right - left) / u;
    const mid = (left + right) / 2;
    const x = wide ? left + Math.min((right - left) * 0.27, 236 * u) : mid;
    const y = top + 18 * u;
    const zone = bottom - top;
    const room = (toolsRight - left) / u;
    const short = room < 245;

    // 顶栏品牌 + 蓝图进度 + 路线册（无声音设置按钮，由宿主框架统一管音乐）
    hud.checkers(left + 16 * u, y, 17 * u);
    if (room > 200) {
      hud.text('积木小队', left + (room < 285 ? 64 : 78) * u, y, room < 285 ? 14 : 19, '#ffffff', 3.4);
    }
    const records = currentRecords();
    const bp = app.store.getBlueprintSummary();
    const bookW = (short ? 82 : 108) * u;
    const bookX = toolsRight - bookW / 2;
    hud.badge(bookX, y, bookW, 34 * u);
    hud.icon('trophy', bookX - (short ? 25 : 35) * u, y, 17 * u, sun);
    hud.text('路线 ' + records.playedRoutes.length + '/8', bookX + 10 * u, y, short ? 11.5 : 13);
    hud.hit(bookX, y, bookW, 40 * u, () => change('book'));

    if (room > 300) {
      const bpW = 104 * u;
      const bpX = left + (room < 285 ? 110 : 140) * u + bpW / 2;
      hud.badge(bpX, y, bpW, 32 * u);
      hud.icon('rocket', bpX - 34 * u, y, 15 * u, '#ff9f33');
      hud.text(`蓝图 ${bp.unlocked.length}/${BLUEPRINT_MILESTONES.length}`, bpX + 10 * u, y, 12.5, sun);
      hud.hit(bpX, y, bpW, 40 * u, () => {
        draft = app.store.workshop.build.design;
        garageTab = 'blueprints';
        change('garage');
      });
    }

    // 倾斜挤压漫画主标题
    const titleSize = wide ? Math.min(44, avail * 0.082) : Math.min(54, avail * 0.16);
    const titleY = top + zone * (wide ? 0.365 : 0.25);
    const scale = Math.min(1, titleSize / 42);
    const c = hud.c;
    c.save();
    c.translate(x, titleY);
    c.rotate(-0.075);
    c.transform(1, 0, -0.1, 1, 0, 0);
    const mapY = -(titleSize * 0.65 + 13 * scale) * u;
    hud.rect(0, mapY, 160 * scale * u, 23 * scale * u, ink, 5);
    hud.icon('flag', -62 * scale * u, mapY, 14 * u * scale, sun);
    const build = app.store.workshop.build;
    hud.text(courses[build.course].name + '  /  366 m', 9 * u * scale, mapY, 12.5 * scale);
    for (const shadow of [true, false]) {
      for (const side of [-1, 1]) {
        hud.text(
          side < 0 ? '疯狂' : '造车',
          side * titleSize * u * 0.98,
          shadow ? titleSize * u * 0.11 : 0,
          titleSize,
          shadow ? ink : side < 0 ? '#ffffff' : sun,
          titleSize * 0.135,
        );
      }
    }
    const captionY = (titleSize * 0.71 + 14 * scale) * u;
    const labelW = Math.min(wide ? avail * 0.46 : avail * 0.86, 218) * u;
    hud.rect(0, captionY + 3 * u, labelW, 24 * u, ink, 5);
    hud.rect(0, captionY, labelW, 24 * u, '#ffffff', 5);
    const bestLabel =
      bp.next && bp.destroyedBricks > 0
        ? `蓝图 ${bp.unlocked.length}/${BLUEPRINT_MILESTONES.length} · 破城 ${bp.destroyedBricks}/${bp.next.bricksRequired}`
        : app.store.bestScore > 0
          ? `最佳 ${app.store.bestScore} 分 · 金币 ${app.store.season.coins}`
          : '氮气破障 · 导弹轰击 · 撞碎城堡！';
    hud.text(bestLabel, 0, captionY, 13 * scale, ink, 0, labelW - 10 * u);
    c.restore();

    // 左侧四宫格主操作按钮
    const btnH = Math.max(40, 44 * u);
    const by = bottom - 22 * u;
    const startY = by - 50 * u;
    const btnW = Math.min(wide ? avail * 0.44 : avail * 0.96, wide ? 236 : 330) * u;
    const pulse = 1 + 0.015 * Math.sin(clock * 3.3);
    const dx = btnW * 0.256;
    const door = btnW * 0.478;
    const nextStage = app.store.season.next + 1;

    hud.face(x - dx, startY, door * pulse, btnH, 'gold');
    hud.text('巡回赛', x - dx, startY - 8 * u, 16, ink);
    hud.text(`第 ${nextStage}/${stages.length} 关`, x - dx, startY + 9 * u, 11, ink);
    hud.hit(x - dx, startY, door, btnH, () => openTour(app.store.season.next));

    hud.button('立即发车!', x + dx, startY, door, btnH, () => raceWith(undefined), 'blue', 16);
    hud.button(
      '造车·蓝图',
      x - dx,
      by,
      door,
      Math.max(36, 37 * u),
      () => {
        draft = app.store.workshop.build.design;
        garageTab = 'studs';
        change('garage');
      },
      'dark',
      13.5,
    );
    hud.button('周赛·无尽', x + dx, by, door, Math.max(36, 37 * u), () => openPage('weekly'), 'dark', 13.5, 'trophy');

    // 右下角实时组装预览切换（1键装火箭 + 弹簧 / 宽胎 + 每日种子选图）
    const barGap = 6 * u;
    const rocketW = 86 * u;
    const partW = 136 * u;
    const dailyW = 84 * u;
    const totalBarW = rocketW + partW + dailyW + barGap * 2;
    const barMaxRight = right - 4 * u;
    const barCenter = wide
      ? Math.min(barMaxRight - totalBarW / 2, Math.max(x + btnW / 2 + totalBarW / 2 + 12 * u, w * 0.69))
      : mid;
    const py = wide ? by : Math.min(h * 0.72, startY - btnH / 2 - 28 * u);
    const barLeft = barCenter - totalBarW / 2;

    const boosterOn = app.store.boosterMounted;
    const rx = barLeft + rocketW / 2;
    hud.badge(rx, py, rocketW, 38 * u, boosterOn ? '#15d17d' : '#ff6418', '#ffffff', 12);
    hud.icon('rocket', rx - 26 * u, py, 15 * u, ink);
    hud.text(boosterOn ? '火箭已装' : '装上火箭', rx + 10 * u, py, 12, ink, 0, rocketW - 30 * u);
    hud.hit(rx, py, rocketW, 42 * u, () => {
      const mounted = app.store.toggleRocketBooster();
      run = new RallyRun(undefined, false, app.store.workshop.build);
      renderer.effect(mounted ? 'booster' : 'snap');
      app.audio.playSfx(mounted ? 'nitro' : 'snap', 0.76);
      app.vibrate();
    });

    const cx = barLeft + rocketW + barGap + partW / 2;
    hud.badge(cx, py, partW, 38 * u);
    for (const part of ['spring', 'wide']) {
      const bx = cx + (part === 'spring' ? -32 : 32) * u;
      const selected = part === app.store.previewPart;
      if (selected) hud.rect(bx, py, 62 * u, 28 * u, part === 'spring' ? sun : aqua, 9);
      hud.icon(part, bx - 15 * u, py, 14 * u, selected ? ink : '#ffffff');
      hud.text(partName(part), bx + 9 * u, py, 12.5, selected ? ink : '#ffffff');
      hud.hit(bx, py, 66 * u, 42 * u, () => {
        app.store.setPreviewPart(part);
        renderer.effect(part);
        app.audio.playSfx('snap', 0.75);
      });
    }

    const dx2 = barLeft + rocketW + partW + barGap * 2 + dailyW / 2;
    hud.badge(dx2, py, dailyW, 38 * u, sun);
    hud.text(app.store.workshop.done ? '选图·已星' : '每日种子', dx2, py, 12, ink, 0, dailyW - 8 * u);
    hud.hit(dx2, py, dailyW, 42 * u, () => {
      app.store.workshop.refresh();
      change('daily');
    });
  }

  function drawRace(rival) {
    const { left, top, bottom, right, toolsRight } = view;
    const u = hud.u;
    const mid = (left + right) / 2;
    const y = top + 18 * u;
    const width = right - left;
    const compact = width < 475 * u;
    const cap = toolsRight - left;
    const stacked = cap < 386 * u;
    const tiny = cap < 240 * u;

    // 左侧：实时名次徽章（3 AI 对手）+ 金砖 & 血量
    let leftCursor = left;
    if (run.build && run.rivals.length) {
      const rank = run.raceRank;
      const rankW = (tiny ? 52 : 66) * u;
      const rankX = leftCursor + rankW / 2;
      const rankCol = rank === 1 ? sun : rank === 2 ? '#c4f2ff' : rank === 3 ? '#ffac59' : '#26426d';
      const rankTxt = rank <= 3 ? ink : '#ffffff';
      hud.badge(rankX, y, rankW, 34 * u, rankCol, '#ffffff', 11);
      if (!tiny) hud.icon('crown', rankX - 20 * u, y, 13 * u, rankTxt);
      hud.text(`第${rank}/4`, rankX + (tiny ? 0 : 8 * u), y, tiny ? 11.5 : 12.5, rankTxt);
      leftCursor += rankW + 6 * u;
    }

    const tallyW = (tiny ? 96 : 126) * u;
    const tallyX = leftCursor + tallyW / 2;
    const pulse = pickup / 0.22;
    hud.badge(tallyX, y, tallyW, 34 * u);
    hud.icon('brick', leftCursor + 15 * u, y, (18 + 4 * pulse) * u, sun);
    hud.text(String(run.bricks), leftCursor + 36 * u, y, 15 + pulse * 3, pulse > 0 ? sun : '#ffffff');
    for (let j = 0; j < 3; j++) {
      hud.icon(
        'heart',
        leftCursor + tallyW - (13 + j * (tiny ? 13 : 19)) * u,
        y,
        (tiny ? 13 : 17) * u,
        j < run.hits ? '#516480' : '#ff5867',
      );
    }

    const pauseX = toolsRight - 19 * u;
    hud.badge(pauseX, y, 36 * u, 34 * u);
    hud.icon('pause', pauseX, y - 5 * u, 14 * u);
    hud.text('暂停', pauseX, y + 8 * u, 9.5);
    hud.hit(pauseX, y, 44 * u, 44 * u, () => {
      if (state === 'race') change('paused');
    });

    const timeW = (tiny ? 64 : 96) * u;
    const timeX = tiny ? right - 36 * u : toolsRight - 42 * u - timeW / 2;
    const timeY = tiny ? y + 40 * u : y;
    hud.badge(timeX, timeY, timeW, 34 * u, run.nitroActive ? '#066d9b' : ink);
    const kmh = Math.round(run.speed * 3.6);
    hud.text(tiny ? run.time.toFixed(1) + 's' : `${kmh}km/h · ${run.time.toFixed(1)}s`, timeX, timeY, tiny ? 13 : 11.5, run.nitroActive ? '#70fbff' : '#ffffff', 0, timeW - 10 * u);

    // 进度条与三道装配门标记
    const l = stacked ? left + 2 * u : leftCursor + tallyW + 10 * u;
    const rr = (stacked ? (tiny ? right - 76 * u : right) : timeX - timeW / 2 - 12 * u) - 18 * u;
    const py = y + (stacked ? 38 * u : -5 * u);
    const pw = Math.max(90 * u, Math.min(rr - l, width * (stacked ? 0.88 : 0.34)));
    const px = Math.min(rr - pw / 2, Math.max(l + pw / 2, mid));
    const begin = px - pw / 2;
    hud.rect(px, py, pw + 4 * u, 12 * u, '#ffffff', 6);
    hud.rect(px, py, pw, 9 * u, ink, 5);
    const fill = ((pw - 4 * u) * run.d) / LENGTH;
    hud.rect(begin + 2 * u + fill / 2, py, fill, 5 * u, sun, 3);
    for (let i = 0; i < GATES.length; i++) {
      const c = hud.c;
      c.save();
      c.translate(begin + (pw * GATES[i]) / LENGTH, py);
      c.rotate(Math.PI / 4);
      if (i === run.waitingGate) hud.rect(0, 0, 14 * u, 14 * u, '#ffffff', 3);
      hud.rect(0, 0, 11 * u, 11 * u, ink, 2);
      hud.rect(0, 0, 7 * u, 7 * u, run.route[i] === 'S' ? sun : run.route[i] === 'W' ? aqua : '#ffffff', 2);
      c.restore();
    }
    hud.icon('flag', px + pw / 2 + 12 * u, py, 14 * u, sun);

    // 实时氮气槽（紧凑排布在进度条正下方，粗描边白字高对比、零遮挡赛道）
    const nitroY = py + 17 * u;
    const nitroW = Math.min(pw + 14 * u, 214 * u);
    hud.rect(px, nitroY, nitroW + 4 * u, 16 * u, run.nitroActive ? '#42f6ff' : '#ffffff', 8);
    hud.bar(
      px,
      nitroY,
      nitroW,
      13 * u,
      run.nitro / 100,
      ink,
      run.nitroActive ? '#1ef5ff' : run.nitro >= 90 ? '#6bffb3' : sun,
      6,
    );
    hud.text(`氮气 ${Math.round(run.nitro)}%`, px, nitroY + 0.5 * u, 10.5, '#ffffff', 2.4);

    const eventStatus =
      mode === 'endless'
        ? `第 ${leg + 1} 棒 · ${Math.floor(leg * LENGTH + run.d)} 米 · 损伤 ${run.hits}/3`
        : mode === 'weekly'
          ? rival
            ? `周赛幽灵车 · ${rival.d > run.d ? '落后 ' : '领先 '}${Math.abs(run.d - rival.d).toFixed(1)} 米`
            : '周赛 · 标准底盘'
          : dailySeedActive
            ? `每日种子 ${dailySeedActive.seedCode}`
            : '';
    const mainGoal =
      eventStatus ||
      (run.stage && !run.over
        ? chapter(run.stage) +
          ' · ' +
          run.stage.goals[0] +
          (run.stage.targets[0].kind === 'finish' ? '' : '  ' + goalProgress(run.stage, run, 0))
        : '');
    const msg =
      run.targetLane !== null
        ? run.guidance
        : run.tourFailure || (clock < noticeUntil ? notice : '') || run.guidance || mainGoal;
    const ny = nitroY + 21 * u;
    if (msg) {
      const nAge = clock - noticeAt;
      const k = clock < noticeUntil ? 1 - 0.22 * Math.pow(1 - Math.min(1, nAge / 0.22), 3) : 1;
      const mw = Math.min(width - 8 * u, (msg.length * 13 + 26) * k * u);
      hud.rect(mid, ny, mw, 24 * k * u, 'rgba(16,39,76,0.92)', 11);
      hud.text(msg, mid, ny, 12 * k, '#ffffff', 0, mw - 12 * u);
    }

    if (run.streak >= 3) {
      const cy = ny + (compact && msg ? 26 * u : 0);
      hud.rect(left + 42 * u, cy, 80 * u, 22 * u, sun);
      hud.text(run.streak % 5 === 0 ? '连收 +50' : '连收 ×' + run.streak, left + 42 * u, cy, 12, ink);
    }

    const gate = run.waitingGate;
    if (gate >= 0 && !run.pending) {
      const spread = compact ? width * 0.253 : Math.min(width * 0.5 - 84 * u, 232 * u);
      const promptY = bottom - (compact ? 80 : 18) * u;
      if (run.build && !run.pending) {
        const bar = 148 * u;
        const barLeft = mid - bar / 2;
        const at = (d) => barLeft + fitFraction(d) * bar;
        const fy = promptY - 19 * u;
        hud.rect(mid, fy, bar + 5 * u, 12 * u, ink);
        hud.rect(mid, fy, bar, 7 * u, '#55709b');
        hud.rect((at(FIT.begin) + at(FIT.end)) / 2, fy, at(FIT.end) - at(FIT.begin), 7 * u, sun);
        hud.rect(at(run.fitDistance), fy, 5 * u, 14 * u, '#ffffff');
      }
      hud.rect(mid, promptY, 168 * u, 24 * u, run.inWindow && !run.pending ? '#007959' : ink);
      hud.text(
        (run.perfectPending
          ? '完美拼装 · 加速'
          : run.build && !run.pending && run.fitDistance >= FIT.end
            ? run.inWindow
              ? '现在选择零件加速'
              : '金区选择零件加速'
            : (run.build ? ['底盘', '海空套件', '冲刺套件'][gate] : captions[gate]) + ' · 选择零件') +
          '  ' +
          (gate + 1) +
          '/3',
        mid,
        promptY,
        11.5,
      );
      for (const side of [-1, 1]) {
        const gx = mid + side * spread;
        const gy = bottom - 28 * u;
        const part = lanePart(gate, side);
        const mod = moduleAt(gate, part === 'spring' ? 'S' : 'W', !!run.build);
        const active = run.pending === side;
        const gw = Math.min(164 * u, width * 0.465);
        hud.face(gx, gy, gw, 52 * u, part === 'spring' ? 'gold' : 'blue', active);
        if (run.stage) {
          const index = gate * 2 + Number(part === 'wide');
          const recommended = run.stage.route[gate] === (part === 'spring' ? 'S' : 'W');
          if (recommended) {
            hud.rect(gx, gy - 29 * u, 66 * u, 16 * u, '#016247', 6);
            hud.text('★ 推荐', gx, gy - 29 * u, 10.5);
          }
          hud.text(moduleNames[run.chassis][index], gx, gy - 8 * u, 15.5, ink, 0, gw - 36 * u);
          hud.text(moduleHints[run.chassis][index], gx, gy + 9 * u, 10.5, ink, 0, gw - 14 * u);
        } else {
          if (gate && run.build) hud.text(mod.tag, gx - 42 * u, gy, 17, ink);
          else hud.icon(part, gx - 38 * u, gy - u, 26 * u, ink);
          hud.text(mod.name, gx + 12 * u, gy - 9 * u, 16, ink);
          hud.text(mod.hint, gx + 12 * u, gy + 9 * u, 10.5, ink);
        }
        if (active) hud.icon('check', gx + gw / 2 - 14 * u, gy - 12 * u, 14 * u, ink);
        hud.hit(gx, gy - (run.stage ? 4 : 0) * u, gw, 62 * u, () => run.choose(side));
      }
    } else {
      drawDrivingControls(drive.held(run));
    }
  }

  function drawDrivingControls(held) {
    const { left, right, bottom } = view;
    const u = hud.u;
    const mid = (left + right) / 2;
    const width = right - left;
    const y = bottom - 30 * u;
    const btnH = Math.max(46, 52 * u);
    const gap = Math.max(5, 6 * u);
    const target = run.targetLane;
    const steerSide = activeSteerSide();

    // 左侧拇指区：左转 + 右转（支持按住平滑转向 & 点按快速换道）+ 刹车漂移
    const steerW = Math.max(58, Math.min(76 * u, width * 0.125));
    const brakeW = Math.max(50, Math.min(60 * u, width * 0.095));
    const lx = left + steerW / 2;
    const rx = left + steerW + gap + steerW / 2;
    const bx = left + steerW * 2 + gap * 2 + brakeW / 2;

    const drawSteer = (side, kx) => {
      const pressed = held === side || steerSide === side;
      const tint = pressed ? ink : '#ffffff';
      const cy = y + (pressed ? 2 * u : 0);
      if (target !== null && side * 4 === target) {
        hud.rect(kx, cy, steerW + 7 * u, btnH + 8 * u, '#3affa7', 15);
      }
      hud.face(kx, cy, steerW, btnH, pressed ? 'blue' : 'dark', pressed);
      hud.icon(side < 0 ? 'back' : 'arrow', kx + side * 14 * u, cy - u, 18 * u, tint);
      hud.text(side < 0 ? '左转' : '右转', kx - side * 12 * u, cy - u, 13.5, tint);
      hud.hit(kx, y, Math.max(steerW + 4, 48), Math.max(btnH + 14, 62), (id) => {
        if (run.waitingGate >= 0 && !run.pending) {
          run.choose(side);
          return;
        }
        steerPointers.set(id ?? -1, { side, startMs: performance.now(), startX: run.x });
        syncCombatInputs();
      });
    };
    drawSteer(-1, lx);
    drawSteer(1, rx);

    // 刹车/漂移充能键
    const brakePressed = brakePointers.size > 0 || run.braking;
    hud.face(bx, y + (brakePressed ? 2 * u : 0), brakeW, btnH, brakePressed ? 'red' : 'dark', brakePressed);
    hud.icon('brake', bx, y - 9 * u + (brakePressed ? 2 * u : 0), 15 * u, brakePressed ? '#ffffff' : '#ff9ca5');
    hud.text('刹车', bx, y + 10 * u + (brakePressed ? 2 * u : 0), 11.5, '#ffffff');
    hud.hit(bx, y, Math.max(brakeW, 48), Math.max(btnH + 12, 60), (id) => {
      brakePointers.add(id ?? -1);
      syncCombatInputs();
    });

    // 右侧拇指战斗区：导弹（双发追踪）+ 跳跃（手动液压越障）+ 氮气（按住/点按冲撞破障）
    const nitroW = Math.max(72, Math.min(88 * u, width * 0.14));
    const skillW = Math.max(54, Math.min(64 * u, width * 0.105));
    const rightLimit = right - 4 * u;
    const nitroX = rightLimit - nitroW / 2;
    const jumpX = nitroX - nitroW / 2 - gap - skillW / 2;
    const missileX = jumpX - skillW - gap;

    // 1. 导弹键
    const mReady = run.canFireMissiles;
    hud.face(missileX, y, skillW, btnH, mReady ? 'orange' : 'dark', false);
    if (!mReady) {
      const mFrac = 1 - run.missileCooldown / run.missileMaxCooldown;
      hud.bar(missileX, y + btnH / 2 - 7 * u, skillW - 12 * u, 5 * u, mFrac, ink, '#ff9a3c', 3);
    }
    hud.icon('missile', missileX, y - 10 * u, 16 * u, mReady ? ink : '#8da7c7');
    hud.text(
      mReady ? '导弹' : run.missileCooldown.toFixed(1) + 's',
      missileX,
      y + 8 * u,
      11.5,
      mReady ? ink : '#b6cae2',
      0,
      skillW - 8 * u,
    );
    hud.hit(missileX, y, Math.max(skillW, 48), Math.max(btnH + 12, 60), () => {
      if (run.fireMissiles()) app.vibrate();
    });

    // 2. 跳跃键
    const jReady = run.canManualJump;
    hud.face(jumpX, y, skillW, btnH, jReady ? 'green' : 'dark', false);
    if (!jReady) {
      const jFrac = 1 - run.jumpCooldown / run.jumpMaxCooldown;
      hud.bar(jumpX, y + btnH / 2 - 7 * u, skillW - 12 * u, 5 * u, jFrac, ink, '#56f59e', 3);
    }
    hud.icon('jump', jumpX, y - 10 * u, 16 * u, jReady ? ink : '#8da7c7');
    hud.text(
      jReady ? (run.hasSpringBoost ? '高跃' : '跳跃') : run.jumpCooldown.toFixed(1) + 's',
      jumpX,
      y + 8 * u,
      11.5,
      jReady ? ink : '#b6cae2',
      0,
      skillW - 8 * u,
    );
    hud.hit(jumpX, y, Math.max(skillW, 48), Math.max(btnH + 12, 60), () => {
      run.triggerJump();
    });

    // 3. 氮气加速撞盾键（按住持续，轻点也有 0.65s 冲刺反馈）
    const nActive = run.nitroActive;
    const nReady = run.nitro >= 6;
    const nStyle = nActive ? 'cyan' : nReady ? 'gold' : 'dark';
    hud.face(nitroX, y + (nActive ? 2 * u : 0), nitroW, btnH, nStyle, nActive);
    hud.icon('nitro', nitroX - 20 * u, y - 5 * u, 17 * u, nReady || nActive ? ink : '#8aa2bf');
    hud.text('氮气', nitroX + 12 * u, y - 5 * u, 14, nReady || nActive ? ink : '#b8cbe0');
    hud.bar(nitroX, y + 12 * u, nitroW - 16 * u, 6 * u, run.nitro / 100, ink, nActive ? '#ffffff' : '#1ef5ff', 3);
    hud.hit(nitroX, y, Math.max(nitroW + 4, 56), Math.max(btnH + 14, 62), (id) => {
      nitroPointers.add(id ?? -1);
      nitroTapUntil = clock + 0.65;
      syncCombatInputs();
    });

    // 中央特技高光键或精简状态胶囊（仅在左右双簇之间留白充裕时显示，绝不重叠）
    const centerLeft = bx + brakeW / 2 + 8 * u;
    const centerRight = missileX - skillW / 2 - 8 * u;
    const centerSpan = centerRight - centerLeft;
    const centerMid = (centerLeft + centerRight) / 2;
    if (run.canTrick || run.trickArmed) {
      const tw = Math.min(156 * u, Math.max(118 * u, centerSpan));
      const by = centerSpan >= 116 * u ? y : y - 58 * u;
      const tx = centerSpan >= 116 * u ? centerMid : mid;
      const armed = run.trickArmed;
      const fraction = armed ? run.trickProgress : (TRICK.close - run.offset) / (TRICK.close - TRICK.open);
      const label = armed
        ? fraction
          ? run.trickName + '中'
          : '准备' + run.trickName
        : '点按' + run.trickName + ' +' + run.trickPoints;
      hud.face(tx, by, tw, 44 * u, armed ? 'blue' : 'gold');
      hud.text(label, tx, by - 6 * u, 13.5, ink, 0, tw - 12 * u);
      hud.bar(tx, by + 9 * u, tw - 24 * u, 6 * u, fraction, ink, '#ffffff', 3);
      hud.hit(tx, by, tw + 4 * u, 48 * u, () => run.trick());
    } else if (centerSpan >= 112 * u) {
      const pw2 = Math.min(centerSpan - 4 * u, 148 * u);
      hud.badge(centerMid, y, pw2, 36 * u, '#fffef4', ink, 11);
      const line1 = run.nitroActive
        ? '氮气撞盾 · 无视红障'
        : run.takedowns || run.barriersSmashed
          ? `击毁 ${run.takedowns} · 破障 ${run.barriersSmashed}`
          : run.stage
            ? chapter(run.stage) + ' · ' + chassisNames[run.chassis]
            : '绿门 ' + run.boosts + '/6 · 按住氮气';
      hud.text(line1, centerMid, y, 11, ink, 0, pw2 - 10 * u);
    }
  }

  function drawTourMap() {
    const season = app.store.season;
    const stage = run.stage || stages[selectedStage];
    const { mx, my, sw, u } = drawSheet(296, 460);
    const w = sw - 30 * u;
    const world = worlds[stage.world];
    const first = stage.world * 8;
    const active = season.unlocked(stage.id);
    const topY = my - 118 * u;
    const x1 = mx - w / 2;
    const x2 = mx + w / 2;
    const nav = Math.min(64 * u, w * 0.22);
    const labelW = x2 - x1 - 2 * nav - 8 * u;

    const shift = (dir) => {
      const page = (stage.world + dir + worlds.length) % worlds.length;
      openTour(Math.floor(season.next / 8) === page ? season.next : page * 8);
    };
    hud.button('上一章', x1 + nav / 2, topY, nav, 34 * u, () => shift(-1), 'dark', 12.5);
    hud.button('下一章', x2 - nav / 2, topY, nav, 34 * u, () => shift(1), 'dark', 12.5);
    hud.text(`第 ${stage.world + 1} 章  ${world.name}`, mx, topY - 8 * u, 15.5, ink, 0, labelW);
    hud.text(`巡回赛  ★ ${season.total} / ${stages.length * 3}`, mx, topY + 9 * u, 11, world.ink, 0, labelW);

    const span = (w - 12 * u) / 4;
    const centre = my - 54 * u;
    hud.rect(mx, centre, w, 86 * u, world.ink, 14);
    hud.rect(mx, centre - 20 * u, 3 * span, 6 * u, world.color);
    hud.rect(mx + 1.5 * span, centre, 6 * u, 40 * u, world.color);
    hud.rect(mx, centre + 20 * u, 3 * span, 6 * u, world.color);
    for (let i = 0; i < 8; i++) {
      const id = first + i;
      const allowed = season.unlocked(id);
      const chosen = stage.id === id;
      const sx = mx + (i < 4 ? i - 1.5 : 5.5 - i) * span;
      const sy = centre + (i < 4 ? -20 : 20) * u;
      hud.rect(sx, sy, span - 8 * u, 33 * u, chosen ? sun : allowed ? '#ffffff' : '#304760', 9);
      hud.text('第' + (id + 1) + '关', sx, sy - 7 * u, 12.5, chosen || allowed ? ink : '#d3e0ed');
      hud.text(allowed ? starStr(season.stars[id]) : '未解锁', sx, sy + 7 * u, 10, chosen || allowed ? '#785119' : '#b1c0cb');
      hud.hit(sx, sy, span, 40 * u, () => openTour(id));
    }

    hud.text(stage.title + '  ·  ' + stage.goals[0], mx, my + 2 * u, 15.5, ink, 0, w);
    hud.text('加星  ' + stage.goals.slice(1).join('  ·  '), mx, my + 21 * u, 12, '#47627f', 0, w);

    chassisNames.forEach((name, i) => {
      const selected = season.chassis === i;
      const cx = mx + ((i - 1.5) * w) / 4;
      const cy = my + 50 * u;
      hud.rect(cx, cy, w / 4 - 4 * u, 31 * u, selected ? ink : '#d9e9f4', 8);
      hud.text(name + '底盘', cx, cy, 12.5, selected ? sun : ink);
      hud.hit(cx, cy, w / 4, 38 * u, () => {
        season.select(i);
        app.store.markChanged();
        if (!selected) openTour(stage.id);
      });
    });
    hud.text(chassisHints[season.chassis], mx, my + 79 * u, 12, '#385775', 0, w);

    const fy = my + 114 * u;
    const tabW = w * 0.155;
    const actions = [home, () => openPage('weekly'), () => openPage('endless'), () => openPage('closet')];
    actions.forEach((fn, i) => {
      const tx = mx - w / 2 + (i + 0.5) * tabW;
      hud.rect(tx, fy, tabW - 3 * u, 38 * u, i === 0 ? ink : '#b3eafe', 9);
      hud.text(['回首页', '周赛', '无尽', '收藏'][i], tx, fy, i === 0 ? 12 : 13.5, i === 0 ? '#ffffff' : ink, 0, tabW - 6 * u);
      hud.hit(tx, fy, tabW, 42 * u, fn);
    });
    hud.button(
      active ? '挑战第 ' + (stage.id + 1) + ' 关' : '去第 ' + (season.next + 1) + ' 关解锁',
      mx + w * 0.316,
      fy,
      w * 0.36,
      39 * u,
      () => (active ? raceWith(stage, 'tour') : openTour(season.next)),
      active ? 'gold' : 'blue',
      15.5,
    );
  }

  function drawEventPage(tab) {
    const season = app.store.season;
    const { mx, my, sw, u } = drawSheet(296, 450);
    const w = sw - 32 * u;
    const topY = my - 118 * u;
    const left = mx - w / 2;
    const span = w / 4;
    const tabs = ['tour', 'weekly', 'endless', 'closet'];
    tabs.forEach((pg, i) => {
      const tx = left + (i + 0.5) * span;
      const active = pg === tab;
      hud.rect(tx, topY, span - 3 * u, 33 * u, active ? ink : '#dae7f5', 9);
      hud.text(['选关', '周赛', '无尽', '收藏'][i], tx, topY, 14.5, active ? sun : ink);
      hud.hit(tx, topY, span, 38 * u, () => openPage(pg));
    });

    const footer = (label, fn, enabled = true) => {
      const fy = my + 114 * u;
      hud.button('回首页', mx - w * 0.34, fy, w * 0.31, 39 * u, home, 'dark', 14.5);
      if (enabled) hud.button(label, mx + w * 0.17, fy, w * 0.65, 39 * u, fn, 'gold', 15.5);
      else {
        hud.rect(mx + w * 0.17, fy, w * 0.65, 39 * u, '#dae6ef');
        hud.text(label, mx + w * 0.17, fy, 14.5, ink);
      }
    };

    if (tab === 'weekly') {
      season.refresh();
      const stage = cupStage(season.week);
      const board = season.board;
      hud.text('本周赛道 · ' + stage.title + ' · 标准底盘', mx, my - 82 * u, 15.5, ink, 0, w);
      hud.text(weeklyNote || '完赛自动生成幽灵车纪录 · 可反复冲榜', mx, my - 60 * u, 12, '#315679', 0, w);
      if (!board.length) {
        hud.rect(mx, my + 8 * u, w, 92 * u, '#d6edf5', 12);
        hud.icon('trophy', mx, my - 15 * u, 24 * u, ink);
        hud.text('本周首次有效完赛 +30 金币', mx, my + 12 * u, 15, ink);
        hud.text('冲线后自动录制本人幽灵车，下局即可同场对决', mx, my + 32 * u, 12, ink, 0, w - 12 * u);
      } else {
        const pages = Math.max(1, Math.ceil(board.length / 3));
        weeklyRow = Math.min(weeklyRow, pages - 1);
        board.slice(weeklyRow * 3, weeklyRow * 3 + 3).forEach((entry, i) => {
          const lineY = my + (-18 + i * 36) * u;
          const selected = entry.hash === weeklyOpponent;
          hud.rect(mx, lineY, w, 31 * u, selected ? ink : '#ffffff', 8);
          hud.text(
            `${selected ? '✓ ' : ''}${weeklyRow * 3 + i + 1}  本机最佳   ${entry.goal.score} 分   ${entry.goal.seconds.toFixed(2)} 秒`,
            mx,
            lineY,
            13,
            selected ? sun : ink,
            0,
            w - 14 * u,
          );
          hud.hit(mx, lineY, w, 34 * u, () => {
            weeklyOpponent = selected ? '' : entry.hash;
            weeklyNote = weeklyOpponent ? '已启用幽灵车同场竞速' : '已取消幽灵车';
          });
        });
      }
      footer(weeklyOpponent || season.cup ? '挑战幽灵车' : '开始周赛', () => launchEvent(false));
    } else if (tab === 'endless') {
      hud.text('无尽接力', mx, my - 80 * u, 20, ink);
      hud.rect(mx, my - 40 * u, w, 42 * u, ink);
      hud.text('最远纪录  ' + season.endless + ' 米', mx, my - 40 * u, 18.5, sun);
      hud.text('首棒  ' + worlds[legStage(0).world].name + ' · ' + legStage(0).title, mx, my - 2 * u, 14.5, ink);
      hud.text('连续冲线累加距离，损伤将带入下一棒', mx, my + 19 * u, 12.5, '#345676', 0, w);
      chassisNames.forEach((name, i) => {
        const cx = mx + ((i - 1.5) * w) / 4;
        const active = i === season.chassis;
        hud.rect(cx, my + 50 * u, w / 4 - 4 * u, 32 * u, active ? ink : '#dae6f3', 8);
        hud.text(name + '底盘', cx, my + 50 * u, 12.5, active ? sun : ink);
        hud.hit(cx, my + 50 * u, w / 4, 38 * u, () => {
          if (i === season.chassis) return;
          season.select(i);
          app.store.markChanged();
          openPage('endless');
        });
      });
      hud.text(chassisHints[season.chassis], mx, my + 80 * u, 12, '#345676');
      footer('开始接力', () => launchEvent(false));
    } else if (tab === 'closet') {
      const page = Math.floor(closetSkin / 8);
      const pages = Math.ceil(skins.length / 8);
      const step = (dir) => {
        closetSkin = ((page + dir + pages) % pages) * 8;
      };
      hud.button('上一页', mx - w / 2 + 30 * u, my - 78 * u, 60 * u, 32 * u, () => step(-1), 'dark', 12);
      hud.button('下一页', mx + w / 2 - 30 * u, my - 78 * u, 60 * u, 32 * u, () => step(1), 'dark', 12);
      hud.text(`车顶 ${season.skins.size}/32  ·  金币 ${season.coins}`, mx, my - 85 * u, 13.5, ink, 0, w - 128 * u);
      hud.text(`第 ${page + 1} / ${pages} 页`, mx, my - 70 * u, 11, '#365570');

      skins.slice(page * 8, page * 8 + 8).forEach(({ design }, i) => {
        const id = page * 8 + i;
        const cx = mx + (((i % 4) - 1.5) * w) / 4;
        const cy = my + (-31 + 54 * Math.floor(i / 4)) * u;
        const chosen = closetSkin === id;
        hud.rect(cx, cy, w / 4 - 4 * u, 49 * u, chosen ? ink : '#dbeaf4', 8);
        hud.rect(cx, cy - 7 * u, 46 * u, 28 * u, paints[+design[0]], 6);
        for (let j = 0; j < 15; j++) {
          const n = +design[j + 1];
          const px = cx + ((j % 5) - 2) * 8 * u;
          const py = cy + (Math.floor(j / 5) - 2) * 8 * u;
          hud.rect(px, py, 6 * u, 6 * u, ['rgba(0,0,0,0.14)', '#ffffff', sun, aqua][n], 1.5);
        }
        const equipped = app.store.workshop.build.design === design;
        hud.text(
          '款式 ' + (id + 1) + (equipped ? '·装车' : season.skins.has(id) ? ' ✓' : ''),
          cx,
          cy + 16 * u,
          10,
          chosen ? sun : ink,
          0,
          w / 4 - 8 * u,
        );
        hud.hit(cx, cy, w / 4, 52 * u, () => {
          closetSkin = id;
        });
      });

      const item = skins[closetSkin];
      const owned = season.skins.has(closetSkin);
      const equipped = app.store.workshop.build.design === item.design;
      const cost = owned ? 0 : item.price;
      hud.text(item.name + '   ·   ' + (owned ? '已收藏' : cost + ' 金币'), mx, my + 65 * u, 13.5, ink);
      hud.text(`车型图鉴 ${season.catalogue.size}/32  ·  车顶外观不影响性能`, mx, my + 82 * u, 11, '#365570');
      footer(
        equipped
          ? '已装车'
          : cost > season.coins
            ? `还差 ${cost - season.coins} 金币`
            : owned
              ? '装上车顶'
              : '兑换并装车',
        () => {
          if (!season.purchase(closetSkin)) return;
          app.store.workshop.save({ ...app.store.workshop.build, design: item.design }, true);
          app.store.markChanged();
          app.audio.playSfx('snap', 0.78);
          home();
        },
        !equipped && cost <= season.coins,
      );
    }
  }

  function drawDaily() {
    const workshop = app.store.workshop;
    const seed = getDailySeedChallenge();
    const seedCleared = app.store.blueprints.isDailySeedCleared(seed);
    const { mx, my, sw, u } = drawSheet(292, 440);
    const task = workshop.daily;
    hud.text('每日种子挑战 · ' + workshop.medals + ' 星', mx, my - 114 * u, 18.5, ink);
    hud.text(
      `${seed.seedCode} · ${seed.courseZh} · ${seedCleared ? '今日已通' : '+' + seed.bonusBricksReward + ' 破城积木'}`,
      mx,
      my - 89 * u,
      12,
      '#345676',
      0,
      sw - 24 * u,
    );
    hud.button(
      seedCleared ? '再刷今日种子赛道' : '挑战今日种子赛道',
      mx,
      my - 54 * u,
      sw * 0.82,
      36 * u,
      () => {
        workshop.save({ ...workshop.build, course: seed.course });
        app.store.markChanged();
        raceWith(freeRide(seed.stage), 'tour', 0, seed);
      },
      'gold',
      15,
    );
    hud.text('自由赛道 · 今日目标：' + (workshop.done ? '已完成' : task.title), mx, my - 20 * u, 12, ink, 0, sw - 24 * u);
    courses.forEach((course, i) => {
      const cy = my + (10 + i * 32) * u;
      hud.rect(mx, cy, sw * 0.88, 28 * u, workshop.build.course === i ? aqua : '#ffffff', 8);
      hud.text(course.name + '   ' + course.detail, mx, cy, 12, ink, 0, sw * 0.84);
      hud.hit(mx, cy, sw * 0.88, 32 * u, () => {
        workshop.save({ ...workshop.build, course: i });
        app.store.markChanged();
        home();
      });
    });
    hud.button('返回首页', mx, my + 114 * u, sw * 0.48, 34 * u, home, 'dark', 14);
  }

  function drawGarage() {
    const workshop = app.store.workshop;
    const bp = app.store.getBlueprintSummary();
    const { mx, my, sw, u } = drawSheet(296, 444);
    const w = sw - 32 * u;

    // 顶部双页签：车顶积木 / 战车蓝图 (5阶)
    const tabY = my - 120 * u;
    const tabW = w * 0.48;
    hud.rect(mx - w * 0.25, tabY, tabW, 30 * u, garageTab === 'studs' ? ink : '#dbeaf4', 9);
    hud.text('车顶积木', mx - w * 0.25, tabY, 13.5, garageTab === 'studs' ? sun : ink);
    hud.hit(mx - w * 0.25, tabY, tabW, 34 * u, () => { garageTab = 'studs'; });

    hud.rect(mx + w * 0.25, tabY, tabW, 30 * u, garageTab === 'blueprints' ? ink : '#dbeaf4', 9);
    hud.text(`战车蓝图 ${bp.unlocked.length}/${BLUEPRINT_MILESTONES.length}`, mx + w * 0.25, tabY, 13.5, garageTab === 'blueprints' ? sun : ink);
    hud.hit(mx + w * 0.25, tabY, tabW, 34 * u, () => { garageTab = 'blueprints'; });

    if (garageTab === 'blueprints') {
      const headerText = bp.next
        ? `累计破城 ${bp.destroyedBricks} 积木 · 再破 ${bp.bricksRemaining} 解锁「${bp.next.zhName}」`
        : `全部 5 款战车蓝图已解锁！累计破城 ${bp.destroyedBricks} 积木`;
      hud.text(headerText, mx, my - 90 * u, 11.5, '#345676', 0, w);
      hud.bar(mx, my - 72 * u, w, 10 * u, bp.progressPct / 100, ink, '#15d17d', 5);

      BLUEPRINT_MILESTONES.forEach((m, idx) => {
        const ry = my + (-44 + idx * 32) * u;
        const unlocked = isMilestoneUnlocked(m, bp.destroyedBricks, bp.stars);
        const equipped = workshop.build.design === m.design;
        hud.rect(mx, ry, w, 28 * u, equipped ? '#c2f9de' : unlocked ? '#ffffff' : '#dce5ee', 8);
        hud.text(
          `${m.tier}. ${m.zhName}`,
          mx - w * 0.28,
          ry,
          12,
          unlocked ? ink : '#637892',
          0,
          w * 0.4,
        );
        hud.text(
          unlocked ? m.zhDesc : `需 ${m.bricksRequired} 积木或 ${m.starsRequired} 星`,
          mx + w * 0.08,
          ry,
          10.5,
          '#45617d',
          0,
          w * 0.36,
        );
        const btnX = mx + w * 0.39;
        hud.rect(btnX, ry, w * 0.2, 22 * u, equipped ? '#06824d' : unlocked ? sun : '#b8c8d8', 6);
        hud.text(equipped ? '已装备' : unlocked ? '装备' : '未解锁', btnX, ry, 10.5, equipped ? '#ffffff' : ink);
        if (unlocked && !equipped) {
          hud.hit(mx, ry, w, 30 * u, () => {
            app.store.equipBlueprint(m);
            draft = m.design;
            app.audio.playSfx('nitro', 0.76);
            app.vibrate();
            home();
          });
        }
      });

      hud.button('返回首页', mx, my + 120 * u, sw * 0.46, 34 * u, home, 'dark', 14);
      return;
    }

    const cell = (label, ox, oy, cw, callback, bg = '#ffffff') => {
      hud.rect(mx + ox * u, my + oy * u, cw * u, 25 * u, bg, 6);
      hud.text(label, mx + ox * u, my + oy * u, 12.5, ink);
      hud.hit(mx + ox * u, my + oy * u, cw * u, 29 * u, callback);
    };
    paints.forEach((col, i) => {
      cell(
        +draft[0] === i ? '✓' : '',
        (i - 1.5) * 68,
        -86,
        62,
        () => {
          draft = i + draft.slice(1);
          app.audio.playSfx('snap', 0.72);
        },
        col,
      );
    });
    for (let j = 0; j < 15; j++) {
      const slot = j + 1;
      const v = +draft[slot];
      const isRocketSlot = slot === BOOSTER_SLOT_INDEX;
      cell(
        isRocketSlot && v === 3 ? '火箭' : v ? String(v) : isRocketSlot ? '槽' : '+',
        ((j % 5) - 2) * 54,
        -53 + Math.floor(j / 5) * 29,
        49,
        () => {
          draft = stack(draft, slot);
          app.audio.playSfx('snap', 0.72);
        },
        isRocketSlot && v === 3 ? '#ff9410' : ['#c7d8f2', paints[+draft[0]], '#ffffff', sun][v],
      );
    }
    patterns.forEach((pat, i) => {
      cell(['清空', '皇冠', '双角', '飞鸟'][i], (i - 1.5) * 68, 36, 62, () => {
        draft = draft[0] + pat.slice(1);
        app.audio.playSfx('snap', 0.72);
      });
    });
    const boosterOn = hasBoosterMounted(draft);
    cell(
      boosterOn ? '火箭已就位' : '一键装火箭槽',
      0,
      68,
      154,
      () => {
        draft = attachBoosterToDesign(draft);
        app.audio.playSfx('nitro', 0.72);
      },
      boosterOn ? '#6bffb3' : '#ffab54',
    );
    hud.button('取消', mx - sw * 0.22, my + 114 * u, sw * 0.38, 35 * u, home, 'dark', 14);
    hud.button(
      '保存并装车',
      mx + sw * 0.22,
      my + 114 * u,
      sw * 0.46,
      35 * u,
      () => {
        workshop.save({ ...workshop.build, design: draft }, true);
        if (hasBoosterMounted(draft)) app.store.blueprints.markBoosterMounted(true);
        app.store.markChanged();
        app.audio.playSfx('snap', 0.8);
        home();
      },
      'gold',
      14,
    );
  }

  function drawBook() {
    const records = currentRecords();
    const { mx, my, sw, u } = drawSheet(284, 440);
    const visited = records.playedRoutes;
    const best = records.best;
    hud.text(`路线图鉴  ${visited.length}/8`, mx, my - 114 * u, 20, ink);
    hud.text(
      best ? `最佳 ${best.score} 分 · ${equipment(best.route, true)}` : '三次装配，开出八条专属赛车路线',
      mx,
      my - 86 * u,
      13,
      '#466181',
    );
    const width = (sw - 42 * u) / 2;
    routes.forEach((route, i) => {
      const rx = mx + ((i % 2) - 0.5) * (width + 8 * u);
      const ry = my + (-56 + 31 * Math.floor(i / 2)) * u;
      const done = visited.includes(route);
      hud.rect(rx, ry, width, 26 * u, done ? '#ffffff' : '#e2e9ef', 8);
      for (let j = 0; j < 3; j++) {
        const x0 = rx - width / 2 + (15 + j * 23) * u;
        hud.rect(x0, ry, 20 * u, 20 * u, route[j] === 'S' ? sun : aqua, 6);
        hud.text(moduleAt(j, route[j], true).tag, x0, ry, 12, ink);
      }
      hud.text(done ? carName(route) : '待探索', rx + 32 * u, ry, 12, done ? ink : '#617391', 0, width - 78 * u);
    });
    hud.button('开始飞驰', mx - sw * 0.22, my + 102 * u, sw * 0.4, 38 * u, () => raceWith(undefined), 'blue', 15);
    hud.button('返回首页', mx + sw * 0.22, my + 102 * u, sw * 0.4, 38 * u, home, 'gold', 15);
  }

  function drawPause() {
    const { mx, my, sw, u } = drawSheet(258, 404);
    hud.checkers(mx - 74 * u, my - 94 * u, 19 * u);
    hud.text('休息一下', mx + 14 * u, my - 94 * u, 26, ink);
    hud.text(
      mode === 'weekly'
        ? '周赛 · 标准底盘 · 得分优先'
        : mode === 'endless'
          ? '无尽接力 · 从头重开会重置距离'
          : run.stage
            ? chapter(run.stage) + ' ' + run.stage.title + ' · ' + run.stage.goals[0]
            : '按住左右自由转向，按住氮气开启撞盾碾碎红障！',
      mx,
      my - 56 * u,
      13,
      '#466181',
      0,
      sw - 26 * u,
    );
    hud.text(
      run.stage && mode === 'tour'
        ? '加星目标  ' + run.stage.goals.slice(1).join(' · ')
        : '导弹轰击对手 +15 金砖 · 跳跃越障 +氮气 · 刹车漂移充能',
      mx,
      my - 34 * u,
      12,
      '#466181',
      0,
      sw - 26 * u,
    );
    hud.button('继续比赛', mx, my + 8 * u, sw - 64 * u, 42 * u, () => change('race'), 'gold', 17, 'arrow');
    hud.button(mode === 'endless' ? '从头重开' : '重新出发', mx, my + 58 * u, sw - 64 * u, 38 * u, startCurrent, 'dark', 15.5);
    const dx = run.stage ? 68 * u : 0;
    if (run.stage) {
      hud.button(
        mode === 'weekly' ? '周赛榜' : mode === 'endless' ? '接力设置' : '返回选关',
        mx - dx,
        my + 103 * u,
        124 * u,
        34 * u,
        () => (mode ? openPage(mode) : openTour(app.store.season.next)),
        'dark',
        13.5,
      );
    }
    hud.button('返回首页', mx + dx, my + 103 * u, 124 * u, 34 * u, home, 'dark', 13.5);
  }

  function drawResult() {
    if (mode === 'weekly' || mode === 'endless') {
      const season = app.store.season;
      const { mx: x, my: y, sw, u } = drawSheet(282, 420);
      const w = sw - 32 * u;
      const weekly = mode === 'weekly';
      const win = !!award?.stars;
      const title = weekly ? '周赛' : '接力第 ' + (leg + 1) + ' 棒';
      hud.text(title + (win ? ' · 顺利冲线' : ' · 车身散架了'), x, y - 106 * u, 19, ink);
      hud.rect(x, y - 56 * u, w, 48 * u, ink);
      hud.text(weekly ? run.score + ' 分' : '累计 ' + Math.floor(leg * LENGTH + run.d) + ' 米', x, y - 56 * u, 23, sun);
      const best = weekly ? season.board.find((e) => e.owner === 0)?.goal.score : 0;
      hud.text(
        weekly ? (best ? '本周最佳 ' + best + ' 分' : '本周尚无有效纪录') : `最远 ${season.endless} 米 · 损伤 ${run.hits}/3`,
        x,
        y - 12 * u,
        14.5,
        ink,
      );
      hud.text(`用时 ${run.time.toFixed(2)} 秒 · 绿门 ${run.boosts}/6 · 金砖 ${run.bricks}`, x, y + 11 * u, 12.5, '#365570');
      hud.text(
        award && win ? `经验 +${award.xp}   金币 +${award.coins + award.bonus}` : '看绿门提示，提前按下对应方向',
        x,
        y + 34 * u,
        13.5,
        ink,
      );
      hud.button(weekly ? '周赛榜' : '接力设置', x - w * 0.25, y + 72 * u, w * 0.44, 38 * u, () => openPage(mode), 'dark', 14);
      hud.button(
        weekly ? '再战一局' : win ? '下一棒' : '重新接力',
        x + w * 0.25,
        y + 72 * u,
        w * 0.48,
        38 * u,
        () => launchEvent(!weekly && win),
        'gold',
        15,
      );
      const canReplay = replay.ready;
      const off = canReplay ? w * 0.24 : 0;
      hud.text('返回首页', x - off, y + 114 * u, 14, ink);
      hud.hit(x - off, y + 114 * u, w * 0.44, 34 * u, home);
      if (canReplay) {
        hud.text('终点回放', x + off, y + 114 * u, 14, ink);
        hud.hit(x + off, y + 114 * u, w * 0.44, 34 * u, playReplay);
      }
      return;
    }

    if (run.stage) {
      const s = run.stage;
      const season = app.store.season;
      const { mx, my, sw, u } = drawSheet(290, 424);
      const w = sw - 32 * u;
      const earned = award?.stars ?? 0;
      const next = earned > 0 && season.unlocked(s.id + 1);
      const caption = earned ? (next ? '挑战成功' : '巡回赛通关') : run.tourFailure || (run.crashed ? '车身散架了' : '主目标未达成');
      const world = worlds[s.world];
      hud.rect(mx, my - 116 * u, w, 29 * u, world.ink);
      hud.text(`${chapter(s)}  ${s.title}  ·  ${caption}`, mx, my - 116 * u, 15.5, '#ffffff', 0, w - 12 * u);
      hud.text(starStr(earned), mx - w * 0.24, my - 80 * u, 24, '#9d5904');
      hud.text(run.score + ' 分', mx + w * 0.23, my - 80 * u, 21, ink);
      s.goals.forEach((name, i) => {
        const met = !!earned && goalMet(s, run, i);
        const gy = my + (-44 + 29 * i) * u;
        hud.rect(mx, gy, w, 25 * u, met ? '#c0f8dd' : '#e1eaf2', 8);
        hud.text((i === 0 ? '主目标  ' : '加星  ') + name, mx - w * 0.17, gy, 12.5, ink, 0, w * 0.62);
        hud.text(goalProgress(s, run, i), mx + w * 0.32, gy, 12.5, met ? '#006246' : '#873625', 0, w * 0.34);
      });
      hud.text(
        earned && award
          ? `经验 +${award.xp}   金币 +${award.coins + award.bonus}   累计 ★ ${season.total}`
          : '推荐路线  ' + s.tips.join(' · '),
        mx,
        my + 45 * u,
        12.5,
        ink,
        0,
        w,
      );
      const bw = w * (next ? 0.31 : 0.47);
      const rowY = my + 84 * u;
      hud.button('选关', mx - w * (next ? 0.33 : 0.25), rowY, bw, 39 * u, () => openTour(s.id), 'dark', 15);
      hud.button('重试', mx + (next ? 0 : w * 0.25), rowY, bw, 39 * u, () => raceWith(s, 'tour'), next ? 'blue' : 'gold', 15);
      if (next) hud.button('下一关', mx + w * 0.33, rowY, bw, 39 * u, () => raceWith(stages[s.id + 1], 'tour'), 'gold', 15);
      const off = replay.ready ? w * 0.24 : 0;
      hud.text('返回首页', mx - off, my + 122 * u, 13.5, ink);
      hud.hit(mx - off, my + 122 * u, w * 0.44, 34 * u, home);
      if (replay.ready) {
        hud.text('终点回放', mx + off, my + 122 * u, 13.5, ink);
        hud.hit(mx + off, my + 122 * u, w * 0.44, 34 * u, playReplay);
      }
      return;
    }

    // 自由飞驰结算（含 4 车名次、慢动作破城积木、战斗统计与蓝图进度）
    const { mx, my, sw, u } = drawSheet(294, 448);
    const records = currentRecords();
    const bp = app.store.getBlueprintSummary();
    const win = run.finished && !run.crashed;
    const caption = !win ? '车身散架了' : newlyUnlockedBp ? `新蓝图：${newlyUnlockedBp.zhName}！` : newBest ? '刷新个人最佳！' : '城堡击破 · 冲线！';
    hud.rect(mx, my - 120 * u, 226 * u, 28 * u, newlyUnlockedBp ? '#06824d' : ink);
    hud.icon(win ? 'trophy' : 'flag', mx - 90 * u, my - 120 * u, 18 * u, sun);
    hud.text(caption, mx + 8 * u, my - 120 * u, 14.5, sun, 0, 182 * u);
    hud.text(
      Math.round(run.score * (1 - Math.pow(1 - Math.min(1, age / 0.5), 3))) + ' 分',
      mx,
      my - 86 * u,
      28,
      ink,
    );
    hud.rect(mx, my - 42 * u, sw - 34 * u, 44 * u, '#ffffff', 10);
    const cols = [
      [win ? run.time.toFixed(2) + ' s' : Math.floor(run.d) + ' m', win ? '用时' : '距离'],
      [String(run.bricks), '金砖'],
      [`第${run.raceRank}/4`, '名次'],
      [win && lastDemolished ? String(lastDemolished) : '×' + run.maxStreak, win && lastDemolished ? '破城积木' : '最高连收'],
    ];
    cols.forEach(([value, label], i) => {
      const cx = mx + ((i - 1.5) * (sw - 34 * u)) / 4;
      hud.text(value, cx, my - 49 * u, 15.5, ink);
      hud.text(label, cx, my - 32 * u, 10.5, '#51617c');
    });
    const combatLine =
      run.takedowns || run.barriersSmashed || run.nearMisses
        ? `击毁对手 ${run.takedowns} · 冲撞破障 ${run.barriersSmashed} · 擦身 ${run.nearMisses}`
        : (win ? carName(run.route) + ' · ' : '') + (equipment(run.route) || '尚未装配');
    hud.text(combatLine, mx, my - 6 * u, 12.5, ink, 0, sw - 24 * u);
    const bpLine = bp.next
      ? `蓝图 ${bp.unlocked.length}/${BLUEPRINT_MILESTONES.length} · 下款「${bp.next.zhName}」${bp.progressPct}%`
      : `全部 5 款战车蓝图已解锁 · 累计破城 ${bp.destroyedBricks}`;
    hud.text(bpLine, mx, my + 14 * u, 11.5, '#066d52', 0, sw - 24 * u);
    hud.bar(mx, my + 29 * u, sw - 60 * u, 8 * u, bp.progressPct / 100, ink, '#15d17d', 4);
    const diff = previous ? run.score - previous.score : 0;
    const nextR = nextRoute(records.playedRoutes, run.route);
    hud.text(
      !win
        ? '按住氮气直接碾碎红障，或用导弹/跳跃越障！'
        : (earnedDaily ? '★ 每日挑战完成！ ' : '') + `探索路线 ${records.playedRoutes.length}/8` + (previous ? ` · 比上局 ${diff >= 0 ? '+' : ''}${diff} 分` : nextR ? ` · 下次试 ${routeText(nextR)}` : ''),
      mx,
      my + 47 * u,
      11,
      '#466181',
      0,
      sw - 20 * u,
    );
    if (replay.ready) {
      hud.button('终点回放', mx - sw * 0.24, my + 82 * u, sw * 0.4, 38 * u, playReplay, 'dark', 14.5);
      hud.button('再来一局', mx + sw * 0.22, my + 82 * u, sw * 0.48, 38 * u, startCurrent, 'gold', 15.5, 'arrow');
    } else {
      hud.button('再来一局', mx, my + 82 * u, sw - 64 * u, 38 * u, startCurrent, 'gold', 17, 'arrow');
    }
    const advance = win && !!run.build;
    hud.text('返回首页', mx - (advance ? 72 : 0) * u, my + 120 * u, 14, ink);
    hud.hit(mx - (advance ? 72 : 0) * u, my + 120 * u, 108 * u, 34 * u, home);
    if (advance) {
      hud.text('下一赛道', mx + 72 * u, my + 120 * u, 14, ink);
      hud.hit(mx + 72 * u, my + 120 * u, 108 * u, 34 * u, () => {
        app.store.workshop.save({ ...app.store.workshop.build, course: (run.build.course + 1) % 3 });
        app.store.markChanged();
        home();
        raceWith(undefined);
      });
    }
  }

  return {
    mount(hostApp) {
      app = hostApp;
      renderer = new RallyStageRenderer();
      hud = null;
      selectedStage = app.store.season.next;
      week = app.store.season.week;
      clock = 0;
      age = 0;
      angle = 0;
      pickup = 0;
      notice = '';
      noticeUntil = 0;
      turn = null;
      activePointers.clear();
      computeView();
      home();
    },

    unmount() {
      turn = null;
      drive.cancel();
      resetCombatInputs();
      activePointers.clear();
      renderer = null;
      hud = null;
      app = null;
    },

    onLayout() {
      turn = null;
      drive.cancel();
      resetCombatInputs();
      computeView();
    },

    cancelPress() {
      turn = null;
      drive.cancel();
      resetCombatInputs();
      activePointers.clear();
    },

    update(dt) {
      clock += dt;
      age += dt;
      // v4.0.0 Slow-mo Castle Smash time dilation (~0.55s dip down to 0.24x)
      const finale = run && (state === 'race' || state === 'ending') ? evaluateSmashFinale(run, false) : null;
      const simDt = finale?.active ? dt * finale.timeScale : dt;

      if (state === 'replay') {
        const f = replay.advance(dt);
        sample = f.sample;
        if (f.hit) renderer.effect('hit');
        if (f.smash) {
          renderer.effect('smash');
          app.audio.playSfx('smash', 0.85);
        }
        if (f.done) stopReplay();
      } else if (state === 'race' && run) {
        syncCombatInputs();
        const held = drive.held(run);
        if (held && !run.build) run.steer(run.x + held * 2.2);
        pickup = Math.max(0, pickup - dt);
        run.advance(simDt);
        replay.capture(run);
        weeklyTrial?.record(run);
        if (run.over) change('ending');
      } else if (state === 'ending' && run) {
        if (run.smashed) run.smashAge += simDt;
        const holdDuration = run.finished ? (run.smashed ? CASTLE_ENDING_DURATION : 0.62) : 0.78;
        if (age >= holdDuration) {
          const season = app.store.season;
          const records = currentRecords();
          const baseDemolished = computeDemolishedBricks(run);
          lastDemolished = baseDemolished + run.barriersSmashed * 4 + run.takedowns * 8;
          if (dailySeedActive) {
            app.store.blueprints.recordDailySeedRun(dailySeedActive, run.score, run.finished && !run.crashed);
          }
          if (run.stage && mode) {
            season.refresh();
            weeklyTrial?.finish(run);
            award = dailySeedActive
              ? { stars: run.finished && !run.crashed ? 3 : 0, coins: 20, xp: 30, bonus: 15 }
              : season.settle(run, mode, weeklyTrial?.exportReplay(), leg * LENGTH, week);
          } else {
            if (!run.finished) records.crash(run.d, run.time);
            earnedDaily =
              !!run.build &&
              run.finished &&
              app.store.workshop.complete(run.build.course, run.bricks, run.boosts, run.hits);
            previous = records.last;
            newBest = run.finished && !run.crashed && records.finish(run.result).newBest;
          }
          const unlocked = lastDemolished > 0 ? app.store.recordDemolition(lastDemolished) : [];
          newlyUnlockedBp = unlocked.length ? unlocked[unlocked.length - 1] : null;
          app.store.markChanged();
          if (run.stage ? award?.stars : run.finished) {
            renderer.effect('finish');
            app.audio.playSfx('victory', 0.82);
          }
          change('result');
        }
      } else if (state === 'result' && run?.smashed) {
        run.smashAge += dt;
      }
      return true;
    },

    onPointer(type, p, e) {
      if (!app || !hud) return;
      const id = e.pointerId ?? -1;
      if (type === 'pointerdown') {
        // 严格遵守详情安全区：位于避让区或系统边缘热区起手的触点不截获
        if (!app.isPointInteractive(p)) return;
        activePointers.add(id);
        const prevState = state;
        if (hud.tap(p.x, p.y, id)) {
          if (state === 'race' && run.waitingGate >= 0 && !run.pending) drive.cancel();
          if (prevState !== 'race') app.audio.playSfx('click', 0.65);
          app.invalidate();
          if (prevState !== 'race' || state !== prevState) return;
        } else if (state === 'race') {
          drive.begin(run, id, p.x, null);
        } else if (state === 'lobby') {
          turn = { x: p.x, last: p.x, id, moved: false };
        }
        return;
      }
      if (!activePointers.has(id)) return;
      if (type === 'pointermove') {
        if (state === 'race') {
          if (nitroPointers.has(id) || brakePointers.has(id) || steerPointers.has(id)) return;
          drive.move(run, id, p.x, view.w, true);
        } else if (turn && turn.id === id) {
          if (Math.abs(p.x - turn.x) > 5) turn.moved = true;
          if (turn.moved) {
            angle += (turn.last - p.x) * 0.014;
            turn.last = p.x;
          }
        }
        return;
      }
      activePointers.delete(id);
      if (turn?.id === id) turn = null;
      if (state === 'race') {
        const hadNitro = nitroPointers.delete(id);
        const hadBrake = brakePointers.delete(id);
        const sp = steerPointers.get(id);
        if (sp) {
          steerPointers.delete(id);
          const next = activeSteerSide();
          run.setSteerAxis(next);
          if (next === 0 && performance.now() - sp.startMs < 140 && run.waitingGate < 0) {
            const curLane = Math.round(clamp(sp.startX / 4, -1, 1));
            const nextLane = clamp(curLane + sp.side, -1, 1);
            run.tapLane(nextLane);
          }
        }
        if (hadNitro || hadBrake || sp) {
          syncCombatInputs();
          return;
        }
        if (type === 'pointerup') drive.end(run, id, view.w);
        else drive.cancel(id);
      } else {
        drive.cancel(id);
      }
    },

    render(ctx) {
      if (!app || !renderer || !run) return;
      if (!hud || hud.c !== ctx) {
        hud = new RallyPaint(ctx);
        computeView();
      }
      hud.font = app.font;
      hud.buttons.length = 0;

      const isLobbyBg =
        state === 'lobby' ||
        state === 'tour' ||
        state === 'weekly' ||
        state === 'endless' ||
        state === 'closet' ||
        state === 'book' ||
        state === 'daily' ||
        state === 'garage';

      const shown = sample ?? run;
      const rival = state === 'race' && duel ? duel.replay(run.time) : null;

      app.applyLogicalTransform(ctx);
      renderer.render(
        ctx,
        app.w,
        app.h,
        shown,
        isLobbyBg,
        app.store.previewPart,
        angle,
        0.016,
        app.font,
        rival,
        false,
      );

      switch (state) {
        case 'lobby':
          drawLobby();
          break;
        case 'tour':
          drawTourMap();
          break;
        case 'weekly':
        case 'endless':
        case 'closet':
          drawEventPage(state);
          break;
        case 'daily':
          drawDaily();
          break;
        case 'garage':
          drawGarage();
          break;
        case 'book':
          drawBook();
          break;
        case 'race':
        case 'ending':
          drawRace(rival);
          break;
        case 'paused':
          drawPause();
          break;
        case 'result':
          drawResult();
          break;
        case 'replay': {
          const { left, toolsRight, top } = view;
          const u = hud.u;
          const w = Math.min(150 * u, toolsRight - left - 80 * u);
          hud.badge(left + w / 2, top + 18 * u, w, 34 * u);
          hud.text('终点冲刺 · 回放', left + w / 2, top + 18 * u, 13.5, '#ffffff', 0, w - 10 * u);
          hud.button('跳过', toolsRight - 36 * u, top + 18 * u, 72 * u, 36 * u, stopReplay, 'dark', 14.5);
          break;
        }
      }
    },
  };
}
