/// <reference path="./.dy/dy.d.ts" />
// 《积木小队》抖音小站双场景入口（外横里横，常驻平台主按钮）
// - 严格遵守外横规范：customDetailEntryButton: false，绝不自绘详情入口、绝不调用 dy.enterDetail() 或 dy.setBtnVisibility()
// - Feed 场景（scenes/feed.js）与详情场景（scenes/detail.js，动态分包导入）完全拆分，共享云存档与造车进度
// - 统一通过 dy.deferFeedReady()、dy.onLifecycleChange()、dy.watchSafeArea() 与 pointerToCanvasUV 接入宿主

import { pointerToCanvasUV } from './pointer-coordinates.js';
import { createLayerCache } from './layer-cache.js';
import {
  centeredBand,
  drawFittedText,
  isPointInteractive,
  placeCenteredHitbox,
  resolveSafeRegions,
  safeBox,
} from './safe-layout.js';
import { preloadBaseAtlases, onAtlasReady } from './shared/jimu-atlas.js';
import { createJimuAudio } from './shared/jimu-audio.js';
import { createJimuStore } from './shared/jimu-store.js';
import { createScene as createFeedScene } from './scenes/feed.js';

const ready = dy.deferFeedReady();
preloadBaseAtlases();

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);

const view = { dpr: 0, w: 1, h: 1 };

function applyCanvasSize() {
  const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
  const nextW = Math.max(1, Math.round(window.innerWidth || 812));
  const nextH = Math.max(1, Math.round(window.innerHeight || 375));
  const pxW = Math.max(1, Math.round(nextW * nextDpr));
  const pxH = Math.max(1, Math.round(nextH * nextDpr));
  if (view.dpr === nextDpr && view.w === nextW && view.h === nextH && canvas.width === pxW && canvas.height === pxH) {
    return false;
  }
  view.dpr = nextDpr;
  view.w = nextW;
  view.h = nextH;
  if (canvas.width !== pxW) canvas.width = pxW;
  if (canvas.height !== pxH) canvas.height = pxH;
  return true;
}

applyCanvasSize();
const ctx = canvas.getContext('2d');

let snapshot = null;
let lastSnapshot = undefined;
let wanted = 'feed';
let regions = null;
let box = null;
let font = 'sans-serif';

function viewportRect() {
  return { left: 0, top: 0, right: view.w, bottom: view.h };
}

function computeRegions(scene = wanted) {
  return resolveSafeRegions(viewportRect(), snapshot, scene);
}

function computeBox(resolved = regions, scene = wanted) {
  return safeBox(resolved || computeRegions(scene), snapshot, scene, {
    minWidth: 160,
    minHeight: 120,
    fallbackToSafe: true,
  });
}

function pointerToLogical(e) {
  const uv = pointerToCanvasUV(e, canvas);
  if (!uv) return null;
  return { x: uv.x * view.w, y: uv.y * view.h };
}

const audio = createJimuAudio();
const store = createJimuStore(() => {
  invalidate();
});

let lastVibrateAt = 0;

const app = {
  title: '积木小队',
  canvas,
  store,
  audio,
  createLayerCache,
  get w() { return view.w; },
  get h() { return view.h; },
  get dpr() { return view.dpr || 1; },
  get font() { return font; },
  get regions() { return regions || computeRegions(wanted); },
  get safe() { return (regions || computeRegions(wanted)).safe; },
  get box() { return box || computeBox(regions, wanted); },
  centeredBand(yTop, yBottom, opts) {
    return centeredBand(yTop, yBottom, regions || computeRegions(wanted), snapshot, wanted, opts);
  },
  placeCenteredHitbox(spec) {
    return placeCenteredHitbox(
      { minHeight: 44, ...spec, hardMinWidth: spec.hardMinWidth ?? spec.minWidth ?? 44 },
      regions || computeRegions(wanted),
      snapshot,
      wanted,
    );
  },
  drawFittedText,
  isPointInteractive(point, options) {
    return isPointInteractive(point, regions || computeRegions(wanted), snapshot, wanted, options);
  },
  applyLogicalTransform(target) {
    target.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  },
  invalidate,
  vibrate() {
    if (typeof dy.vibrateShort !== 'function') return;
    const now = performance.now();
    if (now - lastVibrateAt < 70) return;
    lastVibrateAt = now;
    try {
      dy.vibrateShort({});
    } catch (_) {}
  },
};

function loadDetailModule() {
  return import('./scenes/detail.js');
}

const loaded = { feed: createFeedScene };
let active = null;
let activeName = '';
let switching = null;
let loadFailed = false;
let readyCalled = false;
let detailPreloaded = false;
let paused = true;
let last = 0;
let frameId = null;

function prefetchDetailIfFeed() {
  if (detailPreloaded || paused || activeName !== 'feed' || wanted !== 'feed') return;
  detailPreloaded = true;
  loadDetailModule().catch((err) => {
    detailPreloaded = false;
    console.warn('[scene] 详情分包预加载失败', err);
  });
}

function render() {
  if (paused) return;
  if (active) {
    active.render(ctx);
  } else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#14a6c8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (wanted === 'detail') {
      const safe = app.safe;
      app.applyLogicalTransform(ctx);
      ctx.fillStyle = '#10274c';
      const cx = (safe.left + safe.right) / 2;
      const cy = (safe.top + safe.bottom) / 2;
      const bw = Math.min(260, Math.max(140, safe.right - safe.left - 24));
      const bh = 48;
      ctx.fillRect(cx - bw / 2, cy - bh / 2, bw, bh);
      ctx.fillStyle = '#ffffff';
      drawFittedText(
        ctx,
        loadFailed ? '详情加载失败，点此重试' : '正在进入积木小队赛道…',
        cx,
        cy,
        bw - 16,
        bh - 10,
        { fontSize: 16, minFontSize: 12, fontFamily: font, fontWeight: 'bold' },
      );
    }
  }
}

function markReady() {
  if (readyCalled || paused || !active || activeName !== wanted) return;
  readyCalled = true;
  ready();
  setTimeout(() => {
    void store.startCloud();
    prefetchDetailIfFeed();
    loadFont().catch((err) => {
      console.warn('[font] 字体加载失败', err);
    });
  }, 0);
}

function switchScene(name) {
  const sceneChanged = name !== wanted;
  if (sceneChanged) {
    active?.cancelPress?.();
    loadFailed = false;
    invalidate();
  }
  wanted = name;
  if (sceneChanged || !regions) {
    regions = computeRegions(wanted);
    box = computeBox(regions, wanted);
  }
  if (switching || name === activeName || loadFailed) return;
  if (loaded[name]) {
    if (active) active.unmount();
    active = loaded[name]();
    activeName = name;
    active.mount(app);
    render();
    markReady();
    invalidate();
    return;
  }
  if (active && activeName !== name) {
    active.unmount();
    active = null;
    activeName = '';
    render();
  }
  switching = loadDetailModule()
    .then(async (mod) => {
      if (mod.prepareScene) await mod.prepareScene();
      return mod.createScene;
    })
    .then((createScene) => {
      loaded[name] = createScene;
    })
    .catch((err) => {
      console.warn('[scene] 加载失败', name, err);
      if (wanted === name) {
        loadFailed = true;
        invalidate();
      }
    })
    .then(() => {
      switching = null;
      switchScene(wanted);
    });
}

function relayout(sizeChanged) {
  const snapshotChanged = snapshot !== lastSnapshot;
  const nextRegions = computeRegions(wanted);
  const nextBox = computeBox(nextRegions, wanted);
  regions = nextRegions;
  lastSnapshot = snapshot;
  box = nextBox;
  if (!sizeChanged && !snapshotChanged) return;
  if (active && typeof active.onLayout === 'function') {
    active.onLayout(sizeChanged);
  }
  if (active) {
    render();
    markReady();
    invalidate();
  }
}

function resize() {
  const sizeChanged = applyCanvasSize();
  if (!safeAreaSub?.supportsChanges) snapshot = dy.refreshSafeArea();
  relayout(sizeChanged);
}

['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((type) => {
  canvas.addEventListener(type, (e) => {
    const point = pointerToLogical(e);
    if (paused || !point) return;
    if (type === 'pointerdown') audio.unlock();
    if (loadFailed && wanted === 'detail' && type === 'pointerup') {
      loadFailed = false;
      switchScene(wanted);
      invalidate();
      return;
    }
    if (active && activeName === wanted) {
      active.onPointer(type, point, e);
      if (type !== 'pointermove') invalidate();
    }
  });
});

window.addEventListener('resize', resize);
onAtlasReady(() => {
  invalidate();
});

let safeAreaSub = null;

function invalidate() {
  if (paused || frameId !== null) return;
  last = performance.now();
  frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (paused) return;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const animating = active?.update && active.update(dt) !== false;
  render();
  markReady();
  if (animating && frameId === null) frameId = requestAnimationFrame(frame);
}

async function loadFont() {
  const path = 'fonts/NotoSansSC-Subset.ttf';
  let family = dy.loadFont?.(path);
  if (!family && typeof FontFace === 'function' && document.fonts) {
    const face = await new FontFace('JimuNotoSC', 'url(' + path + ')').load();
    document.fonts.add(face);
    family = face.family;
  }
  if (family) {
    font = JSON.stringify(family) + ', sans-serif';
    invalidate();
  }
}

if (typeof dy.setPreferredFramesPerSecond === 'function') {
  dy.setPreferredFramesPerSecond(60);
}

safeAreaSub = dy.watchSafeArea((next) => {
  snapshot = next;
  relayout(applyCanvasSize());
});

window.addEventListener('pagehide', (event) => {
  if (event && event.persisted) return;
  safeAreaSub?.unsubscribe();
  audio.pauseAllBgm();
});

dy.onLifecycleChange((state) => {
  paused = !state.visible;
  audio.setVisible(state.visible);
  if (paused) {
    active?.cancelPress?.();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    return;
  }
  if (state.type === 'show') void store.startCloud();
  switchScene(state.scene ?? 'feed');
  if (readyCalled && state.type === 'show') setTimeout(prefetchDetailIfFeed, 0);
  if (frameId === null) {
    last = performance.now();
    frameId = requestAnimationFrame(frame);
  }
});
