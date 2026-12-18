import { paints, moduleAt } from './Workshop';
import { CASTLE, BRIDGE, GATES, LENGTH, Part, RallyRun, sideOfSpring } from './RallyRun';
import { roadX } from './Road';
import type { GhostFrame } from './TimeTrial';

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
  rect(['#80dcff', '#96bdff', '#ff995e'][biome], w / 2, h / 2, w, h);
  rect(['#16bccb', '#70d6fd', '#fa540d'][biome], w / 2, (h + horizon) / 2, w, h - horizon);
  for (let i = 0; i < 52; i++) {
    const t = ((i * 17 + run.d * 2 + clock * 0.96) % 52) / 52;
    rect(biome === 2 ? '#ffc126' : '#83e7e4', (i * 103) % w, horizon + t * h, 4 + t * 23, 1 + t);
  }
  for (let i = 0; i < 5; i++) {
    const x = (w * (i + 0.4)) / 5;
    const peak = 0.048 + (i % 3) * 0.019;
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
      rect(color, x, y, unit * 7 + 1, y0 - y1 + 1);
      rect(d % 2 ? '#ec3743' : '#fff', center + side * 6.8 * unit, y, unit * 0.56, y0 - y1 + 1);
      rect(d % 2 ? '#ff848a' : '#e2e8ef', center + side * 6.8 * unit, y, unit * 0.26, (y0 - y1) * 0.48);
      if (gate >= 0)
        rect(
          side === spring ? '#ffd223' : '#1485ff',
          center + side * 0.17 * unit,
          y,
          unit * 0.34,
          y0 - y1 + 1,
        );
      else if (d % 3) rect('#fff', center + side * 1.9 * unit, y, 0.12 * unit, y0 - y1);
      if (d === LENGTH || d === LENGTH + 1)
        for (let k = 0; k < 7; k++)
          rect((k + d) % 2 ? '#102647' : '#fff', center + side * (k + 0.5) * unit, y, unit, y0 - y1 + 1);
    }
  }
  if (run.build && !lobby && run.d > CASTLE - 54 && run.smashAge < 1.5) {
    const t = run.smashAge,
      s = scale(CASTLE - run.d);
    for (let i = -6; i <= 6; i++)
      for (let j = 0; j < (Math.abs(i) > 3 ? 7 : 4); j++) {
        const id = (i + 7) * 31 + 7 * j;
        const x = axis(CASTLE - run.d) + s * (i + Math.sin(id) * t * 6);
        const y = screenY(CASTLE - run.d) - s * (j * 0.75 + (6 + 3 * Math.cos(id)) * t - 9.8 * t * t);
        rect(j === 3 || j === 0 ? '#ffcb12' : (i + j) % 2 ? '#0566de' : '#149bff', x, y, s * 0.98, s * 0.74);
        rect('#fff9', x, y - s * 0.29, s * 0.82, s * 0.09);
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
  const size = lobby ? Math.min(w / 10, h / 7) : base;
  const x = center + run.x * base,
    y = (lobby ? (studio && w <= h ? 0.26 : 0.51) : 0.71) * h;
  if (lobby) {
    rect('#172743', x, y + size * 1.14, size * 3.9, size * 0.45);
    rect('#f09109', x, y + size * 0.94, size * 4.24, size * 0.4);
    rect('#ffde37', x, y + size * 0.74, size * 4.24, size * 0.35);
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
    for (let i = 0; i < 15; i++) {
      const x = ((i % 5) - 2) * 0.32,
        y = Math.floor(i / 5) * 0.27 - 0.82;
      for (let k = 0; k < +run.build.design[i + 1]; k++)
        rect([body, '#fff', '#ffcd08'][k], x, y - k * 0.17, 0.3, 0.255);
    }
  }
  if (run.turbine)
    for (const side of [-1, 1]) {
      rect('#182439', side * 0.55, 0.91, 0.55, 0.58);
      rect('#ff681b', side * 0.55, 1.22, 0.42, 0.61);
      rect('#ffed22', side * 0.55, 1.31, 0.24, 0.58 + 0.3 * Math.sin(clock * 28));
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
