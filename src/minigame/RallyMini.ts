import { Workshop, equipment } from '../rally/Workshop';
import { challengeHash, parseChallenge, RallyRecords, RallyResult } from '../rally/RallyRecords';
import { RallyRun, RunEvent, Part, TRICK } from '../rally/RallyRun';
import { RaceTouch } from '../rally/RaceTouch';
import { RallyHud } from './RallyHud';
import { audioManager as sound } from '../audio/AudioManager';
import { SaveManager, saveManager } from '../systems/SaveManager';
import { readChallengeInput } from '../rally/RallyBook';
import { ink, sun } from './RallyPaint';
import { MiniCampaign } from './MiniCampaign';
import { NativeSurface, RallyScene } from '../rally/RallyScene';
import { RallyFallback } from './RallyFallback';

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
  onShow?(fn: (e?: { query?: { rally?: string } }) => void): void;
  createInnerAudioContext?(): { src: string; loop: boolean; volume: number; play(): void; pause(): void };
  createWebAudioContext?(): AudioContext;
  getMenuButtonBoundingClientRect?(): { left: number; bottom: number };
  shareAppMessage?(opts: { title: string; imageUrl: string; query: string; fail: () => void }): void;
  getLaunchOptionsSync?(): { query?: { rally?: string } };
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
  try {
    const code = api.getLaunchOptionsSync?.()?.query?.rally;
    if (code) challenge = parseChallenge('rally=' + code);
  } catch {
    /* no launch parameters */
  }
  function currentBuild() {
    return challenge ? (challenge.build ?? null) : workshop.build;
  }
  let records = new RallyRecords('manual', store, currentBuild()?.course);
  run = new RallyRun(undefined, false, currentBuild());
  const hud = new RallyHud(c, records, workshop, {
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
    const safe =
      info.safeArea && info.safeArea.right <= w && info.safeArea.bottom <= h ? info.safeArea : undefined;
    const insetX = safe?.left || 0,
      insetY = safe?.top || 0;
    const maxX = safe?.right || w,
      maxY = safe?.bottom || h;
    unit = hud.u = Math.min((maxX - insetX) / 348, (maxY - insetY) / 336, 1.6);
    const left = insetX + 12 * unit,
      top = insetY + 10 * unit,
      right = maxX - 12 * unit,
      bottom = maxY - 12 * unit;
    let toolsRight = right;
    try {
      const menu = api.getMenuButtonBoundingClientRect?.();
      if (menu && menu.bottom > top && menu.left > left + 130 * unit)
        toolsRight = Math.min(toolsRight, menu.left - 9 * unit);
    } catch {
      /* hosts without a native menu */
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
        records.choose(name, run.route.length - 1);
        if (run.lastPerfect) say('完美拼装 · 加速！', 1.1);
        else if (run.build && run.route.length > 1) say(equipment(run.route) + '！', 1.35);
        else say(name === 'spring' ? '弹簧就位 · 准备起跳' : '宽胎就位 · 沙地寻宝', 1.4);
        fx(() => sound.playGarageSnap());
        if (!settings.sfxVolume || !api.createWebAudioContext) pm.vibrateShort();
        break;
      case 'jump':
        if (run.trickArmed) say(run.trickName + '！');
        else say(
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
        say('特技成功 +' + TRICK.points + ' · 加速！');
        fx(() => sound.playPerfectParry());
        if (!settings.sfxVolume || !api.createWebAudioContext) pm.vibrateShort();
        break;
      case 'sand':
        if (run.trickArmed) say(run.trickName + '！');
        else say(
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
    }
  }
  function start() {
    workshop.refresh();
    run = new RallyRun(event, false, currentBuild());
    records.start(!!challenge);
    pickup = noticeUntil = 0;
    fallback?.reset();
    scene3d?.scene.reset();
    fx(() => sound.playGarageSnap());
    change('race');
  }
  function home() {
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
      state === 'book' ||
      state === 'stats' ||
      state === 'daily' ||
      state === 'garage' ||
      state === 'settings';
    hud.buttons.length = 0;
    if (scene3d) {
      try {
        if (campaign) campaign.render(dt);
        else scene3d.scene.render(run, dt, lobby);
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
      fallback.render(w, h, run, lobby, preview, angle, dt);
    }
    if (campaign) {
      campaign.overlay();
      return;
    }
    switch (state) {
      case 'lobby':
        hud.home(preview, clock, challenge, !!scene3d);
        break;
      case 'daily':
        hud.daily(age);
        break;
      case 'garage':
        hud.garage(age);
        break;
      case 'ending':
      case 'race':
        hud.race(run, clock < noticeUntil ? notice : '', clock - noticeAt, pickup / 0.22, drive.held(run));
        break;
      case 'result':
        hud.result(age, run, previous, newBest, challenge);
        break;
      case 'paused':
        hud.pause(age, !!run.build);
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
    if (state === 'race') {
      const held = drive.held(run);
      if (held && !run.build) run.steer(run.x + held * 2.2);
      pickup = Math.max(0, pickup - dt);
      run.advance(dt);
      if (run.over) change('ending');
    } else if (state === 'ending') {
      if (run.smashed) run.smashAge += dt;
      if (age >= (run.build ? (run.finished ? 0.62 : 0.78) : 0)) {
        if (!run.finished) records.crash(run.d, run.time);
        hud.earned =
          !!run.build &&
          run.finished &&
          workshop.complete(run.build.course, run.bricks, run.boosts, run.hits);
        previous = records.last;
        newBest = run.finished && !run.crashed && records.finish(run.result).newBest;
        if (run.finished) {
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
    const points = e.changedTouches?.length ? e.changedTouches : e.touches ?? [];
    for (const p of points) {
      // Some hosts only send the complete list. Do not replay older presses.
      const id = p.identifier ?? -1;
      if (fingers.has(id)) continue;
      fingers.add(id);
      const x = sx(p), y = sy(p);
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
    const points = e.changedTouches?.length ? e.changedTouches : e.touches ?? [];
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
    if (state === 'lobby' && e?.query?.rally) {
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
  render(0);
  schedule();
}
