import { clamp, type RallyRun } from './RallyRun';
import { podiumView } from './PodiumView';
import { chassisNames, starsFor } from './TourStages';
import { cssHex, tourWorld } from './TourWorlds';
import { carName } from './Workshop';

const W = 960,
  H = 1280,
  PHOTO = 624;
const navy = '#091934',
  white = '#fff',
  gold = '#ffdf32',
  muted = '#a8c6ed',
  mint = '#59ffd6';

// Capture in the same task as the WebGL draw. The podium camera pans to the
// side of the UI, while the fallback compositor follows the car's actual lane.
function capture(c: CanvasRenderingContext2D, source: HTMLCanvasElement, run: RallyRun, podium: boolean) {
  const w = source.width,
    h = source.height;
  const unit = Math.min(w / 16, h / 10);
  let x = w / 2 + run.x * unit,
    y = 0.71 * h,
    width = unit * (run.wings ? 10 : 8);
  if (podium) {
    const framing = podiumView(
      (source.clientWidth || w) / (source.clientHeight || h),
      run.wings,
      run.wheels === 1,
    );
    x = w * framing.x;
    y = h * framing.y;
    const fov = framing.fov;
    const depth = Math.hypot(framing.radius, 1.85);
    width = Math.min(
      (h * W) / PHOTO,
      (h * (run.wings ? 5 : 4.65)) / (depth * Math.tan((fov * Math.PI) / 360)),
    );
  }
  // A narrow handset may need the full width and some extra headroom.
  // Leave the racing pattern visible at the edges instead of cutting the roof.
  const height = (width * PHOTO) / W,
    sw = Math.min(w, width),
    dw = (W * sw) / width;
  const sx = clamp(x - sw / 2, 0, w - sw);
  const sy = clamp(y - height / 2, 0, h - height);
  c.drawImage(source, sx, sy, sw, height, (W - dw) / 2, 100, dw, PHOTO);
}

export function rallyPoster(
  canvas: HTMLCanvasElement,
  run: RallyRun,
  podium: boolean,
  title: string,
  splits: readonly string[],
): string {
  if (!canvas.width || !canvas.height || !run.finished || run.crashed) return '';
  try {
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const c = out.getContext('2d');
    if (!c) return '';
    const rect = (fill: string | CanvasGradient, x: number, y: number, w: number, h: number) => {
      c.fillStyle = fill;
      c.fillRect(x, y, w, h);
    };
    const poly = (fill: string, ...points: number[]) => {
      c.fillStyle = fill;
      c.beginPath();
      for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
      c.fill();
    };
    const text = (
      value: string | number,
      x: number,
      y: number,
      size: number,
      fill = white,
      align: CanvasTextAlign = 'left',
      max = W,
      skew = 0,
    ) => {
      c.save();
      c.transform(1, 0, -skew, 1, x, y);
      c.fillStyle = fill;
      c.textAlign = align;
      c.font = '900 ' + size + 'px Arial, "Microsoft YaHei", "PingFang SC", sans-serif';
      c.fillText(String(value), 0, 0, max);
      c.restore();
    };
    const flag = (x: number, y: number, cols: number, size: number, fill: string) => {
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < 3; j++) if ((i + j) % 2) rect(fill, x + i * size, y + j * size, size, size);
    };
    const base = c.createLinearGradient(0, 710, W, H);
    base.addColorStop(0, '#173e77');
    base.addColorStop(1, navy);
    rect(base, 0, 0, W, H);
    for (let i = 0; i < 16; i++)
      poly('#205194', 0, 172 + i * 37, W, i * 37, W, 14 + i * 37, 0, 186 + i * 37);
    capture(c, canvas, run, podium);

    const theme = tourWorld(run.stage?.world);
    const accent = theme ? theme.color : gold;
    const stripe = theme ? cssHex(theme.rail) : gold;
    // The paired marks and chequered edge echo the start and finish gantries.
    rect(navy, 0, 0, W, 100);
    poly('#174482', 331, 23, 537, 23, 522, 77, 316, 77);
    // Brick trophy.
    rect('#fda519', 342, 38, 43, 17);
    rect(navy, 347, 42, 33, 9);
    rect('#ffb925', 359, 55, 9, 11);
    rect(gold, 351, 32, 25, 24);
    rect(gold, 355, 54, 17, 6);
    rect(gold, 350, 65, 27, 5);
    rect('#fff7b4', 354, 34, 6, 16);
    text('冲线战报', 396, 61, 29, white, 'left', 124, 0.1);
    for (let i = 0; i < 3; i++) rect(i === 1 ? stripe : gold, 20 + i * 6, 34 + i * 15, 42 - i * 8, 8);
    text('疯狂', 63, 71, 55, white, 'left', 115, 0.17);
    text('造车', 174, 71, 55, gold, 'left', 115, 0.17);
    text(title, 912, 64, 34, white, 'right', 341);
    rect(accent, 0, 98, 320, 7);
    poly(accent, 320, 98, 352, 98, 343, 105, 320, 105);
    const fade = c.createLinearGradient(0, 544, 0, 724);
    fade.addColorStop(0, '#09193400');
    fade.addColorStop(0.74, '#091934df');
    fade.addColorStop(1, navy);
    rect(fade, 0, 544, W, 180);
    // Clean earned achievement stamps in upper corners of the hero photo (no banned rank words).
    const stamps: string[] = [];
    if (run.boosts === 6) stamps.push('六门全过');
    if (run.perfectCount === 3) stamps.push('完美三连');
    if (run.tricks === 3) stamps.push('特技满贯');
    if (run.wheels === 1) stamps.push('独轮奇迹');
    stamps.slice(0, 2).forEach((label, idx) => {
      const sy = 128 + idx * 54;
      const sx = 32;
      poly(idx === 0 ? gold : mint, sx, sy, sx + 178, sy, sx + 166, sy + 42, sx - 12, sy + 42);
      text(label, sx + 82, sy + 30, 24, navy, 'center', 150, 0.1);
    });
    // Draw 3 crisp geometric stars on a translucent navy badge for contrast on every sky.
    if (run.stage) {
      const earned = starsFor(run.stage, run);
      poly('#091934cc', 768, 122, 944, 122, 932, 182, 756, 182);
      const starAt = (cx: number, cy: number, on: boolean) => {
        const pts: number[] = [];
        for (let k = 0; k < 10; k++) {
          const r = k % 2 ? 9 : 21;
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        poly(on ? gold : '#3a5780', ...pts);
      };
      for (let i = 0; i < 3; i++) starAt(800 + i * 50, 152, i < earned);
    }
    for (const x of [0, 1]) {
      const edge = x * W,
        step = x ? -1 : 1;
      for (const y of [185, 216, 549])
        poly(
          '#ffffff9c',
          edge,
          y,
          edge + step * (y === 216 ? 80 : 139),
          y + (y < 300 ? 43 : -36),
          edge,
          y + 16,
        );
    }
    rect(accent, 48, 612, 9, 53);
    text(run.build ? carName(run.route) : '经典拼装车', 78, 656, 49, white, 'left', 375, 0.1);
    text((chassisNames[run.chassis] ?? '标准') + '底盘', 907, 653, 32, mint, 'right');
    poly('#16498c', 0, 714, W, 684, W, 902, 0, 944);
    poly(accent, 0, 708, W, 678, W, 685, 0, 715);
    for (let i = 0; i < 5; i++)
      poly(
        '#215798',
        W - i * 61,
        686 + i * 2,
        W + 46 - i * 61,
        685 + i * 2,
        W - 50 - i * 61,
        905 + i * 2,
        W - 96 - i * 61,
        906 + i * 2,
      );
    text('本局得分', 54, 770, 33, white);
    text(run.score, 38, 918, 161, '#f37915', 'left', 475, 0.15);
    text(run.score, 38, 907, 161, gold, 'left', 475, 0.15);
    text('冲线用时', 600, 773, 33, white);
    text(run.time.toFixed(2), 587, 872, 81, white, 'left', 254, 0.12);
    text('秒', 908, 872, 35, white, 'right');

    const stats = [
      ['收集金砖', run.bricks],
      ['完美拼装', run.perfectCount],
      ['完成特技', run.tricks],
    ] as const;
    for (const [i, [label, n]] of stats.entries()) {
      const x = 168 + i * 312;
      text(label, x + 24, 993, 30, muted, 'center');
      text(n, x, 1067, 68, white, 'center', 215, 0.09);
      if (i > 0) rect('#345280', x - 156, 975, 2, 83);
    }
    // Gold brick, perfect fitting and stunt bolt.
    rect('#fa9a10', 76, 971, 38, 23);
    rect(gold, 76, 971, 38, 16);
    for (const x of [80, 98]) rect('#fff4a0', x, 965, 11, 6);
    poly(mint, 388, 972, 406, 963, 424, 972, 424, 991, 406, 1000, 388, 991);
    poly('#149ab3', 388, 972, 406, 981, 406, 1000, 388, 991);
    poly('#1ed8bb', 424, 972, 406, 981, 406, 1000, 424, 991);
    poly('#ff7ba3', 719, 960, 738, 960, 721, 977, 734, 977, 703, 1000, 714, 983, 701, 983);
    rect('#345280', 48, 1103, 864, 2);
    text(run.build ? '绿门' : '加速带', 48, 1194, 37);
    text(run.boosts + '/6', 191, 1196, 55, mint, 'left', 144, 0.12);
    const gates =
      splits.length === 6 &&
      splits.every((s) => s === 'pass' || s === 'miss') &&
      splits.filter((s) => s === 'pass').length === run.boosts
        ? splits
        : run.items.filter((item) => item.kind === 'boost').map((item) => (item.used ? 'pass' : 'miss'));
    for (let i = 0; i < 6; i++) {
      const passed = gates[i] === 'pass';
      const x = 426 + i * 84;
      poly(passed ? mint : '#ff6879', x - 26, 1142, x + 39, 1142, x + 26, 1207, x - 39, 1207);
      if (passed)
        poly(navy, x - 20, 1176, x - 13, 1169, x - 4, 1179, x + 15, 1157, x + 22, 1164, x - 4, 1193);
      else
        for (const s of [-1, 1])
          poly(
            navy,
            x - 16,
            1174 - 11 * s,
            x - 10,
            1174 - 17 * s,
            x + 16,
            1174 + 11 * s,
            x + 10,
            1174 + 17 * s,
          );
    }
    flag(0, 1241, 74, 13, '#325487');
    const url = out.toDataURL('image/png');
    return url.startsWith('data:image/png;base64,') ? url : '';
  } catch {
    return '';
  }
}
