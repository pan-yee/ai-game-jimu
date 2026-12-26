import { paints, moduleAt } from './Workshop';
import { CASTLE, BRIDGE, GATES, LENGTH, Part, RallyRun, sideOfSpring } from './RallyRun';
import { roadX } from './Road';
import { cssHex, worlds } from './TourWorlds';
import type { GhostFrame } from './TimeTrial';

const palettes = worlds.map((w) => ({
  sky: w.sky.map(cssHex), sea: w.sea.map(cssHex), road: w.road.map(cssHex),
  rail: cssHex(w.rail), mark: cssHex(w.mark), castle: w.castle.map(cssHex), color: w.color, ink: w.ink,
}));
const strikeLanes = new WeakMap<RallyRun, number>();

type Rect = (color: string, x: number, y: number, width: number, height: number) => void;

function island(rect: Rect, world: number, index: number, x: number, y: number, unit: number) {
  const { ink, color, rail } = palettes[world];
  const tile: Rect = (color, u, v, w, h) => rect(color, x + u * unit, y - v * unit, w * unit, h * unit);
  const large = index % 3 === 0;
  if (world === 7) {
    for (let i = -2; i <= 2; i++)
      tile(i % 2 ? '#ffbe71' : '#f97791', 0, 4 + i * 1.06, 5.24 - i * i * 0.66, 1.08);
    for (let i = -6; i <= 6; i++) tile('#96faff', i * 0.6, 4 + i * 0.21, 0.62, 0.52);
    return;
  }
  tile(ink, 0, 0.22, 7.1, 1.42);
  tile(color, 0, 0.86, 7.47, 0.66);
  if (world === 1 || world === 5) {
    if (world === 5) {
      for (let j = -1; j <= 1; j++) {
        const h = 4.84 + Math.sin(index + j) * 2;
        tile(j ? '#477de3' : '#277ccc', j * 1.7, 1 + h / 2, 1.62, h);
        tile(color, j * 1.7, h + 1, 1.62, 0.38);
      }
    } else {
      for (const side of [-1, 1]) {
        tile(ink, side * 1.66, 1.85, 0.54, 1.47);
        for (let j = 0; j < 4; j++) {
          const v = 2.36 + j + side * 0.38;
          tile('#167477', side * 1.66, v, 3.72 - j * 0.82, 0.86);
          tile('#f0ffff', side * 1.66, v + 0.51, 3.45 - j * 0.82, 0.46);
        }
      }
    }
  } else if (world === 2) {
    if (large) {
      for (let j = 0; j < 7; j++)
        tile(j % 2 ? '#d67932' : '#ffc156', 0, j * 0.79 + 1.52, 7.49 - j * 1.03, 0.83);
      tile(ink, 0, 2, 1.42, 1.98);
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
    tile(ink, 0, 6.37, 7.69, 0.49);
  } else if (large) {
    tile('#18845f', 0, 3.58, 5.44, 5.14);
    tile(color, 0, 6.19, 6.08, 0.7);
    for (const j of [-1, 1]) tile('#ffe362', j * 1.24, 4.55, 1.15, 0.56);
    tile(ink, 0, 2.24, 2.79, 1.93);
    tile('#69fffa', 0, 1.02, 1.51, 2.96);
  } else {
    tile('#673746', 0, 2.67, 0.86, 3.32);
    tile(rail, 0, 4.51, 6.44, 1.89);
    tile(color, 0, 5.98, 4.1, 1.28);
    for (const j of [-1, 1]) tile(color, j, 6.77, 0.62, 0.34);
  }
}

// Both the atlas and the procedural car can draw this in local car units.
// Keep the centre open for the player's roof, badge and rear power-ups.
export function drawChassis(c: CanvasRenderingContext2D, chassis: number) {
  if (!chassis) return;
  const block: Rect = (color, x, y, w, h) => {
    c.fillStyle = color;
    c.fillRect(x - w / 2, y - h / 2, w, h);
  };
  const ink = '#111a32';
  for (const side of [-1, 1]) {
    if (chassis === 1) {
      block(ink, side * 1.24, -0.01, 0.52, 0.5);
      block('#00ebff', side * 1.24, -0.06, 0.55, 0.45);
      for (const j of [-1, 0, 1]) block(ink, side * 1.23, j * 0.128 - 0.06, 0.31, 0.061);
      block('#006adf', side * 1.26, 0.94, 0.87, 0.27);
      block('#00ebff', side * 1.26, 0.86, 0.87, 0.23);
      block('#fff', side * 1.41, 0.86, 0.1, 0.23);
      block('#00ebff', side * 1.68, 0.86, 0.13, 0.43);
      block('#00ebff', side * 1.03, -1.29, 0.47, 0.12);
    } else if (chassis === 2) {
      const x = side * 1.218;
      block(ink, x, -0.9, 0.816, 0.721);
      block('#bd5b0c', x, -0.793, 0.739, 0.391);
      block('#ffb310', x, -1.084, 0.829, 0.258);
      for (const k of [-1, 1]) block('#ffe51a', x + k * 0.267, -0.93, 0.083, 0.643);
      block(ink, x, -0.911, 0.296, 0.281);
      block('#00f599', x, -0.911, 0.171, 0.173);
    } else if (chassis === 3) {
      const x = side * 1.213;
      block(ink, side * 0.952, -0.271, 0.176, 1.733);
      block('#adff19', side * 0.952, -0.271, 0.117, 1.52);
      block(ink, side * 0.952, -0.25, 0.17, 0.43);
      block('#7427cd', x, 0.66, 0.524, 0.651);
      block('#adff19', x, 0.831, 0.554, 0.49);
      block(ink, x, 0.831, 0.407, 0.358);
      block('#e055ff', x, 0.831, 0.246, 0.233);
      block('#fff', x, 0.831, 0.115, 0.11);
    }
  }
}

// Called at the car's screen-space pivot, for both procedural and atlas cars.
// The ground shadow and the player's actual lane never turn with the trick.
export function drawTrick(c: CanvasRenderingContext2D, run: RallyRun, size: number) {
  const p = run.trickProgress;
  if (!p) return;
  const phase = p * Math.PI * 2;
  const lift = Math.sin(p * Math.PI);
  const air = run.part === 'spring';
  const spin = (run.currentTerrain === 1 ? -1 : 1) * phase * p * (3 - 2 * p);
  const drift = Math.sin(phase) * lift;
  const angle = air ? spin : 0.86 * drift;
  // A short trail picks out the arc in the air, or the outside tyre on the road.
  const tint = air ? '#ffe633' : ['#ffcf75', '#64f5ff', '#e9a4ff'][run.currentTerrain];
  for (let i = 0; i < 8; i++) {
    const a = angle - Math.sign(spin) * i * 0.25;
    const x = air ? Math.cos(a) * 1.86 : -drift * (1.2 + i * 0.095);
    const y = air ? Math.sin(a) * 1.86 : 0.7 + i * 0.16;
    const d = size * lift * (0.24 - i * 0.022);
    c.fillStyle = i % 3 ? tint : '#fff';
    c.fillRect(size * x - d / 2, size * y - d / 2, d, d);
  }
  c.rotate(angle);
}

// Projection for hosts without an offscreen WebGL2 context. All positions, pickup
// heights and lane choices still come from the same simulation as the 3D scene.
export function drawTrack(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  run: RallyRun,
  lobby: boolean,
  preview: Part = 'wide',
  angle = 0,
  clock = 0,
  omitCar = false,
  studio = false,
  reducedMotion = false,
  ghost: GhostFrame | null = null,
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
  const scale = (d: number) => (base * 12) / (12 + d);
  const origin = roadX(run.d, run.build?.course);
  const axis = (z: number) => center + (roadX(run.d + z, run.build?.course) - origin) * scale(z);
  const screenY = (d: number) => horizon + (h * 0.53 * 12) / (12 + d);
  const rect = (color: string, x: number, y: number, width: number, height: number) => {
    c.fillStyle = color;
    c.fillRect(x - width / 2, y - height / 2, width, height);
  };
  const sky = palette && c.createLinearGradient?.(0, 0, 0, horizon);
  if (palette && sky) {
    sky.addColorStop(0, palette.sky[1]);
    sky.addColorStop(1, palette.sky[0]);
    c.fillStyle = sky;
    c.fillRect(0, 0, w, horizon + 1);
  } else rect(palette?.sky[1] ?? ['#80dcff', '#96bdff', '#ff995e'][biome], w / 2, h / 2, w, h);
  rect(palette?.sea[0] ?? ['#16bccb', '#70d6fd', '#fa540d'][biome], w / 2, (h + horizon) / 2, w, h - horizon);
  const night = world === 5 || world === 7;
  if (night) {
    for (let i = 0; i < 51; i++)
      rect('#d5faff', ((i * 0.618) % 1) * w, ((i * 0.277) % 1) * horizon, 1 + i % 2, 1 + i % 2);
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
      if (!night) rect('#fff', x + 30, h * 0.065, w * 0.1, h * 0.022);
      continue;
    }
    rect('#3185ae', x, horizon - h * 0.022, w * 0.17, h * 0.062);
    rect('#48a7c1', x + 8, horizon - h * 0.043, w * 0.105, h * peak);
    rect('#59b554', x + 8, horizon - h * (0.043 + peak / 2), w * 0.105, h * 0.02);
    rect('#297f51', x - 8, horizon - h * 0.045, w * 0.095, h * 0.022);
    rect('#fff', x + 30, h * 0.065, w * 0.1, h * 0.022);
  }

  // Stagger two rows of brick islands along the shore so passing scenery gives
  // a speed cue even when the car is stationary on screen.
  for (let i = Math.floor((run.d + 56) / 14); i * 14 >= run.d - 3; i--) {
    const z = 14 * i - run.d;
    const s = scale(z),
      side = i % 2 ? 1 : -1;
    const x = axis(z) + side * 12 * s,
      y = screenY(z);
    if (world !== undefined && world > 0) {
      island(rect, world, i, x, y, s);
      continue;
    }
    rect('#aaf5eb', x, y, 8 * s, 1.25 * s);
    rect('#ea9c34', x, y - 0.42 * s, 7.1 * s, 1.4 * s);
    rect('#ffdb82', x, y - 0.92 * s, 7.1 * s, 0.7 * s);
    if (i % 3 === 0) {
      for (let row = 0; row < 5; row++)
        rect(row % 2 ? '#fff' : '#ef3d32', x, y - (1.6 + row * 0.95) * s, (2.56 - row * 0.23) * s, s);
      rect('#172955', x, y - 5.9 * s, 2.1 * s, 0.3 * s);
      rect('#ffcf11', x, y - 6.45 * s, 1.42 * s, 0.86 * s);
      rect('#ef3d32', x, y - 7.12 * s, 2 * s, 0.55 * s);
    } else {
      for (let row = 0; row < 6; row++)
        rect(
          row % 2 ? '#b1672c' : '#dc8941',
          x + row * side * s * 0.1,
          y - (1.4 + row * 0.55) * s,
          0.68 * s,
          0.61 * s,
        );
      for (const k of [-1, 1]) {
        rect('#119455', x + (side * 0.48 + k * 1.9) * s, y - 4 * s, 1.8 * s, 0.7 * s);
        rect('#6dca2d', x + (side * 0.48 + k * 0.83) * s, y - 4.57 * s, 2 * s, 0.68 * s);
      }
    }
  }
  for (let d = Math.floor(run.d) + 66; d >= run.d - 5; d--) {
    const z = d - run.d;
    const center = axis(z);
    const unit = scale(z);
    const y0 = screenY(z),
      y1 = screenY(z + 1),
      y = (y0 + y1) / 2;
    const gate = GATES.findIndex((g) => d >= g && d < g + BRIDGE.merge);
    const offset = d - GATES[gate];
    const spring = gate < 0 ? 0 : sideOfSpring(gate);
    for (const side of [-1, 1]) {
      const x = center + side * 3.5 * unit;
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
      rect(d % 2 ? palette?.rail ?? '#ec3743' : '#fff', center + side * 6.8 * unit, y, unit * 0.56, y0 - y1 + 1);
      rect(d % 2 ? palette?.color ?? '#ff848a' : '#e2e8ef', center + side * 6.8 * unit, y, unit * 0.26, (y0 - y1) * 0.48);
      if (gate >= 0)
        rect(
          side === spring ? '#ffd223' : '#1485ff',
          center + side * 0.17 * unit,
          y,
          unit * 0.34,
          y0 - y1 + 1,
        );
      else if (d % 3) rect(palette?.mark ?? '#fff', center + side * 1.9 * unit, y, 0.12 * unit, y0 - y1);
      if (d === LENGTH || d === LENGTH + 1)
        for (let k = 0; k < 7; k++)
          rect((k + d) % 2 ? '#102647' : '#fff', center + side * (k + 0.5) * unit, y, unit, y0 - y1 + 1);
    }
  }
  if (run.build && !lobby && run.d > CASTLE - 54 && run.smashAge < 1.5) {
    const age = run.smashAge;
    if (run.smashed && !strikeLanes.has(run)) strikeLanes.set(run, run.x);
    const strike = strikeLanes.get(run) ?? run.x;
    const force = (run.smashed + 2) * 1.78 - run.hits * 0.44;
    const fade = reducedMotion ? Math.max(0, 1 - age / 0.23) : Math.min(1, (1.5 - age) * 3);
    const blocks = palette?.castle ?? ['#0566de', '#149bff'];
    for (let i = -6; i <= 6 && fade > 0; i++) {
      const rows = Math.abs(i) > 3 ? 8 : 5;
      for (let j = 0; j < rows; j++) {
        if (j === rows - 1 && i % 2) continue;
        const id = (i + 7) * 31 + 7 * j;
        const radius = Math.hypot(i - strike, j * 0.76);
        const t = reducedMotion ? 0 : Math.max(0, age - radius * 0.017);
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
        rect('#fff9', 0, -s * 0.29 * fade, s * 0.82 * fade, s * 0.09 * fade);
        c.restore();
      }
    }
  }
  for (let i = run.items.length - 1; i >= 0; i--) {
    const item = run.items[i],
      z = item.d - run.d;
    if (item.used || z < -2 || z > 41) continue;
    const s = scale(z),
      x = axis(z) + item.x * s,
      y = screenY(z) - item.y * s * 0.6;
    if (item.kind === 'brick') {
      rect('#dc7508', x, y, s * 0.96, s * 0.7);
      rect('#ffce00', x, y - s * 0.18, s * 0.96, s * 0.52);
      for (const sign of [-1, 1]) rect('#fff289', x + sign * s * 0.23, y - s * 0.47, s * 0.25, s * 0.16);
    } else if (item.kind === 'barrier') {
      rect('#1f304a', x, y, 2.7 * s, 0.5 * s);
      rect('#ed383c', x, y - 0.62 * s, 2.6 * s, s);
      for (const j of [-1, 0, 1]) rect('#fff', x + j * s * 0.8, y - 0.62 * s, 0.33 * s, s);
    } else {
      if (run.build)
        for (const side of [-1, 1]) {
          rect('#016450', x + side * 1.74 * s, y - 1.5 * s, s * 0.2, s * 3);
          rect('#43ff90', x + side * 1.74 * s, y - 2.9 * s, s * 0.51, s * 0.54);
        }
      rect('#02ba96', x, y, s * 3.1, s * 1.5);
      for (let j = -1; j <= 1; j++) rect('#b9ffe4', x, y + s * j * 0.5, s * (2 + j * 0.45), s * 0.2);
    }
  }

  for (let i = run.route.length; i < GATES.length; i++) {
    const z = GATES[i] - run.d;
    if (z < 0 || z > 42) continue;
    const center = axis(z);
    const s = scale(z),
      y = screenY(z) - 1.35 * s;
    const x = sideOfSpring(i) * 3.5 * s;
    if (i && run.build) {
      for (const dir of [-1, 1]) {
        const xx = center + dir * x;
        const accent = dir === 1 ? '#ffd223' : '#42dbff';
        rect('#112a4b', xx, y, s * 3.5, s * 2.4);
        rect(accent, xx, y, s * 3.32, s * 2.15);
        c.fillStyle = '#112a4b';
        c.font = 'bold ' + Math.round(1.45 * s) + 'px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(moduleAt(i, dir === 1 ? 'S' : 'W').tag, xx, y);
      }
      continue;
    }
    for (let k = -2; k <= 2; k++) {
      rect('#de7900', center + x, y + (0.52 * k + 0.17) * s, 2.2 * s, 0.27 * s);
      rect('#ffdd25', center + x, y + 0.52 * k * s, 2.2 * s, 0.25 * s);
    }
    rect('#16304d', center - x, y, 2.6 * s, 2.5 * s);
    rect('#108bff', center - x, y, 1.91 * s, 1.93 * s);
    rect('#90f6ff', center - x, y, 1.02 * s, 1.02 * s);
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
  // v4.0.0 AI Rival Brick Trucks & Rocket Missiles in 2D canvas mode
  if (!lobby && run.build && run.rivals.length) {
    const visibleRivals = run.rivals
      .filter((r) => (!r.wrecked || r.wreckAge < 1.2) && r.d - run.d > -1.5 && r.d - run.d < 48)
      .sort((a, b) => b.d - a.d);
    for (const r of visibleRivals) {
      const z = r.d - run.d;
      const s = scale(z);
      const lift = r.wrecked ? Math.max(0, 4 * r.wreckAge - 9 * r.wreckAge * r.wreckAge) : 0;
      const rx = axis(z) + (r.x + (r.wrecked ? (r.id % 2 ? 1 : -1) * r.wreckAge * 4 : 0)) * s;
      const ry = screenY(z) - (r.air + lift) * s * 0.65;
      const bodyHex = cssHex(r.color);
      const accentHex = cssHex(r.accent);
      c.save();
      c.translate(rx, ry);
      if (r.wrecked) c.rotate(r.wreckAge * 7);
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
    }
    for (const m of run.missiles) {
      if (!m.alive) continue;
      const z = m.d - run.d;
      if (z < -1 || z > 52) continue;
      const s = scale(z);
      const mx = axis(z) + m.x * s;
      const my = screenY(z) - m.y * s * 0.65;
      rect('#ff8018', mx, my + 0.6 * s, 0.36 * s, 1.1 * s);
      rect('#fff8eb', mx, my, 0.38 * s, 0.9 * s);
      rect('#ff3b2f', mx, my - 0.55 * s, 0.32 * s, 0.36 * s);
    }
  }
  const size = lobby ? Math.min(w / 10, h / 7) : base;
  const x = center + run.x * base,
    y = (lobby ? (studio && w <= h ? 0.26 : 0.51) : 0.71) * h;
  if (lobby) {
    rect('#172743', x, y + size * 1.14, size * 3.9, size * 0.45);
    rect(palette?.rail ?? '#f09109', x, y + size * 0.94, size * 4.24, size * 0.4);
    rect(palette?.color ?? '#ffde37', x, y + size * 0.74, size * 4.24, size * 0.35);
    for (let j = -6; j <= 6; j++)
      rect(j % 2 ? '#fff' : '#18345a', x + size * j * 0.29, y + size * 0.89, size * 0.29, size * 0.12);
  }
  if (omitCar || run.crashed) return;
  const body = paints[Number(run.build?.design[0] ?? 0)];
  rect('#b39878', x, y + size * 0.82, size * 2.85, size * 0.18);
  c.save();
  c.translate(x, y - run.air * base * 0.65 + Math.sin(clock * 4) * size * 0.035);
  c.rotate(lobby ? angle : 0.14 * run.yaw);
  if (!lobby && !reducedMotion && run.trickArmed) drawTrick(c, run, size);
  c.scale(size, size);
  if (run.wings) {
    rect('#182446', 0, -0.28, 5.8, 0.65);
    rect('#ffdc15', 0, -0.39, 5.7, 0.54);
    for (const side of [-1, 1]) rect('#ff2943', side * 2.78, -0.6, 0.28, 0.72);
  }
  if (run.float)
    for (const side of [-1, 1]) {
      rect('#135ace', side * 1.57, 0, 0.56, 2.5);
      rect('#35e9ff', side * 1.57, -0.2, 0.56, 1.96);
      rect('#fff', side * 1.57, 0.39, 0.58, 0.18);
    }
  if (run.wheels === 1) rect('#132441', 0, 1, 0.78, 1);
  let wheel = 0;
  for (const side of [-1, 1]) {
    for (const row of [-0.73, 0.49]) {
      if (run.wheels === 1 || ++wheel > run.wheels) continue;
      rect(
        fitted === 'wide' ? '#084bb4' : '#152846',
        side * 1.04,
        row,
        fitted === 'wide' ? 0.95 : 0.55,
        0.94,
      );
      rect('#384962', side * 1.04, row - 0.24, 0.52, 0.15);
    }
    if (fitted === 'spring') {
      for (let j = 0; j < 4; j++) rect('#ffbf00', side * 1.24, j * 0.18 - 0.44, 0.43, 0.11);
    }
  }
  rect('#a8223f', 0, 0, 2.15, 2.12);
  rect(body, 0, -0.15, 2.15, 1.94);
  rect('#fff', 0, -0.22, 0.39, 1.97);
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
      const x = ((i % 5) - 2) * 0.32,
        y = Math.floor(i / 5) * 0.27 - 0.82;
      for (let k = 0; k < +run.build.design[i + 1]; k++)
        rect([body, '#fff', '#ffcd08'][k], x, y - k * 0.17, 0.3, 0.255);
    }
  }
  if (run.turbine || run.nitroActive)
    for (const side of [-1, 1]) {
      const fLen = run.nitroActive ? 1.15 : 0.61;
      if (run.turbine) rect('#182439', side * 0.55, 0.91, 0.55, 0.58);
      rect(run.nitroActive ? '#18f5ff' : '#ff681b', side * 0.55, 1.22 + (run.nitroActive ? 0.2 : 0), run.nitroActive ? 0.52 : 0.42, fLen);
      rect('#ffed22', side * 0.55, 1.31, 0.28, fLen * 0.85 + 0.3 * Math.sin(clock * 28));
    }
  if (run.nitroActive && !lobby) {
    // Glowing cyan-gold Ramming Shield prow in 2D mode
    rect('#1ef5ff', 0, -1.36, 2.52, 0.34);
    rect('#ffe033', 0, -1.5, 2.12, 0.14);
  }
  if (run.magnet) {
    rect('#701bd1', 0, 0.73, 1.22, 0.32);
    for (const side of [-1, 1]) {
      rect('#b858ff', side * 0.46, 0.37, 0.32, 0.79);
      rect('#fff', side * 0.46, 0.01, 0.33, 0.27);
    }
  }
  if (badge) {
    const metal = ['', '#fa9758', '#d5eeff', '#ffd10c'][badge];
    for (const side of [-1, 1])
      for (let i = 0; i < badge; i++)
        rect(metal, side * (0.45 - i * 0.08), -1.02 + i * 0.13, 0.58 - i * 0.12, 0.09);
    rect('#0b2041', 0, -0.97, 0.48, 0.48);
    rect(metal, 0, -0.97, 0.36, 0.36);
    if (badge === 3) rect('#ff3351', 0, -0.97, 0.19, 0.19);
  }
  c.restore();
}
