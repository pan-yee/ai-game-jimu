import { BRIDGE, GATES, LENGTH, Part, RallyRun, sideOfSpring } from './RallyRun';

// Projection for hosts without an offscreen WebGL2 context. All positions, pickup
// heights and lane choices still come from the same simulation as the 3D scene.
export function drawTrack(c: CanvasRenderingContext2D, w: number, h: number, run: RallyRun,
  lobby: boolean, preview: Part = 'wide', angle = 0, clock = 0, omitCar = false) {
  const fitted = lobby ? preview : run.part;
  const horizon = h * .18;
  const center = lobby && w > h ? w * .68 : w / 2;
  const base = Math.min(w / 16, h / 10);
  const scale = (d: number) => base * 12 / (12 + d);
  const screenY = (d: number) => horizon + h * .53 * 12 / (12 + d);
  const rect = (color: string, x: number, y: number, width: number, height: number) => {
    c.fillStyle = color;
    c.fillRect(x - width / 2, y - height / 2, width, height);
  };
  rect('#80dcff', w / 2, h / 2, w, h);
  rect('#16bccb', w / 2, (h + horizon) / 2, w, h - horizon);
  for (let i = 0; i < 52; i++) {
    const t = ((i * 17 + run.d * 2 + clock*.96) % 52) / 52;
    rect('#83e7e4', (i * 103) % w, horizon + t * h, 4 + t * 23, 1 + t);
  }
  for (let i = 0; i < 5; i++) {
    const x = w * (i + .4) / 5;
    const peak = .048 + (i % 3) * .019;
    rect('#3185ae', x, horizon - h * .022, w * .17, h * .062);
    rect('#48a7c1', x + 8, horizon - h * .043, w * .105, h * peak);
    rect('#59b554', x + 8, horizon - h * (.043 + peak / 2), w * .105, h * .02);
    rect('#297f51', x - 8, horizon - h * .045, w * .095, h * .022);
    rect('#fff', x + 30, h * .065, w * .1, h * .022);
  }

  // Stagger two rows of brick islands along the shore so passing scenery gives
  // a speed cue even when the car is stationary on screen.
  for (let i = Math.floor((run.d + 56) / 14); i * 14 >= run.d - 3; i--) {
    const z = 14 * i - run.d;
    const s = scale(z), side = i % 2 ? 1 : -1;
    const x = center + side * 12 * s, y = screenY(z);
    rect('#aaf5eb', x, y, 8 * s, 1.25 * s);
    rect('#ea9c34', x, y - .42 * s, 7.1 * s, 1.4 * s);
    rect('#ffdb82', x, y - .92 * s, 7.1 * s, .7 * s);
    if (i % 3 === 0) {
      for (let row = 0; row < 5; row++)
        rect(row % 2 ? '#fff' : '#ef3d32', x, y - (1.6 + row * .95) * s, (2.56 - row * .23) * s, s);
      rect('#172955', x, y - 5.9 * s, 2.1 * s, .3 * s);
      rect('#ffcf11', x, y - 6.45 * s, 1.42 * s, .86 * s);
      rect('#ef3d32', x, y - 7.12 * s, 2 * s, .55 * s);
    } else {
      for (let row = 0; row < 6; row++)
        rect(row % 2 ? '#b1672c' : '#dc8941', x + row * side * s * .1, y - (1.4 + row * .55) * s, .68 * s, .61 * s);
      for (const k of [-1, 1]) {
        rect('#119455', x + (side * .48 + k * 1.9) * s, y - 4 * s, 1.8 * s, .7 * s);
        rect('#6dca2d', x + (side * .48 + k * .83) * s, y - 4.57 * s, 2 * s, .68 * s);
      }
    }
  }
  for (let d = Math.floor(run.d) + 66; d >= run.d - 5; d--) {
    const z = d - run.d;
    const unit = scale(z);
    const y0 = screenY(z), y1 = screenY(z + 1), y = (y0 + y1) / 2;
    const gate = GATES.findIndex(g => d >= g && d < g + BRIDGE.merge);
    const offset = d - GATES[gate];
    const spring = gate < 0 ? 0 : sideOfSpring(gate);
    for (const side of [-1, 1]) {
      const x = center + side * 3.5 * unit;
      if (side === spring && offset >= BRIDGE.near && offset < BRIDGE.far) continue;
      const sand = side === -spring && offset >= 12;
      const color = sand ? (d % 2 ? '#ffbf54' : '#f7ab45') : (d % 2 ? '#ede5d1' : '#f6efdf');
      rect(color, x, y, unit * 7 + 1, y0 - y1 + 1);
      rect(d % 2 ? '#ec3743' : '#fff', center + side * 6.8 * unit, y, unit * .56, y0 - y1 + 1);
      rect(d % 2 ? '#ff848a' : '#e2e8ef', center + side * 6.8 * unit, y, unit * .26, (y0 - y1) * .48);
      if (gate >= 0) rect(side === spring ? '#ffd223' : '#1485ff',
        center + side * .17 * unit, y, unit * .34, y0 - y1 + 1);
      else if (d % 3) rect('#fff', center + side * 1.9 * unit, y, .12 * unit, y0 - y1);
      if (d === LENGTH || d === LENGTH + 1)
        for (let k = 0; k < 7; k++) rect((k + d) % 2 ? '#102647' : '#fff',
          center + side * (k + .5) * unit, y, unit, y0 - y1 + 1);
    }
  }
  for (let i = run.items.length - 1; i >= 0; i--) {
    const item = run.items[i], z = item.d - run.d;
    if (item.used || z < -2 || z > 41) continue;
    const s = scale(z), x = center + item.x * s, y = screenY(z) - item.y * s * .6;
    if (item.kind === 'brick') {
      rect('#dc7508', x, y, s * .96, s * .7);
      rect('#ffce00', x, y - s * .18, s * .96, s * .52);
      for (const sign of [-1, 1]) rect('#fff289', x + sign * s * .23, y - s * .47, s * .25, s * .16);
    } else if (item.kind === 'barrier') {
      rect('#1f304a', x, y, 2.7 * s, .5 * s);
      rect('#ed383c', x, y - .62 * s, 2.6 * s, s);
      for (const j of [-1, 0, 1]) rect('#fff', x + j * s * .8, y - .62 * s, .33 * s, s);
    } else {
      rect('#02ba96', x, y, s * 3.1, s * 1.5);
      for (let j = -1; j <= 1; j++) rect('#b9ffe4', x, y + s * j * .5, s * (2 + j * .45), s * .2);
    }
  }

  for (let i = run.route.length; i < GATES.length; i++) {
    const z = GATES[i] - run.d;
    if (z < 0 || z > 42) continue;
    const s = scale(z), y = screenY(z) - 1.35 * s;
    const x = sideOfSpring(i) * 3.5 * s;
    for (let k = -2; k <= 2; k++) {
      rect('#de7900', center + x, y + (.52 * k + .17) * s, 2.2 * s, .27 * s);
      rect('#ffdd25', center + x, y + .52 * k * s, 2.2 * s, .25 * s);
    }
    rect('#16304d', center - x, y, 2.6 * s, 2.5 * s);
    rect('#108bff', center - x, y, 1.91 * s, 1.93 * s);
    rect('#90f6ff', center - x, y, 1.02 * s, 1.02 * s);
  }
  const size = lobby ? Math.min(w / 10, h / 7) : base;
  const x = center + run.x * base, y = (lobby ? .51 : .71) * h;
  if (lobby) {
    rect('#172743', x, y + size * 1.14, size * 3.9, size * .45);
    rect('#f09109', x, y + size * .94, size * 4.24, size * .4);
    rect('#ffde37', x, y + size * .74, size * 4.24, size * .35);
    for (let j = -6; j <= 6; j++)
      rect(j % 2 ? '#fff' : '#18345a', x + size * j * .29, y + size * .89, size * .29, size * .12);
  }
  if(omitCar)return;
  rect('#b39878', x, y + size * .82, size * 2.85, size * .18);
  c.save();
  c.translate(x, y - run.air * base * .65 + Math.sin(clock*4)*size*.035);
  c.rotate(lobby ? angle : .14 * run.yaw);
  c.scale(size, size);
  for (const side of [-1, 1]) {
    for (const row of [-.73, .49]) {
      rect(fitted==='wide'?'#084bb4':'#152846', side * 1.04, row, fitted === 'wide' ? .95 : .55, .94);
      rect('#384962', side * 1.04, row - .24, .52, .15);
    }
    if (fitted === 'spring') {
      for (let j = 0; j < 4; j++) rect('#ffbf00', side * 1.24, j * .18 - .44, .43, .11);
    }
  }
  rect('#a8223f', 0, 0, 2.15, 2.12);
  rect('#ff3e39', 0, -.15, 2.15, 1.94);
  rect('#fff', 0, -.22, .39, 1.97);
  rect('#102749', 0, -.25, 1.66, 1.14);
  rect('#4ecfff', 0, -.59, 1.46, .27);
  rect('#ffb600', 0, .37, 2.26, .33);
  for (const s of [-1, 1]) {
    rect('#e42827', s * .81, -1.17, .32, .16);
    rect('#ff7061', s * .81, -1.24, .32, .06);
    rect('#ffe568', s * .82, .29, .32, .12);
    rect('#fff5bf', s * .73, .75, .46, .24);
  }
  c.restore();
}
