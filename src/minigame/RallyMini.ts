import { Workshop, equipment } from '../rally/Workshop';
import { challengeHash, parseChallenge, RallyRecords, RallyResult } from '../rally/RallyRecords';
import { RallyRun, RunEvent, Part, LENGTH } from '../rally/RallyRun';
import { RaceTouch } from '../rally/RaceTouch';
import { RallyHud } from './RallyHud';
import { audioManager as sound } from '../audio/AudioManager';
import { SaveManager, saveManager } from '../systems/SaveManager';
import { readChallengeInput } from '../rally/RallyBook';
import { ink, sun } from './RallyPaint';
import { MiniCampaign } from './MiniCampaign';
import { NativeSurface, RallyScene } from '../rally/RallyScene';
import { RallyFallback } from './RallyFallback';
import {
  TourSeason,
  cupStage,
  legStage,
  readCup,
  skins,
  type TourMode,
  type Payout,
} from '../rally/TourSeason';
import { freeRide, stages, type TourStage } from '../rally/TourStages';
import { FinishReplay } from '../rally/FinishReplay';
import { TimeTrial } from '../rally/TimeTrial';
import { MiniTour } from './MiniTour';
import { MiniEvents, type EventPage } from './MiniEvents';

type Info = {
  windowWidth?: number;
  windowHeight?: number;
  screenWidth?: number;
  screenHeight?: number;
  pixelRatio?: number;
  safeArea?: { left: number; top: number; right: number; bottom: number };
};
type Point = {
  identifier?: number;
  clientX?: number;
  clientY?: number;
  x?: number;
  y?: number;
  pageX?: number;
  pageY?: number;
};
type TouchEvent = { touches?: Point[]; changedTouches?: Point[] };
type Query = { rally?: string; cup?: string };
interface Host {
  createCanvas(): HTMLCanvasElement;
  createImage?(): HTMLImageElement;
  createOffscreenCanvas?(params: { type: 'webgl'; width: number; height: number }): HTMLCanvasElement;
  getWindowInfo?(): Info;
  getSystemInfoSync?(): Info;
  onWindowResize?(fn: (event: Info & { size?: Info }) => void): void;
  onTouchStart(fn: (event: TouchEvent) => void): void;
  onTouchMove(fn: (event: TouchEvent) => void): void;
  onTouchEnd(fn: (event?: TouchEvent) => void): void;
  onTouchCancel?(fn: (event?: TouchEvent) => void): void;
  onHide?(fn: () => void): void;
  onShow?(fn: (e?: { query?: Query }) => void): void;
  createInnerAudioContext?(): { src: string; loop: boolean; volume: number; play(): void; pause(): void };
  createWebAudioContext?(): AudioContext;
  getMenuButtonBoundingClientRect?(): { left: number; bottom: number };
  shareAppMessage?(opts: { title: string; imageUrl: string; query: string; fail: () => void }): void;
  getLaunchOptionsSync?(): { query?: Query };
  showToast?(options: { title: string; icon: 'none' }): void;
  getClipboardData?(options: { success: (result: { data: string }) => void; fail: () => void }): void;
  setClipboardData?(options: { data: string; fail: () => void }): void;
}
interface Platform {
  sdk: Host;
  getStorage(key: string): string | null;
  setStorage(key: string, value: string): void;
  vibrateShort(): void;
}
type Screen =
  | EventPage
  | 'replay'
  | 'stats'
  | 'garage'
  | 'daily'
  | 'ending'
  | 'lobby'
  | 'race'
  | 'paused'
  | 'result'
  | 'settings'
  | 'book'
  | 'campaign';

// The very first createCanvas() owns the screen. Keep that canvas in 2D mode for
// native text and touch controls, and composite the original Three.js scene below it.
function makeScene(api: Host, screen: HTMLCanvasElement, w: number, h: number, ratio: number) {
  try {
    // Some SDKs expose only WebGL 1 on createOffscreenCanvas, but WebGL 2 on
    // the second createCanvas. A failed probe must not bind the display canvas.
    const probe = (canvas: HTMLCanvasElement) => {
      if (canvas === screen) return;
      const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
      if (gl && typeof gl.createVertexArray === 'function') return { canvas, gl };
    };
    let target;
    if (api.createOffscreenCanvas) {
      try {
        target = probe(api.createOffscreenCanvas({ type: 'webgl', width: w, height: h }));
      } catch {
        /* try the platform's default canvas below */
      }
    }
    target ??= probe(api.createCanvas());
    if (!target) return;
    const { canvas, gl } = target;
    // Native canvas implementations may lack DOM context-loss listeners.
    canvas.addEventListener ??= () => {};
    canvas.removeEventListener ??= () => {};
    const surface: NativeSurface = {
      canvas,
      gl,
      clientWidth: w,
      clientHeight: h,
      pixelRatio: ratio,
      createCanvas: () => api.createCanvas(),
    };
    return { surface, scene: new RallyScene(surface) };
  } catch (err) {
    console.warn('Offscreen WebGL2 unavailable, using Canvas 2D', err);
    return;
  }
}

export function startMiniRally(pm: Platform) {
  const api = pm.sdk;
  if (!api?.createCanvas || !api.onTouchStart) throw new Error('Missing mini-game canvas or touch API');
  const canvas = api.createCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Missing mini-game 2D context');
  const c = ctx;
  const store = {
    getItem: (key: string) => pm.getStorage(key),
    setItem: (key: string, value: string) => pm.setStorage(key, value),
  };
  const workshop = new Workshop(store);
  const season = new TourSeason(store);
  let award: Payout | null = null;
  let mode: TourMode | undefined;
  let leg = 0,
    week = season.week,
    selectedStage = season.next;
  let weeklyTrial: TimeTrial | undefined;
  let duel: ReturnType<typeof readCup> = null;
  let replay = new FinishReplay();
  let sample: RallyRun | undefined;
  let pasteRequest = 0;
  const save = new SaveManager(store);
  // RallyScene reads quality and shake from the shared profile on every draw.
  saveManager.profile = save.profile;
  const settings = save.profile.settings;
  let state: Screen = 'lobby';
  let run = new RallyRun();
  let w = 0,
    h = 0,
    ratio = 1,
    unit = 1;
  let scene3d: ReturnType<typeof makeScene>;
  let fallback: RallyFallback | undefined;
  let campaign: MiniCampaign | undefined;
  let bgm: ReturnType<NonNullable<Host['createInnerAudioContext']>> | undefined;
  let muted = pm.getStorage('rally_mute') === '1',
    audioReady = false;
  let visible = true,
    scheduled = false,
    last: number | undefined;
  let frameGeneration = 0;
  let turn: { x: number; last: number; id: number; moved: boolean } | undefined;
  const drive = new RaceTouch();
  const fingers = new Set<number>();
  let newBest = false,
    previous: RallyResult | null = null;
  let clock = 0,
    age = 0,
    angle = 0,
    notice = '',
    noticeAt = 0,
    noticeUntil = 0,
    pickup = 0;
  let preview: Part = 'wide';
  let challenge: RallyResult | null = null;
  let launchCup = '';
  try {
    const query = api.getLaunchOptionsSync?.()?.query;
    if (query?.rally) challenge = parseChallenge('rally=' + query.rally);
    else if (typeof query?.cup === 'string') launchCup = query.cup;
  } catch {
    /* no launch parameters */
  }
  function currentBuild() {
    return challenge ? (challenge.build ?? null) : workshop.build;
  }
  let records = new RallyRecords('manual', store, currentBuild()?.course);
  run = new RallyRun(undefined, false, currentBuild());
  const hud = new RallyHud(c, records, workshop, {
    tour: () => (mode ? openPage(mode) : openTour(season.next)),
    replay: playReplay,
    garage() {
      hud.draft = workshop.build.design;
      change('garage');
    },
    daily() {
      workshop.refresh();
      change('daily');
    },
    map(course, race) {
      workshop.save({ ...workshop.build, course });
      home();
      if (race) start();
    },
    save(design) {
      workshop.save({ ...workshop.build, design }, true);
      home();
    },
    changePart(part) {
      if (preview === part) return;
      preview = part;
      scene3d?.scene.preview(part);
      fallback?.effect(part);
      fx(() => sound.playGarageSnap());
    },
    settings: () => change('settings'),
    showBook: () => change('book'),
    stats: () => change('stats'),
    start,
    pause,
    home,
    steer(side, id, x, pad) {
      drive.begin(run, id, x, side, pad);
    },
    resume: () => change('race'),
    campaign() {
      if (!scene3d) return;
      try {
        campaign = new MiniCampaign(hud, save, scene3d.scene.nativeRenderer, scene3d.surface, home, music);
        change('campaign');
      } catch (err) {
        console.warn('Could not initialise the campaign garage', err);
        home();
        toast('暂时无法打开车库，请先体验竞速');
      }
    },
    share() {
      const data = challengeHash(run.result);
      const copy = () => {
        if (!data || !api.setClipboardData) {
          toast('当前平台不支持复制挑战码');
          return;
        }
        api.setClipboardData({ data, fail: () => toast('复制失败，请重试') });
      };
      if (data && api.shareAppMessage) {
        try {
          api.shareAppMessage({
            title: '我用' + equipment(run.route, !!run.build) + '跑出' + run.score + '分，轮到你了！',
            imageUrl: './og-cover.jpg',
            query: data.slice(1),
            fail: () => toast('分享未完成'),
          });
          return;
        } catch {
          /* older hosts accept only clipboard challenges */
        }
      }
      copy();
    },
    loadCode() {
      if (!api.getClipboardData) {
        toast('当前平台不支持粘贴');
        return;
      }
      api.getClipboardData({
        success(res) {
          if (state !== 'book') return;
          const goal = readChallengeInput(res.data || '');
          if (!goal) {
            toast('未识别到完整挑战码');
            return;
          }
          challenge = goal;
          home();
        },
        fail: () => toast('未读到挑战码'),
      });
    },
    clearCode() {
      challenge = null;
      home();
    },
  });
  const tour = new MiniTour(hud, season, openTour, (id) => raceWith(stages[id]), home, openPage, playReplay);
  const events = new MiniEvents(hud, season, {
    open: openPage,
    home,
    launch: launchEvent,
    replay: playReplay,
    equip(id) {
      if (state !== 'closet' || !season.purchase(id)) return;
      workshop.save({ ...workshop.build, design: skins[id].design }, true);
      fx(() => sound.playGarageSnap());
      home();
    },
    copy() {
      if (events.refresh() || !season.cup) return toast('周赛已更新，需先完成本周比赛');
      if (!api.setClipboardData) return toast('当前平台不支持复制');
      try {
        api.setClipboardData({ data: season.cup, fail: () => toast('复制失败，请重试') });
      } catch {
        toast('复制失败，请重试');
      }
    },
    paste() {
      if (!api.getClipboardData) return toast('当前平台不支持粘贴');
      const request = ++pasteRequest;
      try {
        api.getClipboardData({
          success({ data }) {
            if (state !== 'weekly' || request !== pasteRequest) return;
            events.receive(data);
            schedule();
          },
          fail: () => toast('未读到周赛码'),
        });
      } catch {
        toast('未读到周赛码');
      }
    },
  });

  function clearRace() {
    mode = weeklyTrial = sample = undefined;
    duel = null;
    leg = 0;
    award = null;
    replay = new FinishReplay();
  }

  function openPage(page: EventPage) {
    if (challenge) return;
    if (page === 'tour') return openTour(selectedStage);
    clearRace();
    events.note = '';
    events.refresh();
    const stage =
      page === 'weekly' ? freeRide(cupStage(season.week)) : page === 'endless' ? legStage(0) : undefined;
    run = new RallyRun(undefined, false, workshop.build, stage, page === 'endless' ? season.chassis : 0);
    fallback?.reset();
    scene3d?.scene.reset();
    change(page);
  }

  function acceptCup(input: string) {
    if (challenge || !['lobby', 'tour', 'weekly', 'endless', 'closet'].includes(state)) return;
    openPage('weekly');
    events.receive('cup=' + input);
  }

  function openTour(id: number) {
    const stage = stages[id];
    if (challenge || !stage) return;
    clearRace();
    selectedStage = id;
    season.refresh();
    // Preview the real stage without saving its base course over the player's free race.
    run = new RallyRun(undefined, false, workshop.build, stage, season.chassis);
    fallback?.reset();
    scene3d?.scene.reset();
    if (state !== 'tour') change('tour');
  }

  function toast(title: string) {
    api.showToast?.({ title, icon: 'none' });
  }
  function resize(e?: Info & { size?: Info }) {
    const info = api.getWindowInfo?.() ?? api.getSystemInfoSync?.() ?? {};
    const size = e?.size ?? e;
    w = size?.windowWidth || info.windowWidth || info.screenWidth || canvas.width || 812;
    h = size?.windowHeight || info.windowHeight || info.screenHeight || canvas.height || 375;
    ratio = Math.max(1, Math.min(info.pixelRatio || 1, 2));
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    c.scale(ratio, ratio);
    const isLand = w > h;
    const safe =
      info.safeArea && info.safeArea.right <= w && info.safeArea.bottom <= h ? info.safeArea : undefined;
    let menu: { left: number; bottom: number } | undefined;
    try {
      menu = api.getMenuButtonBoundingClientRect?.();
    } catch {
      /* hosts without a native menu */
    }
    const isKuaishou = typeof (globalThis as Record<string, unknown>).ks !== 'undefined';
    const sbTop = Math.max(safe?.top || 0, (info as Info & { statusBarHeight?: number }).statusBarHeight || 0);
    const menuBottom = menu && menu.bottom > 0 && menu.bottom < h * 0.28 ? menu.bottom + 8 : 0;
    const insetX = Math.max(safe?.left || 0, isKuaishou && isLand ? Math.max(44, Math.round(w * 0.055)) : 0);
    const insetY = isKuaishou
      ? isLand
        ? Math.max(sbTop + 48, 56, menuBottom)
        : Math.max(sbTop + 56, 104, menuBottom)
      : safe?.top || 0;
    const maxX = Math.min(safe?.right || w, w - (isKuaishou && isLand ? Math.max(44, Math.round(w * 0.055)) : 0));
    const maxY = safe?.bottom || h;
    unit = hud.u = Math.min((maxX - insetX) / 348, (maxY - insetY) / 336, 1.6);
    const left = insetX + 12 * unit,
      top = insetY + (isKuaishou ? 4 : 10) * unit,
      right = maxX - 12 * unit,
      bottom = maxY - 12 * unit;
    let toolsRight = right;
    if (menu && menu.bottom > top && menu.left > left + 130 * unit) {
      toolsRight = Math.min(toolsRight, menu.left - 9 * unit);
    } else if (isKuaishou) {
      toolsRight = Math.min(toolsRight, right - (isLand ? 116 : 96));
    }
    hud.view = { w, h, left, top, right, bottom, toolsRight };
    if (scene3d) {
      Object.assign(scene3d.surface, { clientWidth: w, clientHeight: h, pixelRatio: ratio });
      scene3d.scene.resize();
      campaign?.resize();
    }
    release();
  }

  function fx(play: () => void) {
    if (!settings.sfxVolume || !visible) return;
    try {
      play();
    } catch {
      sound.attachNativeSfx(null);
    }
  }
  function unlock() {
    if (audioReady) return;
    audioReady = true;
    try {
      const ctx = api.createWebAudioContext?.();
      if (
        ctx &&
        [ctx.createOscillator, ctx.createGain, ctx.createBufferSource, ctx.createBuffer].every(
          (fn) => typeof fn === 'function',
        )
      )
        sound.attachNativeSfx(ctx);
      sound.setVolumes(settings.bgmVolume, settings.sfxVolume);
    } catch {
      /* silent effects */
    }
    music();
  }
  function music() {
    try {
      if (!visible || muted || state === 'paused' || !audioReady || campaign?.silent) {
        bgm?.pause();
        return;
      }
      if (!bgm && api.createInnerAudioContext) {
        bgm = api.createInnerAudioContext();
        bgm.loop = true;
        bgm.volume = settings.bgmVolume;
      }
      const track = campaign?.track ?? (state === 'race' || state === 'result' ? 'battle' : 'lobby');
      const path = 'audio/bgm_' + track + '.mp3';
      if (bgm && bgm.src !== path) {
        bgm.pause();
        bgm.src = path;
      }
      bgm?.play();
    } catch {
      /* SDK audio should never prevent gameplay */
    }
  }
  function change(next: Screen) {
    pasteRequest++;
    state = next;
    age = 0;
    last = undefined;
    release();
    hud.buttons.length = 0;
    music();
    schedule();
  }
  function event(name: RunEvent) {
    scene3d?.scene.effect(name, run);
    fallback?.effect(name);
    const say = (label: string, seconds = 1.1) => {
      notice = label;
      noticeAt = clock;
      noticeUntil = clock + seconds;
    };
    switch (name) {
      case 'spring':
      case 'wide':
        if (!run.stage) records.choose(name, run.route.length - 1);
        if (run.lastPerfect) say('完美拼装 · 加速！', 1.1);
        else if (run.build && run.route.length > 1) say(equipment(run.route) + '！', 1.35);
        else say(name === 'spring' ? '弹簧就位 · 准备起跳' : '宽胎就位 · 沙地寻宝', 1.4);
        fx(() => sound.playGarageSnap());
        if (!settings.sfxVolume || !api.createWebAudioContext) pm.vibrateShort();
        break;
      case 'jump':
        if (run.trickArmed) say(run.trickName + '！');
        else
          say(
            !run.build || run.currentTerrain === 0
              ? '飞越断桥！'
              : run.wings && run.currentTerrain === 1
                ? '滑翔翼展开！'
                : '涡轮起飞！',
          );
        fx(() => sound.playSpringBoing());
        break;
      case 'land':
        if (!run.trickArmed) fx(() => sound.playGarageSnap());
        break;
      case 'trick':
        say(run.trickName + '就绪！', 0.9);
        break;
      case 'trickLand':
        say('特技成功 +' + run.trickPoints + ' · 加速！');
        fx(() => sound.playPerfectParry());
        if (!settings.sfxVolume || !api.createWebAudioContext) pm.vibrateShort();
        break;
      case 'sand':
        if (run.trickArmed) say(run.trickName + '！');
        else
          say(
            run.magnet
              ? '磁铁启动 · 自动吸附'
              : run.float
                ? '浮筒入水 · 乘浪寻宝'
                : '沿金砖路线开，连续收集加分',
            1.6,
          );
        break;
      case 'brick':
      case 'bank':
        pickup = 0.22;
        fx(() => sound.playBrickPickup(name === 'bank'));
        break;
      case 'boost':
        say('加速带 +80');
        fx(() => sound.playTeleportWarp());
        break;
      case 'smash':
        say('城堡击破 +' + run.smashed * 150, 2);
        fx(() => sound.playBrickExplosion('boss'));
        pm.vibrateShort();
        break;
      case 'hit':
        say(
          run.build
            ? run.crashed
              ? '车身散架了'
              : run.hits === 2
                ? '只剩一个轮子！'
                : '掉了一个轮子！'
            : '撞上路障，避开红白条纹！',
          1.1,
        );
        pm.vibrateShort();
        fx(() => sound.playBrickExplosion('small'));
        break;
      case 'nitroStart':
        say('氮气冲刺！', 0.9);
        fx(() => sound.playNitroIgnite());
        break;
      case 'nitroSmash':
        say('冲撞破障 +8 金砖！', 1.0);
        fx(() => sound.playTakedown());
        pm.vibrateShort();
        break;
      case 'nearMiss':
        say('擦身漂移 +氮气！', 0.85);
        fx(() => sound.playNearMiss());
        break;
      case 'missileFire':
        fx(() => sound.playMissileLaunch());
        break;
      case 'missileHit':
        say('导弹爆破！', 0.9);
        fx(() => sound.playBrickExplosion('medium'));
        break;
      case 'takedown':
        say('击毁对手 +15 金砖！', 1.1);
        fx(() => sound.playTakedown());
        pm.vibrateShort();
        break;
      case 'manualJump':
        fx(() => sound.playSpringBoing());
        break;
    }
  }
  function start() {
    if (mode === 'weekly' || mode === 'endless') launchEvent(false);
    else raceWith(run.stage);
  }

  function launchEvent(nextLeg: boolean) {
    const kind = state === 'weekly' || state === 'endless' ? state : mode;
    if (challenge || (kind !== 'weekly' && kind !== 'endless')) return;
    events.refresh();
    if (kind === 'weekly') {
      week = season.week;
      raceWith(freeRide(cupStage(week)), kind);
      return;
    }
    if (nextLeg && (state !== 'result' || !award?.stars)) return;
    leg = nextLeg ? leg + 1 : 0;
    raceWith(legStage(leg), kind, nextLeg ? run.hits : 0);
  }

  function raceWith(stage?: TourStage, kind: TourMode = 'tour', damage = 0) {
    if (stage && (challenge || (kind === 'tour' && !season.unlocked(stage.id)))) return;
    workshop.refresh();
    award = null;
    mode = stage ? kind : undefined;
    sample = weeklyTrial = undefined;
    duel = null;
    replay = new FinishReplay();
    if (stage) {
      season.refresh();
      run = new RallyRun(event, false, workshop.build, stage, mode === 'weekly' ? 0 : season.chassis);
      if (mode === 'tour') selectedStage = stage.id;
      if (mode === 'endless') run.hits = damage;
      if (mode === 'weekly') {
        weeklyTrial = new TimeTrial(stage.course, { getItem: () => null, setItem: () => {} });
        weeklyTrial.begin();
        duel = readCup(events.opponent, week);
      }
    } else {
      run = new RallyRun(event, false, currentBuild());
      records.start(!!challenge);
    }
    pickup = noticeUntil = 0;
    fallback?.reset();
    scene3d?.scene.reset();
    fx(() => sound.playGarageSnap());
    change('race');
  }
  function home() {
    clearRace();
    campaign?.dispose();
    campaign = undefined;
    fallback?.reset();
    workshop.refresh();
    if (records.course !== currentBuild()?.course)
      hud.records = records = new RallyRecords('manual', store, currentBuild()?.course);
    run = new RallyRun(undefined, false, currentBuild());
    scene3d?.scene.reset();
    scene3d?.scene.preview(preview);
    change('lobby');
  }
  function playReplay() {
    if (state !== 'result' || !replay.ready) return;
    replay.begin();
    fallback?.reset();
    scene3d?.scene.reset();
    change('replay');
  }
  function stopReplay() {
    if (state !== 'replay') return;
    sample = undefined;
    scene3d?.scene.reset();
    fallback?.reset();
    change('result');
  }
  function pause() {
    if (state === 'race') change('paused');
    else campaign?.pause();
  }
  function options() {
    const { mx, my, sw, u } = hud.sheet(age, 282);
    hud.text('音画设置', mx, my - 109 * u, 23, ink);
    const choices: [string, boolean, () => void][] = [
      [
        '背景音乐',
        !muted,
        () => {
          muted = !muted;
          pm.setStorage('rally_mute', muted ? '1' : '0');
          music();
        },
      ],
      [
        '装配音效',
        !!settings.sfxVolume,
        () => {
          settings.sfxVolume = settings.sfxVolume ? 0 : 0.75;
          sound.setVolumes(settings.bgmVolume, settings.sfxVolume);
        },
      ],
      [
        '高清画面',
        settings.highGraphics,
        () => {
          settings.highGraphics = !settings.highGraphics;
          scene3d?.scene.resize();
        },
      ],
      [
        '碰撞震屏',
        settings.screenShake,
        () => {
          settings.screenShake = !settings.screenShake;
        },
      ],
    ];
    choices.forEach(([name, on, toggle], i) => {
      const y = my + (-65 + i * 38) * u,
        x = mx + sw * 0.26;
      hud.rect(mx, y, sw - 40 * u, 33 * u, '#fff');
      hud.text(name, mx - sw * 0.22, y, 15, ink);
      hud.rect(x, y, 57 * u, 25 * u, on ? sun : '#cad8e6');
      hud.text(on ? '开' : '关', x, y, 13, ink);
      hud.hit(mx, y, sw - 40 * u, 36 * u, () => {
        toggle();
        save.save();
      });
    });
    hud.button('返回首页', mx, my + 98 * u, sw - 70 * u, 40 * u, home);
  }

  function render(dt: number) {
    const lobby =
      state === 'lobby' ||
      state === 'tour' ||
      state === 'weekly' ||
      state === 'endless' ||
      state === 'closet' ||
      state === 'book' ||
      state === 'stats' ||
      state === 'daily' ||
      state === 'garage' ||
      state === 'settings';
    hud.buttons.length = 0;
    const shown = sample ?? run;
    const rival = state === 'race' && duel ? duel.replay(run.time) : null;
    if (scene3d) {
      try {
        if (campaign) campaign.render(dt);
        else {
          scene3d.scene.setGhost(rival);
          scene3d.scene.render(shown, dt, lobby);
        }
        c.drawImage(scene3d.surface.canvas, 0, 0, w, h);
      } catch (err) {
        console.warn('Cannot composite WebGL2 canvas, using Canvas 2D', err);
        const old = scene3d;
        scene3d = undefined;
        try {
          old.scene.dispose();
        } catch {
          /* lost context */
        }
        if (campaign) home();
      }
    }
    if (!scene3d) {
      fallback ??= new RallyFallback(c, api.createImage?.bind(api));
      fallback.render(w, h, shown, lobby, preview, angle, dt, rival);
    }
    if (campaign) {
      campaign.overlay();
      return;
    }
    switch (state) {
      case 'lobby':
        hud.home(preview, clock, challenge, !!scene3d, season.next + 1);
        break;
      case 'tour':
        tour.map(age, run.stage!);
        break;
      case 'weekly':
      case 'endless':
      case 'closet':
        events.page(age, state);
        break;
      case 'replay': {
        const { left, toolsRight, top } = hud.view,
          u = hud.u;
        const width = Math.min(146 * u, toolsRight - left - 78 * u);
        hud.badge(left + width / 2, top + 18 * u, width, 34 * u);
        hud.text('终点冲刺 · 回放', left + width / 2, top + 18 * u, 14, '#fff', 0, width - 6 * u);
        hud.button('跳过', toolsRight - 35 * u, top + 18 * u, 70 * u, 36 * u, stopReplay, 'dark', 15);
        break;
      }
      case 'daily':
        hud.daily(age);
        break;
      case 'garage':
        hud.garage(age);
        break;
      case 'ending':
      case 'race':
        hud.race(
          run,
          clock < noticeUntil ? notice : '',
          clock - noticeAt,
          pickup / 0.22,
          drive.held(run),
          mode === 'endless'
            ? '第 ' +
                (leg + 1) +
                ' 棒 · ' +
                Math.floor(leg * LENGTH + run.d) +
                ' 米 · 损伤 ' +
                run.hits +
                '/3'
            : mode === 'weekly'
              ? rival
                ? '周赛幽灵车 · ' +
                  (rival.d > run.d ? '落后 ' : '领先 ') +
                  Math.abs(run.d - rival.d).toFixed(1) +
                  ' 米'
                : '周赛 · 标准底盘'
              : '',
        );
        break;
      case 'result':
        if (mode === 'weekly' || mode === 'endless')
          events.result(age, run, mode, award, leg, week, !!replay.ready, duel?.goal);
        else if (run.stage) tour.result(age, run, award, !!replay.ready);
        else hud.result(age, run, previous, newBest, challenge, !!replay.ready);
        break;
      case 'paused':
        hud.pause(age, !!run.build, run.stage, mode);
        break;
      case 'settings':
        options();
        break;
      case 'stats':
        hud.stats(age);
        break;
      case 'book':
        hud.book(age, challenge);
        break;
    }
  }
  function schedule() {
    if (!visible || scheduled) return;
    scheduled = true;
    const generation = frameGeneration;
    const paint = (now: number) => {
      if (generation === frameGeneration) frame(now);
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(paint);
    else setTimeout(() => paint(Date.now()), 1000 / 60);
  }
  function frame(now: number) {
    scheduled = false;
    if (!visible) return;
    if (!Number.isFinite(now)) now = Date.now();
    const dt = last === undefined ? 0 : Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    age += dt;
    clock += dt;
    if (state === 'replay') {
      const frame = replay.advance(dt);
      sample = frame.sample;
      if (frame.hit) {
        scene3d?.scene.effect('hit', sample);
        fallback?.effect('hit');
      }
      if (frame.smash) {
        scene3d?.scene.effect('smash', sample);
        fallback?.effect('smash');
        fx(() => sound.playRallyImpact('smash'));
      }
      if (frame.done) stopReplay();
    } else if (state === 'race') {
      const held = drive.held(run);
      if (held && !run.build) run.steer(run.x + held * 2.2);
      pickup = Math.max(0, pickup - dt);
      run.advance(dt);
      replay.capture(run);
      weeklyTrial?.record(run);
      if (run.over) change('ending');
    } else if (state === 'ending') {
      if (run.smashed) run.smashAge += dt;
      if (age >= (run.build ? (run.finished ? 0.62 : 0.78) : 0)) {
        if (run.stage && mode) {
          events.refresh();
          weeklyTrial?.finish(run);
          award = season.settle(run, mode, weeklyTrial?.exportReplay(), leg * LENGTH, week);
        } else {
          if (!run.finished) records.crash(run.d, run.time);
          hud.earned =
            !!run.build &&
            run.finished &&
            workshop.complete(run.build.course, run.bricks, run.boosts, run.hits);
          previous = records.last;
          newBest = run.finished && !run.crashed && records.finish(run.result).newBest;
        }
        if (run.stage ? award?.stars : run.finished) {
          scene3d?.scene.effect('finish', run);
          fallback?.effect('finish');
          fx(() => sound.playFanfare('victory'));
        }
        change('result');
      }
    }
    if (state === 'result' && run.smashed) run.smashAge += dt;
    render(dt);
    if (
      state === 'ending' ||
      state === 'replay' ||
      state === 'race' ||
      state === 'lobby' ||
      state === 'campaign' ||
      age < (state === 'result' ? 1.8 : 0.2)
    )
      schedule();
  }

  const sx = (p: Point) => p.clientX ?? p.pageX ?? p.x ?? -1;
  const sy = (p: Point) => p.clientY ?? p.pageY ?? p.y ?? -1;
  api.onTouchStart((e) => {
    if (!visible) return;
    unlock();
    const screen = state;
    const points = e.changedTouches?.length ? e.changedTouches : (e.touches ?? []);
    for (const p of points) {
      // Some hosts only send the complete list. Do not replay older presses.
      const id = p.identifier ?? -1;
      if (fingers.has(id)) continue;
      fingers.add(id);
      const x = sx(p),
        y = sy(p);
      if (hud.tap(x, y, id)) {
        if (state === 'race' && run.waitingGate >= 0) drive.cancel();
        fx(() => sound.playUiClick());
        schedule();
      } else if (campaign) campaign.down(x, y, p.identifier);
      else if (state === 'race') drive.begin(run, id, x, null);
      else if (state === 'lobby') turn = { x, last: x, id, moved: false };
      if (screen !== 'race' || state !== screen) break;
    }
  });
  api.onTouchMove((e) => {
    if (!visible) return;
    const points = e.changedTouches?.length ? e.changedTouches : (e.touches ?? []);
    for (const p of points) {
      const id = p.identifier ?? -1;
      if (campaign) campaign.move(sx(p), sy(p), p.identifier);
      else if (state === 'race') drive.move(run, id, sx(p), w, true);
      else if (turn && turn.id === id) {
        if (Math.abs(sx(p) - turn.x) > 5 * unit) turn.moved = true;
        if (!turn.moved) continue;
        const da = (turn.last - sx(p)) * 0.014;
        angle += da;
        scene3d?.scene.turn(da);
        turn.last = sx(p);
      }
    }
  });
  function release() {
    turn = undefined;
    drive.cancel();
    campaign?.release();
  }
  function endTouch(e: TouchEvent | undefined, cancelled: boolean) {
    for (const id of fingers) {
      const same = (p: Point) => (p.identifier ?? -1) === id;
      const ended = e?.changedTouches?.length ? e.changedTouches.some(same) : !e?.touches?.some(same);
      if (!ended) continue;
      fingers.delete(id);
      if (campaign) campaign.release(id === -1 ? undefined : id);
      if (turn?.id === id) turn = undefined;
      if (!cancelled && state === 'race') drive.end(run, id, w);
      else drive.cancel(id);
    }
  }
  api.onTouchEnd((e) => endTouch(e, false));
  api.onTouchCancel?.((e) => endTouch(e, true));
  api.onWindowResize?.((e) => {
    resize(e);
    schedule();
  });
  api.onHide?.(() => {
    visible = scheduled = false;
    frameGeneration++;
    fingers.clear();
    release();
    pause();
    music();
  });
  api.onShow?.((e) => {
    if (state === 'weekly' || (mode === 'weekly' && state === 'result')) events.refresh();
    if (typeof e?.query?.cup === 'string') acceptCup(e.query.cup);
    else if (state === 'lobby' && e?.query?.rally) {
      const incoming = parseChallenge('rally=' + e.query.rally);
      if (incoming) {
        challenge = incoming;
        home();
      }
    }
    visible = true;
    last = undefined;
    music();
    schedule();
  });
  resize();
  scene3d = makeScene(api, canvas, w, h, ratio);
  if (launchCup) acceptCup(launchCup);
  render(0);
  schedule();
}
