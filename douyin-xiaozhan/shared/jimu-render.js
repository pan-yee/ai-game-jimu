// 原版《积木小队》Canvas 2D 渲染核心（整合 CanvasTrack、RallyFallback 与 RallyPaint）
// - 100% 保留 8 大巡回世界地景、3 条经典赛道、城堡爆破物理、特技拖尾、底盘外挂与 180 帧车队图集
// - 零每帧 createLinearGradient（消除 perf.canvas2d-per-frame-gradient 与 C2D-06）
// - 零 shadowBlur、零 ctx.clip()、零 fillText maxWidth 横向压扁
// - 100% 全视口铺满等比 cover 背景与精确转盘锚点对齐

import {
  CASTLE,
  CASTLE_SLOWMO_DURATION,
  BRIDGE,
  GATES,
  LENGTH,
  sideOfSpring,
  clamp,
  roadX,
  worlds,
  cssHex,
  paints,
  moduleAt,
  spriteIndex,
  STOCK,
  hasBoosterMounted,
} from './jimu-sim.js';
import { getAtlases } from './jimu-atlas.js';

export const ink = '#10274c';
export const sun = '#ffdc32';
export const aqua = '#46ddff';
export const cream = '#fff9df';

const palettes = worlds.map((w) => ({
  sky: w.sky.map(cssHex),
  sea: w.sea.map(cssHex),
  road: w.road.map(cssHex),
  rail: cssHex(w.rail),
  mark: cssHex(w.mark),
  castle: w.castle.map(cssHex),
  color: w.color,
  ink: w.ink,
}));

const strikeLanes = new WeakMap();

function parseHex(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a, b, t) {
  const ca = parseHex(a);
  const cb = parseHex(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

// 计算单图等比 cover 铺满视口矩形，确保零黑边、零拉伸变形
export function coverRect(vw, vh, iw, ih, focusX = 0.5, focusY = 0.5) {
  const s = Math.max(vw / Math.max(1, iw), vh / Math.max(1, ih));
  const dw = iw * s;
  const dh = ih * s;
  const x = Math.min(0, Math.max(vw - dw, (vw - dw) * focusX));
  const y = Math.min(0, Math.max(vh - dh, (vh - dh) * focusY));
  return { x, y, w: dw, h: dh, scale: s };
}

function island(rect, world, index, x, y, unit) {
  const { ink: wInk, color, rail } = palettes[world];
  const tile = (col, u, v, w, h) => rect(col, x + u * unit, y - v * unit, w * unit, h * unit);
  const large = index % 3 === 0;
  if (world === 7) {
    for (let i = -2; i <= 2; i++) {
      tile(i % 2 ? '#ffbe71' : '#f97791', 0, 4 + i * 1.06, 5.24 - i * i * 0.66, 1.08);
    }
    for (let i = -6; i <= 6; i++) tile('#96faff', i * 0.6, 4 + i * 0.21, 0.62, 0.52);
    return;
  }
  tile(wInk, 0, 0.22, 7.1, 1.42);
  tile(color, 0, 0.86, 7.47, 0.66);
  if (world === 1 || world === 5) {
    if (world === 5) {
      for (let j = -1; j <= 1; j++) {
        const hh = 4.84 + Math.sin(index + j) * 2;
        tile(j ? '#477de3' : '#277ccc', j * 1.7, 1 + hh / 2, 1.62, hh);
        tile(color, j * 1.7, hh + 1, 1.62, 0.38);
      }
    } else {
      for (const side of [-1, 1]) {
        tile(wInk, side * 1.66, 1.85, 0.54, 1.47);
        for (let j = 0; j < 4; j++) {
          const v = 2.36 + j + side * 0.38;
          tile('#167477', side * 1.66, v, 3.72 - j * 0.82, 0.86);
          tile('#f0ffff', side * 1.66, v + 0.51, 3.45 - j * 0.82, 0.46);
        }
      }
    }
  } else if (world === 2) {
    if (large) {
      for (let j = 0; j < 7; j++) {
        tile(j % 2 ? '#d67932' : '#ffc156', 0, j * 0.79 + 1.52, 7.49 - j * 1.03, 0.83);
      }
      tile(wInk, 0, 2, 1.42, 1.98);
    } else {
      tile('#158253', 0, 3.63, 1.08, 5.18);
      for (const side of [-1, 1]) {
        tile('#259d56', side, 3 + side * 0.5, 1.81, 0.8);
        tile('#46b353', side * 1.8, 3.78 + side * 0.5, 0.93, 2.3);
      }
      tile('#ff536a', 0, 6.33, 0.7, 0.49);
    }
  } else if (world === 3) {
    for (let j = 0; j < 5; j++) {
      tile(j % 2 ? '#75384d' : '#582447', 0, 1.62 + j * 0.96, 7.74 - j * 1.06, 1);
      tile('#ff571a', j * 0.29, 1.62 + j * 0.96, 0.77, 1);
    }
    tile('#ffdf50', 0, 5.91, 3.47, 0.45);
    for (const j of [-1, 0, 1]) tile(color, j, 7 - j * j * 0.29, 0.42, 0.83);
  } else if (large && world === 4) {
    for (const side of [-1, 1]) {
      tile('#e93f2d', side * 1.89, 3.44, 0.68, 4.92);
      tile('#ffd566', side * 2.7, 4.09, 0.58, 0.89);
    }
    tile('#e93f2d', 0, 4.73, 6.38, 0.51);
    tile('#e93f2d', 0, 5.85, 6.78, 0.6);
    tile(wInk, 0, 6.37, 7.69, 0.49);
  } else if (large) {
    tile('#18845f', 0, 3.58, 5.44, 5.14);
    tile(color, 0, 6.19, 6.08, 0.7);
    for (const j of [-1, 1]) tile('#ffe362', j * 1.24, 4.55, 1.15, 0.56);
    tile(wInk, 0, 2.24, 2.79, 1.93);
    tile('#69fffa', 0, 1.02, 1.51, 2.96);
  } else {
    tile('#673746', 0, 2.67, 0.86, 3.32);
    tile(rail, 0, 4.51, 6.44, 1.89);
    tile(color, 0, 5.98, 4.1, 1.28);
    for (const j of [-1, 1]) tile(color, j, 6.77, 0.62, 0.34);
  }
}

export function drawChassis(c, chassis) {
  if (!chassis) return;
  const block = (color, x, y, w, h) => {
    c.fillStyle = color;
    c.fillRect(x - w / 2, y - h / 2, w, h);
  };
  const chInk = '#111a32';
  for (const side of [-1, 1]) {
    if (chassis === 1) {
      block(chInk, side * 1.24, -0.01, 0.52, 0.5);
      block('#00ebff', side * 1.24, -0.06, 0.55, 0.45);
      for (const j of [-1, 0, 1]) block(chInk, side * 1.23, j * 0.128 - 0.06, 0.31, 0.061);
      block('#006adf', side * 1.26, 0.94, 0.87, 0.27);
      block('#00ebff', side * 1.26, 0.86, 0.87, 0.23);
      block('#ffffff', side * 1.41, 0.86, 0.1, 0.23);
      block('#00ebff', side * 1.68, 0.86, 0.13, 0.43);
      block('#00ebff', side * 1.03, -1.29, 0.47, 0.12);
    } else if (chassis === 2) {
      const x = side * 1.218;
      block(chInk, x, -0.9, 0.816, 0.721);
      block('#bd5b0c', x, -0.793, 0.739, 0.391);
      block('#ffb310', x, -1.084, 0.829, 0.258);
      for (const k of [-1, 1]) block('#ffe51a', x + k * 0.267, -0.93, 0.083, 0.643);
      block(chInk, x, -0.911, 0.296, 0.281);
      block('#00f599', x, -0.911, 0.171, 0.173);
    } else if (chassis === 3) {
      const x = side * 1.213;
      block(chInk, side * 0.952, -0.271, 0.176, 1.733);
      block('#adff19', side * 0.952, -0.271, 0.117, 1.52);
      block(chInk, side * 0.952, -0.25, 0.17, 0.43);
      block('#7427cd', x, 0.66, 0.524, 0.651);
      block('#adff19', x, 0.831, 0.554, 0.49);
      block(chInk, x, 0.831, 0.407, 0.358);
      block('#e055ff', x, 0.831, 0.246, 0.233);
      block('#ffffff', x, 0.831, 0.115, 0.11);
    }
  }
}

export function drawTrick(c, run, size) {
  const p = run.trickProgress;
  if (!p) return;
  const phase = p * Math.PI * 2;
  const lift = Math.sin(p * Math.PI);
  const air = run.part === 'spring';
  const spin = (run.currentTerrain === 1 ? -1 : 1) * phase * p * (3 - 2 * p);
  const drift = Math.sin(phase) * lift;
  const angle = air ? spin : 0.86 * drift;
  const tint = air ? '#ffe633' : ['#ffcf75', '#64f5ff', '#e9a4ff'][run.currentTerrain];
  for (let i = 0; i < 8; i++) {
    const a = angle - Math.sign(spin) * i * 0.25;
    const x = air ? Math.cos(a) * 1.86 : -drift * (1.2 + i * 0.095);
    const y = air ? Math.sin(a) * 1.86 : 0.7 + i * 0.16;
    const d = size * lift * (0.24 - i * 0.022);
    c.fillStyle = i % 3 ? tint : '#ffffff';
    c.fillRect(size * x - d / 2, size * y - d / 2, d, d);
  }
  c.rotate(angle);
}

export function drawTrack(
  c,
  w,
  h,
  run,
  lobby,
  preview = 'wide',
  angle = 0,
  clock = 0,
  omitCar = false,
  fontFamily = 'sans-serif',
  ghost = null,
  badge = 0,
) {
  const fitted = lobby
    ? preview
    : run.build
      ? run.route[0] === 'W'
        ? 'wide'
        : run.route[0]
          ? 'spring'
          : null
      : run.part;
  const biome = run.build?.course ?? 0;
  const world = run.stage?.world;
  const palette = world === undefined ? undefined : palettes[world];
  const horizon = h * 0.18;
  const center = lobby && w > h ? w * 0.68 : w / 2;
  const base = Math.min(w / 16, h / 10);
  const scale = (d) => (base * 12) / (12 + d);
  const origin = roadX(run.d, run.build?.course);
  const axis = (z) => center + (roadX(run.d + z, run.build?.course) - origin) * scale(z);
  const screenY = (d) => horizon + (h * 0.53 * 12) / (12 + d);
  const rect = (color, x, y, width, height) => {
    c.fillStyle = color;
    c.fillRect(x - width / 2, y - height / 2, width, height);
  };

  // 四段式平滑天空色带（零每帧 createLinearGradient，兼容双端原生 2D）
  const skyTop = palette ? palette.sky[1] : ['#4bc2ff', '#6ca6fa', '#f47b47'][biome];
  const skyBot = palette ? palette.sky[0] : ['#9ee8ff', '#b2d4ff', '#ffc180'][biome];
  const bands = 4;
  for (let b = 0; b < bands; b++) {
    const y0 = Math.floor((horizon * b) / bands);
    const y1 = Math.ceil((horizon * (b + 1)) / bands) + 1;
    c.fillStyle = mixHex(skyTop, skyBot, b / (bands - 1));
    c.fillRect(0, y0, w, y1 - y0);
  }
  c.fillStyle = palette?.sea[0] ?? ['#16bccb', '#70d6fd', '#fa540d'][biome];
  c.fillRect(0, horizon, w, h - horizon);

  const night = world === 5 || world === 7;
  if (night) {
    for (let i = 0; i < 51; i++) {
      rect('#d5faff', ((i * 0.618) % 1) * w, ((i * 0.277) % 1) * horizon, 1 + (i % 2), 1 + (i % 2));
    }
  }
  for (let i = 0; i < 52; i++) {
    const t = ((i * 17 + run.d * 2 + clock * 0.96) % 52) / 52;
    rect(palette?.color ?? (biome === 2 ? '#ffc126' : '#83e7e4'), (i * 103) % w, horizon + t * h, 4 + t * 23, 1 + t);
  }
  for (let i = 0; i < 5; i++) {
    const x = (w * (i + 0.4)) / 5;
    const peak = 0.048 + (i % 3) * 0.019;
    if (palette && world !== 0) {
      if (world === 7) continue;
      rect(palette.sea[1], x, horizon - h * 0.022, w * 0.17, h * 0.062);
      rect(palette.castle[0], x + 8, horizon - h * 0.043, w * 0.105, h * peak);
      rect(palette.color, x + 8, horizon - h * (0.043 + peak / 2), w * 0.105, h * 0.017);
      if (!night) rect('#ffffff', x + 30, h * 0.065, w * 0.1, h * 0.022);
      continue;
    }
    rect('#3185ae', x, horizon - h * 0.022, w * 0.17, h * 0.062);
    rect('#48a7c1', x + 8, horizon - h * 0.043, w * 0.105, h * peak);
    rect('#59b554', x + 8, horizon - h * (0.043 + peak / 2), w * 0.105, h * 0.02);
    rect('#297f51', x - 8, horizon - h * 0.045, w * 0.095, h * 0.022);
    rect('#ffffff', x + 30, h * 0.065, w * 0.1, h * 0.022);
  }

  for (let i = Math.floor((run.d + 56) / 14); i * 14 >= run.d - 3; i--) {
    const z = 14 * i - run.d;
    const s = scale(z);
    const side = i % 2 ? 1 : -1;
    const x = axis(z) + side * 12 * s;
    const y = screenY(z);
    if (world !== undefined && world > 0) {
      island(rect, world, i, x, y, s);
      continue;
    }
    rect('#aaf5eb', x, y, 8 * s, 1.25 * s);
    rect('#ea9c34', x, y - 0.42 * s, 7.1 * s, 1.4 * s);
    rect('#ffdb82', x, y - 0.92 * s, 7.1 * s, 0.7 * s);
    if (i % 3 === 0) {
      for (let row = 0; row < 5; row++) {
        rect(row % 2 ? '#ffffff' : '#ef3d32', x, y - (1.6 + row * 0.95) * s, (2.56 - row * 0.23) * s, s);
      }
      rect('#172955', x, y - 5.9 * s, 2.1 * s, 0.3 * s);
      rect('#ffcf11', x, y - 6.45 * s, 1.42 * s, 0.86 * s);
      rect('#ef3d32', x, y - 7.12 * s, 2 * s, 0.55 * s);
    } else {
      for (let row = 0; row < 6; row++) {
        rect(
          row % 2 ? '#b1672c' : '#dc8941',
          x + row * side * s * 0.1,
          y - (1.4 + row * 0.55) * s,
          0.68 * s,
          0.61 * s,
        );
      }
      for (const k of [-1, 1]) {
        rect('#119455', x + (side * 0.48 + k * 1.9) * s, y - 4 * s, 1.8 * s, 0.7 * s);
        rect('#6dca2d', x + (side * 0.48 + k * 0.83) * s, y - 4.57 * s, 2 * s, 0.68 * s);
      }
    }
  }

  for (let d = Math.floor(run.d) + 66; d >= run.d - 5; d--) {
    const z = d - run.d;
    const roadCenter = axis(z);
    const unit = scale(z);
    const y0 = screenY(z);
    const y1 = screenY(z + 1);
    const y = (y0 + y1) / 2;
    const gate = GATES.findIndex((g) => d >= g && d < g + BRIDGE.merge);
    const offset = d - GATES[gate];
    const spring = gate < 0 ? 0 : sideOfSpring(gate);
    for (const side of [-1, 1]) {
      const x = roadCenter + side * 3.5 * unit;
      if (side === spring && offset >= BRIDGE.near && offset < BRIDGE.far) continue;
      const sand = side === -spring && offset >= 12;
      const color =
        sand && run.build && gate > 0
          ? gate === 1
            ? '#13badc'
            : '#a277ed'
          : !sand && biome
            ? biome === 1
              ? '#c5edff'
              : '#81769a'
            : sand
              ? d % 2
                ? '#ffbf54'
                : '#f7ab45'
              : d % 2
                ? '#ede5d1'
                : '#f6efdf';
      rect(!sand && palette ? palette.road[d & 1] : color, x, y, unit * 7 + 1, y0 - y1 + 1);
      rect(d % 2 ? palette?.rail ?? '#ec3743' : '#ffffff', roadCenter + side * 6.8 * unit, y, unit * 0.56, y0 - y1 + 1);
      rect(d % 2 ? palette?.color ?? '#ff848a' : '#e2e8ef', roadCenter + side * 6.8 * unit, y, unit * 0.26, (y0 - y1) * 0.48);
      if (gate >= 0) {
        rect(
          side === spring ? '#ffd223' : '#1485ff',
          roadCenter + side * 0.17 * unit,
          y,
          unit * 0.34,
          y0 - y1 + 1,
        );
      } else if (d % 3) {
        rect(palette?.mark ?? '#ffffff', roadCenter + side * 1.9 * unit, y, 0.12 * unit, y0 - y1);
      }
      if (d === LENGTH || d === LENGTH + 1) {
        for (let k = 0; k < 7; k++) {
          rect((k + d) % 2 ? '#102647' : '#ffffff', roadCenter + side * (k + 0.5) * unit, y, unit, y0 - y1 + 1);
        }
      }
    }
  }

  if (run.build && !lobby && run.d > CASTLE - 54 && run.smashAge < 1.5) {
    const age = run.smashAge;
    if (run.smashed && !strikeLanes.has(run)) strikeLanes.set(run, run.x);
    const strike = strikeLanes.get(run) ?? run.x;
    const force = (run.smashed + 2) * 1.78 - run.hits * 0.44;
    const fade = Math.min(1, (1.5 - age) * 3);
    const blocks = palette?.castle ?? ['#0566de', '#149bff'];
    for (let i = -6; i <= 6 && fade > 0; i++) {
      const rows = Math.abs(i) > 3 ? 8 : 5;
      for (let j = 0; j < rows; j++) {
        if (j === rows - 1 && i % 2) continue;
        const id = (i + 7) * 31 + 7 * j;
        const radius = Math.hypot(i - strike, j * 0.76);
        const t = Math.max(0, age - radius * 0.017);
        const z = CASTLE - run.d + (0.44 + Math.sin(id * 7) * 0.58 + 1.2 / (1 + radius)) * force * t;
        if (z < -4.5) continue;
        const s = scale(z);
        const x = axis(z) + s * (i + ((i > strike ? 1 : -1) * 0.88 + Math.sin(id * 4.72) * 0.4) * force * t);
        const v = 2.6 + force * (0.59 + 0.42 * Math.cos(id));
        const y = screenY(z) - s * (j * 0.75 + (v - 9.8 * t) * t);
        const tint = j % 3 === 0 ? '#ffcb12' : blocks[(i + j) & 1];
        c.save();
        c.translate(x, y);
        if (t) c.rotate(Math.sin(id) * t * force);
        rect(tint, 0, 0, s * 0.98 * fade, s * 0.74 * fade);
        rect('rgba(255,255,255,0.6)', 0, -s * 0.29 * fade, s * 0.82 * fade, s * 0.09 * fade);
        c.restore();
      }
    }
  }

  for (let i = run.items.length - 1; i >= 0; i--) {
    const item = run.items[i];
    const z = item.d - run.d;
    if (item.used || z < -2 || z > 41) continue;
    const s = scale(z);
    const x = axis(z) + item.x * s;
    const y = screenY(z) - item.y * s * 0.6;
    if (item.kind === 'brick') {
      rect('#dc7508', x, y, s * 0.96, s * 0.7);
      rect('#ffce00', x, y - s * 0.18, s * 0.96, s * 0.52);
      for (const sign of [-1, 1]) rect('#fff289', x + sign * s * 0.23, y - s * 0.47, s * 0.25, s * 0.16);
    } else if (item.kind === 'barrier') {
      rect('#1f304a', x, y, 2.7 * s, 0.5 * s);
      rect('#ed383c', x, y - 0.62 * s, 2.6 * s, s);
      for (const j of [-1, 0, 1]) rect('#ffffff', x + j * s * 0.8, y - 0.62 * s, 0.33 * s, s);
    } else {
      if (run.build) {
        for (const side of [-1, 1]) {
          rect('#016450', x + side * 1.74 * s, y - 1.5 * s, s * 0.2, s * 3);
          rect('#43ff90', x + side * 1.74 * s, y - 2.9 * s, s * 0.51, s * 0.54);
        }
      }
      rect('#02ba96', x, y, s * 3.1, s * 1.5);
      for (let j = -1; j <= 1; j++) rect('#b9ffe4', x, y + s * j * 0.5, s * (2 + j * 0.45), s * 0.2);
    }
  }

  for (let i = run.route.length; i < GATES.length; i++) {
    const z = GATES[i] - run.d;
    if (z < 0 || z > 42) continue;
    const gCenter = axis(z);
    const s = scale(z);
    const y = screenY(z) - 1.35 * s;
    const x = sideOfSpring(i) * 3.5 * s;
    if (i && run.build) {
      for (const dir of [-1, 1]) {
        const xx = gCenter + dir * x;
        const accent = dir === 1 ? '#ffd223' : '#42dbff';
        rect('#112a4b', xx, y, s * 3.5, s * 2.4);
        rect(accent, xx, y, s * 3.32, s * 2.15);
        c.fillStyle = '#112a4b';
        c.font = `bold ${Math.max(10, Math.round(1.45 * s))}px ${fontFamily}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(moduleAt(i, dir === 1 ? 'S' : 'W').tag, xx, y);
      }
      continue;
    }
    for (let k = -2; k <= 2; k++) {
      rect('#de7900', gCenter + x, y + (0.52 * k + 0.17) * s, 2.2 * s, 0.27 * s);
      rect('#ffdd25', gCenter + x, y + 0.52 * k * s, 2.2 * s, 0.25 * s);
    }
    rect('#16304d', gCenter - x, y, 2.6 * s, 2.5 * s);
    rect('#108bff', gCenter - x, y, 1.91 * s, 1.93 * s);
    rect('#90f6ff', gCenter - x, y, 1.02 * s, 1.02 * s);
  }

  if (ghost && !lobby && !run.over && ghost.d < LENGTH) {
    const z = ghost.d - run.d;
    const dist = Math.hypot(ghost.x - run.x, z, ghost.air - run.air);
    if (z > -1.5 && z < 44 && dist > 1.4) {
      const s = scale(z);
      c.save();
      c.globalAlpha = Math.min(0.55, (dist - 1.4) * 0.23, (z + 1.5) * 0.4);
      c.translate(axis(z) + ghost.x * s, screenY(z) - ghost.air * s * 0.65);
      c.rotate(ghost.yaw * 0.14);
      c.scale(s, s);
      rect('#0089ff', 0, 0, 2.1, 2.32);
      rect('#b6ffff', 0, -0.32, 1.85, 1.17);
      rect('#03408a', 0, -0.38, 1.63, 0.8);
      if (ghost.route[1] === 'S') rect('#5fe8ff', 0, -0.3, 5.5, 0.52);
      for (const side of [-1, 1]) {
        rect('#03408a', side * 1.1, 0.52, 0.59, 1.13);
        rect('#66ffff', side * 0.62, 0.73, 0.42, 0.23);
      }
      c.restore();
    }
  }

  // v4.0.0 AI Rival Brick Trucks & Twin Homing Rocket Missiles
  if (!lobby && run.build && Array.isArray(run.rivals) && run.rivals.length) {
    const visibleRivals = run.rivals
      .filter((r) => (!r.wrecked || r.wreckAge < 1.2) && r.d - run.d > -1.5 && r.d - run.d < 50)
      .sort((a, b) => b.d - a.d);
    for (const r of visibleRivals) {
      const z = r.d - run.d;
      const s = scale(z);
      const lift = r.wrecked ? Math.max(0, 4.2 * r.wreckAge - 9.2 * r.wreckAge * r.wreckAge) : 0;
      const rx = axis(z) + (r.x + (r.wrecked ? (r.id % 2 ? 1 : -1) * r.wreckAge * 4.2 : 0)) * s;
      const ry = screenY(z) - (r.air + lift) * s * 0.65;
      const bodyHex = cssHex(r.color);
      const accentHex = cssHex(r.accent);
      // Ground shadow
      if (!r.wrecked) {
        rect('rgba(16,32,60,0.34)', rx, screenY(z) + s * 0.68, s * 2.4, s * 0.42);
      }
      c.save();
      c.translate(rx, ry);
      if (r.wrecked) c.rotate(r.wreckAge * 7.2);
      else c.rotate(r.yaw * 0.14);
      c.scale(s, s);
      rect('#15223d', 0, 0.1, 2.18, 2.16);
      rect(bodyHex, 0, -0.08, 2.1, 1.9);
      rect('#fff8e2', 0, -0.1, 0.34, 1.85);
      rect('#122444', 0, -0.25, 1.56, 0.98);
      rect('#5ee8ff', 0, -0.52, 1.38, 0.24);
      rect(accentHex, 0, -0.92, 1.85, 0.26);
      for (const side of [-1, 1]) {
        rect('#15223d', side * 1.05, 0.5, 0.5, 0.9);
        rect('#ff2b3d', side * 0.62, 0.72, 0.36, 0.2);
      }
      c.restore();
      if (!r.wrecked && z > 2 && z < 23 && s >= 8.5) {
        const tagY = ry - s * 1.65;
        if (tagY > h * 0.37) {
          rect('#10274c', rx, tagY, s * 2.55, s * 0.72);
          rect(accentHex, rx, tagY - s * 0.28, s * 2.35, s * 0.12);
          c.fillStyle = '#ffffff';
          c.font = `bold ${Math.max(8, Math.round(s * 0.54))}px ${fontFamily}`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(r.nameZh, rx, tagY + s * 0.04);
        }
      }
    }
  }
  if (!lobby && Array.isArray(run.missiles) && run.missiles.length) {
    for (const m of run.missiles) {
      if (!m.alive) continue;
      const z = m.d - run.d;
      if (z < -1 || z > 54) continue;
      const s = scale(z);
      const mx = axis(z) + m.x * s;
      const my = screenY(z) - m.y * s * 0.65;
      rect('#ff8018', mx, my + 0.62 * s, 0.42 * s, 1.25 * s);
      rect('#ffef55', mx, my + 0.48 * s, 0.24 * s, 0.75 * s);
      rect('#fff8eb', mx, my, 0.42 * s, 0.94 * s);
      rect('#ff3b2f', mx, my - 0.56 * s, 0.36 * s, 0.4 * s);
      // Lock-on target reticle if homing onto a rival
      if (m.targetRivalId !== null) {
        const tgt = run.rivals?.find((r) => r.id === m.targetRivalId && !r.wrecked);
        if (tgt && tgt.d - run.d > 0 && tgt.d - run.d < 50) {
          const tz = tgt.d - run.d;
          const ts = scale(tz);
          const tx = axis(tz) + tgt.x * ts;
          const ty = screenY(tz) - tgt.air * ts * 0.65;
          const rw = ts * 2.6;
          rect('#ff3b2f', tx, ty - rw * 0.52, rw * 0.7, ts * 0.16);
          rect('#ff3b2f', tx, ty + rw * 0.52, rw * 0.7, ts * 0.16);
        }
      }
    }
  }

  // High-speed Nitro Overdrive edge speed streaks (zero gradients, ultra-fast)
  if (!lobby && run.nitroActive) {
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const frac = ((clock * 4.5 + i * 0.27) % 1);
      const sx = side < 0 ? w * (0.04 + (i % 3) * 0.035) : w * (0.96 - (i % 3) * 0.035);
      const sy = horizon + frac * (h - horizon);
      rect(i % 2 ? '#42f6ff' : '#ffe44d', sx, sy, 3, 18 + frac * 32);
    }
  }

  const size = lobby ? Math.min(w / 10, h / 7) : base;
  const x = center + run.x * base;
  const y = (lobby ? 0.51 : 0.71) * h;
  if (lobby) {
    rect('#172743', x, y + size * 1.14, size * 3.9, size * 0.45);
    rect(palette?.rail ?? '#f09109', x, y + size * 0.94, size * 4.24, size * 0.4);
    rect(palette?.color ?? '#ffde37', x, y + size * 0.74, size * 4.24, size * 0.35);
    for (let j = -6; j <= 6; j++) {
      rect(j % 2 ? '#ffffff' : '#18345a', x + size * j * 0.29, y + size * 0.89, size * 0.29, size * 0.12);
    }
  }
  if (omitCar || run.crashed) return;

  const body = paints[Number(run.build?.design[0] ?? 0)] || paints[0];
  rect('#b39878', x, y + size * 0.82, size * 2.85, size * 0.18);
  c.save();
  c.translate(x, y - run.air * base * 0.65 + Math.sin(clock * 4) * size * 0.035);
  c.rotate(lobby ? angle : 0.14 * run.yaw);
  if (!lobby && run.trickArmed) drawTrick(c, run, size);
  c.scale(size, size);
  if (run.wings) {
    rect('#182446', 0, -0.28, 5.8, 0.65);
    rect('#ffdc15', 0, -0.39, 5.7, 0.54);
    for (const side of [-1, 1]) rect('#ff2943', side * 2.78, -0.6, 0.28, 0.72);
  }
  if (run.float) {
    for (const side of [-1, 1]) {
      rect('#135ace', side * 1.57, 0, 0.56, 2.5);
      rect('#35e9ff', side * 1.57, -0.2, 0.56, 1.96);
      rect('#ffffff', side * 1.57, 0.39, 0.58, 0.18);
    }
  }
  if (run.wheels === 1) rect('#132441', 0, 1, 0.78, 1);
  let wheel = 0;
  for (const side of [-1, 1]) {
    for (const row of [-0.73, 0.49]) {
      if (run.wheels === 1 || ++wheel > run.wheels) continue;
      rect(fitted === 'wide' ? '#084bb4' : '#152846', side * 1.04, row, fitted === 'wide' ? 0.95 : 0.55, 0.94);
      rect('#384962', side * 1.04, row - 0.24, 0.52, 0.15);
    }
    if (fitted === 'spring') {
      for (let j = 0; j < 4; j++) rect('#ffbf00', side * 1.24, j * 0.18 - 0.44, 0.43, 0.11);
    }
  }
  rect('#a8223f', 0, 0, 2.15, 2.12);
  rect(body, 0, -0.15, 2.15, 1.94);
  rect('#ffffff', 0, -0.22, 0.39, 1.97);
  rect('#102749', 0, -0.25, 1.66, 1.14);
  rect('#4ecfff', 0, -0.59, 1.46, 0.27);
  rect('#ffb600', 0, 0.37, 2.26, 0.33);
  for (const s of [-1, 1]) {
    rect('#e42827', s * 0.81, -1.17, 0.32, 0.16);
    rect('#ff7061', s * 0.81, -1.24, 0.32, 0.06);
    rect('#ffe568', s * 0.82, 0.29, 0.32, 0.12);
    rect('#fff5bf', s * 0.73, 0.75, 0.46, 0.24);
  }
  if (run.build) {
    drawChassis(c, run.chassis);
    for (let i = 0; i < 15; i++) {
      const bx = ((i % 5) - 2) * 0.32;
      const by = Math.floor(i / 5) * 0.27 - 0.82;
      for (let k = 0; k < +run.build.design[i + 1]; k++) {
        rect([body, '#ffffff', '#ffcd08'][k], bx, by - k * 0.17, 0.3, 0.255);
      }
    }
  }
  if (run.turbine || run.nitroActive) {
    for (const side of [-1, 1]) {
      const fLen = run.nitroActive ? 1.18 : 0.61;
      if (run.turbine) rect('#182439', side * 0.55, 0.91, 0.55, 0.58);
      rect(run.nitroActive ? '#18f5ff' : '#ff681b', side * 0.55, 1.22 + (run.nitroActive ? 0.22 : 0), run.nitroActive ? 0.54 : 0.42, fLen);
      rect('#ffed22', side * 0.55, 1.31, 0.28, fLen * 0.85 + 0.3 * Math.sin(clock * 28));
    }
  }
  if (run.nitroActive && !lobby) {
    rect('#1ef5ff', 0, -1.38, 2.58, 0.36);
    rect('#ffe033', 0, -1.52, 2.16, 0.14);
  }
  if (run.braking && !lobby) {
    for (const side of [-1, 1]) {
      rect('#ff2b3d', side * 0.76, 0.92, 0.52, 0.26);
    }
  }
  if (run.magnet) {
    rect('#701bd1', 0, 0.73, 1.22, 0.32);
    for (const side of [-1, 1]) {
      rect('#b858ff', side * 0.46, 0.37, 0.32, 0.79);
      rect('#ffffff', side * 0.46, 0.01, 0.33, 0.27);
    }
  }
  if (badge) {
    const metal = ['', '#fa9758', '#d5eeff', '#ffd10c'][badge];
    for (const side of [-1, 1]) {
      for (let i = 0; i < badge; i++) {
        rect(metal, side * (0.45 - i * 0.08), -1.02 + i * 0.13, 0.58 - i * 0.12, 0.09);
      }
    }
    rect('#0b2041', 0, -0.97, 0.48, 0.48);
    rect(metal, 0, -0.97, 0.36, 0.36);
    if (badge === 3) rect('#ff3351', 0, -0.97, 0.19, 0.19);
  }
  c.restore();
}

// 结合真实 3D 预渲染 PNG 图集（cars.png / fleet_0.png / fleet_1.png / track.png / vertical.png）
// 与 CanvasTrack 实时赛道投影的高保真舞台渲染器
export class RallyStageRenderer {
  constructor() {
    this.pieces = [];
    this.snap = 0;
    this.clock = 0;
    this.shake = 0;
    this.shakeAmp = 0;
  }

  reset() {
    this.pieces = [];
    this.snap = 0;
    this.shake = 0;
    this.shakeAmp = 0;
  }

  punchShake(amp = 0.32, duration = 0.28) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shake = Math.max(this.shake, duration);
  }

  effect(event) {
    const part = event === 'spring' || event === 'wide' || event === 'paint' || event === 'booster';
    const heavy = event === 'takedown' || event === 'nitroSmash' || event === 'missileHit' || event === 'smash';
    const burst = part || event === 'hit' || event === 'trickLand' || heavy;
    const n =
      event === 'finish'
        ? 72
        : event === 'takedown'
          ? 36
          : event === 'nitroSmash' || event === 'smash'
            ? 28
            : event === 'missileHit'
              ? 24
              : burst
                ? 20
                : event === 'brick'
                  ? 5
                  : 10;
    if (part || event === 'manualJump') this.snap = 0.42;
    if (event === 'takedown') this.punchShake(0.42, 0.32);
    else if (event === 'nitroSmash' || event === 'missileHit') this.punchShake(0.28, 0.22);
    else if (event === 'hit') this.punchShake(0.26, 0.2);
    else if (event === 'smash') this.punchShake(0.46, 0.42);
    for (let i = 0; i < n && this.pieces.length < 110; i++) {
      this.pieces.push({
        x: 0,
        y: 0,
        vx: (Math.random() - 0.5) * (heavy ? 14 : 10),
        vy: -Math.random() * (heavy ? 9.5 : 7) - 1.2,
        age: 0,
        color:
          event === 'finish'
            ? ['#ffd302', '#04ebff', '#ff554e', '#87ff72'][i % 4]
            : event === 'nitroStart' || event === 'nearMiss'
              ? ['#1ef5ff', '#ffe44d', '#ffffff'][i % 3]
              : event === 'takedown'
                ? ['#ff6b1a', '#ffe033', '#1ef5ff', '#ffffff'][i % 4]
                : event === 'missileFire' || event === 'missileHit' || event === 'booster'
                  ? ['#ff5522', '#ffbe22', '#ffffff'][i % 3]
                  : event === 'nitroSmash'
                    ? ['#ff3b30', '#ffe033', '#ffffff'][i % 3]
                    : i % 2
                      ? '#ffffff'
                      : event === 'wide' || event === 'boost'
                        ? '#40dcff'
                        : event === 'hit'
                          ? '#ff342a'
                          : event === 'paint'
                            ? ['#ff253f', '#00bc8c', '#8944f3', '#ff9410'][i % 4]
                            : '#ffda08',
      });
    }
  }

  render(c, w, h, run, lobby, preview, angle, dt, fontFamily = 'sans-serif', ghost = null, forceTurntable = false) {
    this.clock += dt;
    this.snap = Math.max(0, this.snap - dt);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      if (this.shake === 0) this.shakeAmp = 0;
    }
    const atlases = getAtlases();
    const wide = w >= h * 1.13;
    const bg = wide ? atlases.track : atlases.vertical;
    const paint = Number(run.build?.design?.[0] ?? 0);
    const fleetMode = !!run.build && !lobby;
    const fleetSheet = fleetMode ? (paint < 2 ? atlases.fleet0 : atlases.fleet1) : null;
    // Keep gorgeous 3D turntable sprite on classic Coral Bay lobby even when Booster/Blueprint is equipped!
    const customLobbyCar = !forceTurntable && !!run.build && lobby && (!!run.stage || !!run.build.course);
    const art = run.crashed
      ? null
      : fleetMode
        ? fleetSheet
        : customLobbyCar
          ? null
          : atlases.cars;

    const shakeMag = this.shake > 0 ? this.shakeAmp * (this.shake / 0.32) * Math.min(w, h) * 0.022 : 0;
    const shakeX = shakeMag ? Math.sin(this.clock * 85) * shakeMag : 0;
    const shakeY = shakeMag ? Math.cos(this.clock * 73) * shakeMag * 0.7 : 0;

    c.save();
    if (shakeMag) c.translate(shakeX, shakeY);

    const size = Math.min(w / 16, h / 10);
    let x = (wide ? w * 0.685 : w * 0.5) + (lobby ? 0 : run.x * size);
    let y = lobby ? h * (wide ? 0.465 : 0.515) : h * 0.675 - run.air * size * 0.66;
    let sw = lobby ? Math.min(w * (wide ? 0.48 : 0.96), h * (wide ? 0.84 : 0.48)) : size * 3.97;

    const useStaticTurntable = lobby && bg && !run.stage && !run.build?.course && (art || forceTurntable);
    if (useStaticTurntable) {
      // 等比 cover 铺满 100% 视口，确保四边无黑条、无非等比拉伸
      const cr = coverRect(w, h, bg.width, bg.height, wide ? 0.62 : 0.5, 0.5);
      c.drawImage(bg, cr.x, cr.y, cr.w, cr.h);
      // 锁死 3D 赛车中心到真实背景转盘上
      x = cr.x + cr.w * (wide ? 0.685 : 0.5);
      y = cr.y + cr.h * (wide ? 0.47 : 0.52);
      sw = Math.min(cr.w * (wide ? 0.48 : 0.86), cr.h * (wide ? 0.82 : 0.45));
      for (let i = 0; i < 12; i++) {
        const px = (((i * 101 + 0.8 * this.clock) % 139) / 139) * w;
        const py = h * ((wide ? 0.08 : 0.36) + (0.12 * (i % 5)) / 5);
        c.fillStyle = `rgba(228,255,255,${(0.3 + 0.28 * Math.cos(this.clock * 3 + i)).toFixed(2)})`;
        c.fillRect(px, py, sw * 0.032, 2);
      }
    } else {
      drawTrack(c, w, h, run, lobby, preview, 0.08 * Math.sin(this.clock * 1.4 + angle), this.clock, !!art, fontFamily, ghost);
    }

    const kick = Math.sin((this.snap * Math.PI) / 0.42);
    const frameLobby =
      (preview === 'spring' ? 20 : 0) +
      (((Math.round(((angle + 0.245 * Math.sin(this.clock * 0.63)) * 10) / Math.PI) % 20) + 20) % 20);
    const frameRace =
      40 +
      (run.part === 'wide' ? 8 : run.part === 'spring' ? 16 : 0) +
      clamp(4 - Math.round(run.yaw * 4), 0, 7);
    const frame = lobby ? frameLobby : frameRace;

    if (art) {
      c.save();
      c.translate(x, y + size * (0.039 * Math.sin(this.clock * (lobby ? 3 : 13)) - 0.36 * kick));
      if (lobby || run.air <= 0.03) {
        c.save();
        c.translate(0, sw * 0.236);
        c.scale(sw, sw * 0.23);
        c.fillStyle = 'rgba(24,28,55,0.28)';
        c.beginPath();
        c.arc(0, 0, 0.365, 0, Math.PI * 2);
        c.fill();
        c.restore();
      } else if (run.jumpTimer > 0) {
        // Hydraulic jump shock ring below airborne car
        c.fillStyle = 'rgba(255,220,50,0.45)';
        c.fillRect(-sw * 0.28, sw * 0.36, sw * 0.56, sw * 0.08);
      }
      c.rotate(lobby ? 0 : 0.073 * run.yaw);
      if (!lobby && run.trickArmed) drawTrick(c, run, size);

      if (fleetMode && run.build && fleetSheet) {
        const id = spriteIndex(run.route, run.hits, paint);
        const local = id % 90;
        const sc = size / 27;
        c.scale(sc, sc);
        // Nitro Overdrive cyan-gold ramming shield prow & twin cyan exhaust flames on 3D fleet sprite
        if (run.nitroActive) {
          c.fillStyle = '#1ef5ff';
          c.fillRect(-48, -56, 96, 12);
          c.fillStyle = '#ffe033';
          c.fillRect(-38, -62, 76, 6);
        }
        c.drawImage(fleetSheet, (local % 10) * 192, Math.floor(local / 10) * 144, 192, 144, -96, -72, 192, 144);
        if (run.chassis) {
          c.save();
          c.scale(27, 27);
          drawChassis(c, run.chassis);
          c.restore();
        }
        const roof = run.route ? (run.wheels === 1 ? -44 : -36) : -22;
        for (let i = 0; i < 15; i++) {
          for (let n = 0; n < +run.build.design[i + 1]; n++) {
            c.fillStyle = [paints[paint], '#ffffff', '#ffcd22'][n];
            const dx = ((i % 5) - 2) * 8 - 4;
            const dy = roof + Math.floor(i / 5) * 5 - n * 5;
            c.fillRect(dx, dy, 8, 6);
            c.fillStyle = 'rgba(255,255,255,0.5)';
            c.fillRect(dx, dy, 8, 1);
          }
        }
        if (run.nitroActive) {
          const fl = 24 + 12 * Math.sin(this.clock * 32);
          for (const side of [-1, 1]) {
            c.fillStyle = '#18f5ff';
            c.fillRect(side * 16 - 7, 24, 14, fl);
            c.fillStyle = '#ffed22';
            c.fillRect(side * 16 - 4, 24, 8, fl * 0.65);
          }
        } else if (run.braking) {
          for (const side of [-1, 1]) {
            c.fillStyle = '#ff2b3d';
            c.fillRect(side * 22 - 7, 22, 14, 7);
          }
        }
      } else {
        c.drawImage(
          art,
          (frame % 8) * 256,
          Math.floor(frame / 8) * 224,
          256,
          224,
          -sw / 2,
          -sw * 0.4375,
          sw,
          sw * 0.875,
        );
        // 3D turntable custom roof bricks + glowing golden Twin Rocket Booster pod!
        if (lobby && run.build && run.build.design !== STOCK) {
          const stud = sw * 0.036;
          const roofY = -sw * 0.22;
          for (let i = 0; i < 15; i++) {
            const count = +run.build.design[i + 1];
            for (let n = 0; n < count; n++) {
              const bx = ((i % 5) - 2) * stud * 1.05;
              const by = roofY + (Math.floor(i / 5) - 1) * stud * 0.62 - n * stud * 0.65;
              c.fillStyle = ink;
              c.fillRect(bx - stud * 0.56, by - stud * 0.42, stud * 1.12, stud * 0.88);
              c.fillStyle = [paints[paint], '#ffffff', '#ffdc32'][n];
              c.fillRect(bx - stud * 0.46, by - stud * 0.34, stud * 0.92, stud * 0.7);
            }
          }
          if (hasBoosterMounted(run.build.design)) {
            const pulse = 1 + 0.14 * Math.sin(this.clock * 14);
            for (const side of [-1, 1]) {
              const rx = side * stud * 1.9;
              const ry = roofY - stud * 1.45;
              c.fillStyle = ink;
              c.fillRect(rx - stud * 0.75, ry - stud * 0.85, stud * 1.5, stud * 1.95);
              c.fillStyle = '#ff6b1a';
              c.fillRect(rx - stud * 0.58, ry - stud * 0.68, stud * 1.16, stud * 1.55);
              c.fillStyle = '#ffdc32';
              c.fillRect(rx - stud * 0.42, ry - stud * 0.95, stud * 0.84, stud * 0.48);
              c.fillStyle = '#42f6ff';
              c.fillRect(rx - stud * 0.32, ry + stud * 0.92, stud * 0.64, stud * 0.72 * pulse);
            }
          }
        }
      }
      c.restore();
    }

    // Slow-mo castle smash cinematic golden impact edge bars
    if (!lobby && run.smashed > 0 && run.smashAge < CASTLE_SLOWMO_DURATION) {
      const k = 1 - run.smashAge / CASTLE_SLOWMO_DURATION;
      c.fillStyle = `rgba(255,220,50,${(0.24 * k).toFixed(2)})`;
      c.fillRect(0, 0, w, Math.max(4, h * 0.03 * k));
      c.fillRect(0, h - Math.max(4, h * 0.03 * k), w, Math.max(4, h * 0.03 * k));
    }

    // ABS 积木碎屑粒子
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.age += dt;
      if (p.age > 0.84) {
        this.pieces.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.vy += 12 * dt;
      p.y += p.vy * dt;
      const s = size * (lobby ? 1.55 : 1);
      c.save();
      c.translate(x + p.x * s, y + p.y * s);
      c.rotate(p.age * 7 + i);
      c.fillStyle = p.color;
      c.fillRect(-s * 0.09, -s * 0.065, s * 0.18, s * 0.13);
      c.restore();
    }

    c.restore();
    return { carX: x, carY: y, carW: sw };
  }
}

// 风格化漫画 UI 绘制器（原版 RallyPaint 升级：支持随包字体、零每帧渐变、零文字压扁）
export class RallyPaint {
  constructor(c) {
    this.c = c;
    this.u = 1;
    this.font = 'sans-serif';
    this.buttons = [];
  }

  hit(x, y, w, h, tap) {
    this.buttons.push({ x, y, w, h, tap });
  }

  tap(x, y, id) {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2) {
        b.tap(id);
        return true;
      }
    }
    return false;
  }

  rect(x, y, w, h, color, radius = 10) {
    if (w <= 0 || h <= 0) return;
    const c = this.c;
    const a = x - w / 2;
    const b = y - h / 2;
    const r = Math.min(radius * this.u, h / 2, w / 2);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(a + r, b);
    c.lineTo(a + w - r, b);
    c.quadraticCurveTo(a + w, b, a + w, b + r);
    c.lineTo(a + w, b + h - r);
    c.quadraticCurveTo(a + w, b + h, a + w - r, b + h);
    c.lineTo(a + r, b + h);
    c.quadraticCurveTo(a, b + h, a, b + h - r);
    c.lineTo(a, b + r);
    c.quadraticCurveTo(a, b, a + r, b);
    c.closePath();
    c.fill();
  }

  // 等比缩字，不传 fillText maxWidth 避免压扁字形
  text(value, x, y, size, color = '#ffffff', stroke = 0, maxWidth) {
    const c = this.c;
    const str = String(value ?? '');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let px = Math.max(9, Math.round(size * this.u));
    c.font = `bold ${px}px ${this.font}`;
    if (maxWidth && maxWidth > 0 && c.measureText) {
      const measured = c.measureText(str).width;
      if (measured > maxWidth) {
        px = Math.max(9, Math.floor((px * maxWidth) / measured));
        c.font = `bold ${px}px ${this.font}`;
      }
    }
    if (stroke && c.strokeText) {
      c.lineJoin = 'round';
      c.lineWidth = Math.max(1.5, stroke * this.u);
      c.strokeStyle = ink;
      c.strokeText(str, x, y);
    }
    c.fillStyle = color;
    c.fillText(str, x, y);
  }

  badge(x, y, w, h, color = ink, edge = '#ffffff', r = 13) {
    const u = this.u;
    this.rect(x, y + 3 * u, w, h, 'rgba(23,49,90,0.44)', r);
    this.rect(x, y, w, h, edge, r);
    this.rect(x, y, w - 4 * u, h - 4 * u, color, Math.max(2, r - 2));
  }

  // 双色带漫画光泽按钮（替代每帧 createLinearGradient，零性能热点与透明渗透）
  face(x, y, w, h, style = 'gold', active = false) {
    const [hi, base, rim] =
      style === 'gold'
        ? ['#ffe956', '#ffc222', '#cb7706']
        : style === 'blue'
          ? ['#6eeaff', '#0dbbf8', '#0470ca']
          : style === 'cyan'
            ? ['#8cfbff', '#1ce3ff', '#0587c8']
            : style === 'orange'
              ? ['#ffab54', '#ff6418', '#b82d06']
              : style === 'red'
                ? ['#ff7e88', '#e83446', '#9a1026']
                : style === 'green'
                  ? ['#6bffb3', '#15d17d', '#06824d']
                  : ['#305886', '#18345c', '#091e40'];
    const u = this.u;
    const r = Math.min((h / u) * 0.34, 16);
    if (active) this.rect(x, y + u, w + 8 * u, h + 9 * u, '#ffffff', r + 5);
    this.rect(x, y + 5 * u, w, h, 'rgba(0,22,56,0.24)', r);
    this.rect(x, y + 1.5 * u, w, h + 3 * u, ink, r);
    this.rect(x, y, w - 5 * u, h - 5 * u, rim, Math.max(2, r - 2));
    this.rect(x, y - 2 * u, w - 5 * u, h - 9 * u, style === 'dark' ? '#9bb8df' : '#fff9d5', Math.max(2, r - 2));
    const innerW = Math.max(4, w - 5 * u);
    const innerH = Math.max(4, h - 11 * u);
    this.rect(x, y - u, innerW, innerH, base, Math.max(2, r - 2));
    this.rect(x, y - u - innerH * 0.22, innerW - 2 * u, innerH * 0.44, hi, Math.max(2, r - 3));
  }

  bar(x, y, w, h, frac, bg = ink, fill = sun, radius = 6) {
    const f = clamp(frac, 0, 1);
    this.rect(x, y, w, h, bg, radius);
    const pad = Math.min(2 * this.u, h * 0.22);
    const iw = Math.max(0, (w - pad * 2) * f);
    if (iw > 1) {
      this.rect(x - (w - pad * 2) / 2 + iw / 2, y, iw, Math.max(2, h - pad * 2), fill, Math.max(1, radius - 2));
    }
  }

  button(label, x, y, w, h, tap, style = 'gold', size = 17, iconName) {
    this.face(x, y, w, h, style);
    const color = style === 'dark' ? '#ffffff' : ink;
    const tail = iconName === 'arrow';
    const d = size * this.u;
    const ty = y - this.u;
    if (iconName) {
      this.icon(iconName, x + (tail ? 1 : -1) * (label.length / 2 + 0.28) * d, ty, 1.15 * d, color);
    }
    this.text(
      label,
      x + (iconName ? (tail ? -0.72 : 0.72) * d : 0),
      ty,
      size,
      color,
      0,
      w - 16 * this.u - (iconName ? 1.5 * d : 0),
    );
    this.hit(x, y, w, h, tap);
  }

  icon(name, x, y, width, color = '#ffffff') {
    const c = this.c;
    if (!c.stroke) return;
    c.save();
    c.translate(x, y);
    c.scale(width / 24, width / 24);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = color;
    c.fillStyle = color;
    c.lineWidth = 2.4;
    const line = (...pts) => {
      c.beginPath();
      c.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.stroke();
    };
    switch (name) {
      case 'center':
        c.lineWidth = 3;
        line(-10, -6, -5, 0, -10, 6);
        line(10, -6, 5, 0, 10, 6);
        line(0, -9, 0, 9);
        break;
      case 'back':
      case 'arrow':
        if (name === 'back') c.rotate(Math.PI);
        c.lineWidth = 3.6;
        line(-8, 0, 8, 0);
        line(2, -6, 8, 0, 2, 6);
        break;
      case 'pause':
        line(-4, -7, -4, 7);
        line(4, -7, 4, 7);
        break;
      case 'check':
        line(-8, 0, -2, 6, 8, -6);
        break;
      case 'brick':
        line(-10, -3, 0, -8, 10, -3, 0, 2, -10, -3, -10, 4, 0, 9, 10, 4, 10, -3);
        line(0, 2, 0, 9);
        line(-3, -3, -2, -4);
        line(2, -4, 3, -5);
        break;
      case 'spring':
        line(-9, -9, 9, -9);
        line(-9, 9, 9, 9);
        line(-7, 5, 7, 1, -7, -2, 7, -6);
        break;
      case 'wide':
        for (const radius of [10, 5]) {
          c.beginPath();
          for (let j = 0; j <= 24; j++) {
            c.lineTo(radius * Math.cos((Math.PI * j) / 12), radius * Math.sin((Math.PI * j) / 12));
          }
          c.stroke();
        }
        for (let j = 0; j < 4; j++) {
          line(0, -10, 0, -7);
          c.rotate(Math.PI / 2);
        }
        break;
      case 'heart':
        c.beginPath();
        c.moveTo(0, 10);
        c.lineTo(-9, 1);
        c.quadraticCurveTo(-13, -5, -8, -8);
        c.quadraticCurveTo(-4, -11, 0, -6);
        c.quadraticCurveTo(4, -11, 8, -8);
        c.quadraticCurveTo(13, -5, 9, 1);
        c.closePath();
        c.fill();
        break;
      case 'flag':
        line(-8, 9, -8, -8);
        c.beginPath();
        c.moveTo(-8, -8);
        c.quadraticCurveTo(-5, -11, 0, -8);
        c.quadraticCurveTo(5, -5, 9, -9);
        c.lineTo(9, 2);
        c.quadraticCurveTo(4, 6, 0, 3);
        c.quadraticCurveTo(-4, 0, -8, 3);
        c.closePath();
        c.fill();
        break;
      case 'trophy':
        line(-6, -7, -10, -7, -9, -2, -5, 0);
        line(6, -7, 10, -7, 9, -2, 5, 0);
        c.beginPath();
        c.moveTo(-6, -9);
        c.lineTo(6, -9);
        c.lineTo(6, -3);
        c.quadraticCurveTo(6, 3, 0, 3);
        c.quadraticCurveTo(-6, 3, -6, -3);
        c.lineTo(-6, -9);
        c.stroke();
        line(0, 3, 0, 8);
        line(-4, 9, 4, 9);
        break;
      case 'paint':
        c.beginPath();
        c.arc(0, 0, 8, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.arc(-3, -2, 2, 0, Math.PI * 2);
        c.arc(3, -2, 2, 0, Math.PI * 2);
        c.arc(0, 3, 2, 0, Math.PI * 2);
        c.fill();
        break;
      case 'nitro':
        c.beginPath();
        c.moveTo(2, -10);
        c.lineTo(-7, 1);
        c.lineTo(0, 1);
        c.lineTo(-2, 10);
        c.lineTo(7, -1);
        c.lineTo(0, -1);
        c.closePath();
        c.fill();
        break;
      case 'missile':
      case 'rocket':
        c.beginPath();
        c.moveTo(7, -7);
        c.lineTo(3, 1);
        c.lineTo(-1, -3);
        c.closePath();
        c.fill();
        line(-7, 7, 5, -5);
        line(-6, 1, -2, 1, -2, 6);
        break;
      case 'jump':
        c.lineWidth = 3.2;
        line(0, 8, 0, -7);
        line(-6, -1, 0, -7, 6, -1);
        line(-7, 9, 7, 9);
        break;
      case 'brake':
        c.lineWidth = 3.2;
        line(-6, -5, 0, 1, 6, -5);
        line(-6, 2, 0, 8, 6, 2);
        break;
      case 'crown':
        c.beginPath();
        c.moveTo(-9, 7);
        c.lineTo(-7, -5);
        c.lineTo(-2, 0);
        c.lineTo(0, -7);
        c.lineTo(2, 0);
        c.lineTo(7, -5);
        c.lineTo(9, 7);
        c.closePath();
        c.fill();
        break;
    }
    c.restore();
  }

  checkers(x, y, size) {
    const c = this.c;
    c.save();
    c.translate(x, y);
    c.transform(1, 0, -0.3, 1, 0, 0);
    this.rect(0, this.u, size * 1.53 + 4 * this.u, size + 6 * this.u, ink, 4);
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 6; i++) {
        if ((i + j) % 2 === 0) {
          c.fillStyle = '#ffffff';
          c.fillRect(((i - 3) * size) / 4, ((j - 2) * size) / 4, size / 4, size / 4);
        }
      }
    }
    c.restore();
  }
}
