import { RallyRecords } from '../rally/RallyRecords';
import { GATES, LENGTH, RallyRun, RunEvent, Side, lanePart } from '../rally/RallyRun';
import { NativeSurface, RallyScene } from '../rally/RallyScene';
import { drawTrack } from '../rally/CanvasTrack';

type Info = {
  windowWidth?: number; windowHeight?: number; screenWidth?: number; screenHeight?: number;
  pixelRatio?: number; safeArea?: { left: number; top: number; right: number; bottom: number };
};
type Point = { identifier?: number; clientX?: number; clientY?: number; x?: number; y?: number };
type TouchEvent = { touches?: Point[]; changedTouches?: Point[] };
interface Host {
  createCanvas(): HTMLCanvasElement;
  createOffscreenCanvas?(params: { type: 'webgl'; width: number; height: number }): HTMLCanvasElement;
  getWindowInfo?(): Info;
  getSystemInfoSync?(): Info;
  onWindowResize?(fn: (event: Info & { size?: Info }) => void): void;
  onTouchStart(fn: (event: TouchEvent) => void): void;
  onTouchMove(fn: (event: TouchEvent) => void): void;
  onTouchEnd(fn: () => void): void;
  onTouchCancel?(fn: () => void): void;
  onHide?(fn: () => void): void;
  onShow?(fn: () => void): void;
  createInnerAudioContext?(): { src: string; loop: boolean; volume: number; play(): void; pause(): void };
}
interface Platform {
  sdk: Host;
  getStorage(key: string): string | null;
  setStorage(key: string, value: string): void;
  vibrateShort(): void;
}
type Screen = 'lobby' | 'race' | 'paused' | 'result';
type Button = { x: number; y: number; width: number; height: number; tap: () => void };
const navy = '#10264b', gold = '#ffcd19', blue = '#066bd6';
const partName = (part: 'spring' | 'wide') => part === 'spring' ? '弹簧' : '宽胎';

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
      try { target = probe(api.createOffscreenCanvas({ type: 'webgl', width: w, height: h })); }
      catch { /* try the platform's default canvas below */ }
    }
    target ??= probe(api.createCanvas());
    if (!target) return;
    const { canvas, gl } = target;
    // Native canvas implementations may lack DOM context-loss listeners.
    canvas.addEventListener ??= () => {};
    canvas.removeEventListener ??= () => {};
    const surface: NativeSurface = {
      canvas, gl, clientWidth: w, clientHeight: h, pixelRatio: ratio,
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
  const records = new RallyRecords('manual', {
    getItem: key => pm.getStorage(key),
    setItem: (key, value) => pm.setStorage(key, value),
  });
  let state: Screen = 'lobby';
  let run = new RallyRun();
  let w = 0, h = 0, ratio = 1, unit = 1, left = 0, top = 0, right = 0, bottom = 0;
  let scene3d: ReturnType<typeof makeScene>;
  let bgm: ReturnType<NonNullable<Host['createInnerAudioContext']>> | undefined;
  let muted = pm.getStorage('rally_mute') === '1';
  let visible = true, scheduled = false, last: number | undefined;
  let frameGeneration = 0;
  let drag: { x: number; origin: number; id?: number } | undefined;
  let newBest = false;
  const buttons: Button[] = [];

  function resize(e?: Info & { size?: Info }) {
    const info = api.getWindowInfo?.() ?? api.getSystemInfoSync?.() ?? {};
    const size = e?.size ?? e;
    w = size?.windowWidth || info.windowWidth || info.screenWidth || canvas.width || 812;
    h = size?.windowHeight || info.windowHeight || info.screenHeight || canvas.height || 375;
    ratio = Math.max(1, Math.min(info.pixelRatio || 1, 2));
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    c.scale(ratio, ratio);
    unit = Math.min(w / 358, h / 340, 1.55);
    const safe = info.safeArea && info.safeArea.right <= w && info.safeArea.bottom <= h
      ? info.safeArea : undefined;
    left = Math.max(0, safe?.left || 0) + 12 * unit;
    top = Math.max(0, safe?.top || 0) + 10 * unit;
    right = Math.min(w, safe?.right || w) - 12 * unit;
    bottom = Math.min(h, safe?.bottom || h) - 12 * unit;
    if (scene3d) {
      Object.assign(scene3d.surface, { clientWidth: w, clientHeight: h, pixelRatio: ratio });
      scene3d.scene.resize();
    }
    drag = undefined;
  }
  resize();
  scene3d = makeScene(api, canvas, w, h, ratio);

  function music() {
    try {
      if (state !== 'race' || muted || !visible) {
        bgm?.pause();
        return;
      }
      if (!bgm && api.createInnerAudioContext) {
        bgm = api.createInnerAudioContext();
        bgm.loop = true;
        bgm.volume = .42;
        bgm.src = 'audio/bgm_battle.mp3';
      }
      bgm?.play();
    } catch (err) { console.warn('Audio unavailable', err); }
  }
  function change(next: Screen) {
    state = next;
    drag = undefined;
    buttons.length = 0;
    last = undefined;
    music();
    schedule();
  }
  function event(name: RunEvent) {
    scene3d?.scene.effect(name, run);
    if (name === 'spring' || name === 'wide') records.choose(name, run.route.length - 1);
    if (name === 'hit' || name === 'spring' || name === 'wide') pm.vibrateShort();
  }
  function start() {
    run = new RallyRun(event);
    records.start();
    scene3d?.scene.reset();
    change('race');
  }
  function home() {
    run = new RallyRun();
    scene3d?.scene.reset();
    scene3d?.scene.preview('wide');
    change('lobby');
  }
  function pause() {
    if (state === 'race') change('paused');
  }

  // Positions are logical screen pixels. The hit boxes and painted regions are identical.
  function panel(x: number, y: number, width: number, height: number, color: string, radius = 12) {
    const a = x - width / 2, b = y - height / 2, r = Math.min(radius * unit, height / 2, width / 2);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(a + r, b);
    c.lineTo(a + width - r, b); c.quadraticCurveTo(a + width, b, a + width, b + r);
    c.lineTo(a + width, b + height - r); c.quadraticCurveTo(a + width, b + height, a + width - r, b + height);
    c.lineTo(a + r, b + height); c.quadraticCurveTo(a, b + height, a, b + height - r);
    c.lineTo(a, b + r); c.quadraticCurveTo(a, b, a + r, b);
    c.fill();
  }
  function text(value: string, x: number, y: number, size: number, color = '#fff') {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold ' + Math.round(size * unit) + 'px sans-serif';
    c.fillStyle = color;
    c.fillText(value, x, y);
  }
  function button(label: string, x: number, y: number, width: number, height: number, color: string, tap: () => void, size = 17) {
    width *= unit;
    height *= unit;
    panel(x, y + unit * 4, width, height, color === gold ? '#d97800' : '#061839');
    panel(x, y, width, height, color);
    text(label, x, y, size, color === gold || color === '#fff' ? navy : '#fff');
    buttons.push({ x, y, width, height, tap });
  }

  function hud() {
    const u = unit, mid = (left + right) / 2, cy = (top + bottom) / 2;
    const routes = '路线 ' + records.playedRoutes.length + ' / 8';
    buttons.length = 0;
    if (state === 'lobby') {
      const wide = w > h * 1.15;
      const x = wide ? left + (right - left) * .235 : mid;
      const y = wide ? cy - 46 * u : top + 105 * u;
      button(muted ? '音乐 关' : '音乐 开', left + 40 * u, top + 19 * u, 80, 35, navy, () => {
        muted = !muted;
        pm.setStorage('rally_mute', muted ? '1' : '0');
      }, 14);
      panel(x, y, 234 * u, 108 * u, navy, 20);
      text('积木小队   /   海岛环线', x, y - 32 * u, 14);
      text('极速拼装', x, y + 3 * u, 40, gold);
      text('三次换装，挑战八条路线', x, y + 36 * u, 14);
      const by = wide ? cy + 51 * u : bottom - 65 * u;
      button('开始飞驰  ›', x, by, 212, 52, gold, start, 22);
      panel(x, by + 52 * u, 213 * u, 29 * u, navy);
      text(routes + '   ·   最佳 ' + (records.best?.score ?? 0), x, by + 52 * u, 13);
      return;
    }
    if (state === 'race') {
      button('暂停', left + 30 * u, top + 20 * u, 60, 40, navy, pause, 14);
      const bx = left + 166 * u;
      panel(bx, top + 20 * u, 196 * u, 40 * u, navy);
      text('金砖 ' + run.bricks + '   耐久 ' + (3 - run.hits) + '   ' + run.time.toFixed(1) + ' s', bx, top + 15 * u, 14);
      const progress = 170 * u * run.d / LENGTH;
      panel(bx, top + 31 * u, 170 * u, 4 * u, '#445d84');
      panel(bx - 85 * u + progress / 2, top + 31 * u, progress, 4 * u, gold);
      const gate = run.waitingGate;
      if (gate >= 0) {
        // In landscape the car is near the bottom centre. Leave its silhouette open.
        const wide = right - left >= 468 * u;
        const spread = wide ? (right - left) / 2 - 80 * u : 81 * u;
        const promptY = bottom - (wide ? 20 : 78) * u;
        panel(mid, promptY, (wide ? 144 : 190) * u, 28 * u, navy);
        text('选择零件   ' + (gate + 1) + ' / ' + GATES.length, mid, promptY, 15);
        for (const side of [-1, 1] as const) {
          const spring = lanePart(gate, side) === 'spring';
          const picked = run.pending === side;
          const label = (picked ? '✓ ' : '') + (spring ? '弹簧 · 飞越断桥' : '宽胎 · 沙地集金');
          button(label, mid + side * spread, bottom - 32 * u, 154, 48, spring ? gold : blue,
            () => run.choose(side), 15);
        }
      } else {
        for (const side of [-1, 1] as const)
          button(side === -1 ? '‹' : '›', side < 0 ? left + 32 * u : right - 32 * u,
            bottom - 29 * u, 64, 52, navy, () => run.steer(run.x + side * 2.7), 32);
        const hint = run.slow ? '撞到路障！' : run.boost ? '加速中！' :
          run.lane && run.part ? partName(run.part) + (run.onSand ? ' · 沙地集金' : ' · 已装配') : '左右拖动躲路障';
        panel(mid, bottom - 20 * u, 156 * u, 31 * u, navy);
        text(hint, mid, bottom - 20 * u, 14, gold);
      }
      return;
    }
    const paused = state === 'paused';
    c.fillStyle = 'rgba(4,21,51,.46)';
    c.fillRect(0, 0, w, h);
    panel(mid, cy, 314 * u, 265 * u, navy, 22);
    text(paused ? '比赛暂停' : run.crashed ? '赛车散架了' : newBest ? '刷新纪录！' : '冲过终点！', mid, cy - 93 * u, 26, gold);
    text(paused ? '连续收集 5 块金砖加 50 分' : run.score + ' 分   ·   ' + run.time.toFixed(2) + ' 秒   ·   ' + routes,
      mid, cy - 55 * u, 15);
    text(paused ? '撞上三次路障就会散架' : run.route.split('').map(p => p === 'S' ? '弹簧' : '宽胎').join(' → '),
      mid, cy - 29 * u, 15);
    button(paused ? '继续比赛' : '再来一局', mid, cy + 17 * u, 212, 43, gold, paused ? () => change('race') : start);
    if (paused) button('重新出发', mid, cy + 65 * u, 212, 37, blue, start, 15);
    button('返回首页', mid, cy + (paused ? 106 : 73) * u, 180, 32, navy, home, 15);
  }

  function render(dt: number) {
    if (scene3d) {
      try {
        scene3d.scene.render(run, dt, state === 'lobby');
        c.drawImage(scene3d.surface.canvas, 0, 0, w, h);
      } catch (err) {
        console.warn('Cannot composite WebGL2 canvas, using Canvas 2D', err);
        const old = scene3d;
        scene3d = undefined;
        try { old.scene.dispose(); } catch { /* context lost */ }
      }
    }
    if (!scene3d) drawTrack(c, w, h, run, state === 'lobby');
    hud();
  }
  function schedule() {
    if (!visible || scheduled) return;
    scheduled = true;
    // Some hosts discard pending frames on hide, others deliver them after show.
    const generation = frameGeneration;
    const paint = (now: number) => { if (generation === frameGeneration) frame(now); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(paint);
    else setTimeout(() => paint(Date.now()), 1000 / 60);
  }
  function frame(now: number) {
    scheduled = false;
    if (!visible) return;
    if (!Number.isFinite(now)) now = Date.now();
    const dt = last === undefined ? 0 : Math.max(0, Math.min(.1, (now - last) / 1000));
    last = now;
    if (state === 'race') {
      run.advance(dt);
      if (run.over) {
        newBest = run.finished && !run.crashed && records.finish(run.result).newBest;
        if (run.finished) scene3d?.scene.effect('finish', run);
        change('result');
      }
    }
    render(dt);
    if (state === 'race' || (state === 'lobby' && scene3d)) schedule();
  }

  api.onTouchStart(e => {
    const p = e.changedTouches?.[0] ?? e.touches?.[0];
    if (!visible || !p) return;
    const x = p.clientX ?? p.x ?? -1, y = p.clientY ?? p.y ?? -1;
    const target = buttons.find(b => Math.abs(x - b.x) <= b.width / 2 && Math.abs(y - b.y) <= b.height / 2);
    if (target) {
      target.tap();
      schedule();
    } else if (state === 'race') {
      drag = { x, origin: run.x, id: p.identifier };
    }
  });
  api.onTouchMove(e => {
    if (!drag || state !== 'race' || !visible) return;
    const p = e.touches?.find(t => t.identifier === drag?.id) ?? e.changedTouches?.[0];
    if (!p || p.identifier !== drag.id) return;
    const dx = (p.clientX ?? p.x ?? drag.x) - drag.x;
    if (run.waitingGate >= 0) {
      if (Math.abs(dx) > 16 * unit) run.choose(dx < 0 ? -1 : 1);
    } else run.steer(drag.origin + dx * 16 / Math.min(w, 660));
  });
  const release = () => { drag = undefined; };
  api.onTouchEnd(release);
  api.onTouchCancel?.(release);
  api.onWindowResize?.(e => { resize(e); schedule(); });
  api.onHide?.(() => {
    visible = scheduled = false;
    frameGeneration++;
    release();
    pause();
  });
  api.onShow?.(() => { visible = true; last = undefined; schedule(); });
  render(0);
  if (scene3d) schedule();
}
