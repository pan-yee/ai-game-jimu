import {
  Workshop,
  courses,
  carName,
  equipment,
  moduleAt,
  paints,
  patterns,
  stack,
  STOCK,
} from '../rally/Workshop';
import { FIT, fitFraction, GATES, LENGTH, Part, RallyRun, Side, lanePart, TRICK } from '../rally/RallyRun';
import { RallyRecords, RallyResult } from '../rally/RallyRecords';
import type { Lane, Pad } from '../rally/RaceTouch';
import { routes, routeText, nextRoute } from '../rally/RallyBook';
import { RallyPaint, ink, aqua, sun, cream } from './RallyPaint';
import {
  chassisNames,
  goalProgress,
  moduleHints,
  moduleNames,
  stages,
  type TourStage,
} from '../rally/TourStages';
import { chapter } from '../rally/TourSeason';

const captions = ['珊瑚浅湾', '灯塔岬角', '日光码头'];
const partName = (part: Part) => (part === 'spring' ? '弹簧' : '宽胎');
export type View = {
  w: number;
  h: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  toolsRight: number;
};
export type Actions = {
  tour: () => void;
  replay: () => void;
  changePart: (part: Part) => void;
  showBook: () => void;
  stats: () => void;
  garage: () => void;
  daily: () => void;
  map: (i: number, race: boolean) => void;
  save: (design: string) => void;
  settings: () => void;
  campaign: () => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  home: () => void;
  steer: (side: Lane, id: number, x: number, pad?: Pad) => void;
  share: () => void;
  loadCode: () => void;
  clearCode: () => void;
};

export class RallyHud extends RallyPaint {
  view!: View;
  draft = STOCK;
  earned = false;
  constructor(
    c: CanvasRenderingContext2D,
    public records: RallyRecords,
    public workshop: Workshop,
    private action: Actions,
  ) {
    super(c);
  }

  home(preview: Part, clock: number, challenge: RallyResult | null, has3d: boolean, next: number) {
    const { w, h, left, right, top, bottom, toolsRight } = this.view;
    const u = this.u,
      c = this.c,
      wide = w / h >= 1.13;
    const avail = (right - left) / u;
    const mid = (left + right) / 2;
    const x = wide ? left + Math.min((right - left) * 0.25, 253 * u) : mid;
    const y = top + 18 * u;
    const zone = bottom - top;
    const tall = !wide && h > w * 1.4;
    c.fillStyle = this.gradient(0, h, 0, -h * 0.31, 'rgba(6,30,70,.48)', 'rgba(6,30,70,0)');
    c.fillRect(0, h * 0.69, w, h * 0.31);
    if (wide) {
      c.fillStyle = this.gradient(0, 0, w * 0.58, 0, 'rgba(23,112,153,.28)', 'rgba(23,112,153,0)');
      c.fillRect(0, 0, w * 0.58, h);
    }
    // Keep the settings and route book outside the native menu capsule.
    const room = (toolsRight - left) / u;
    const short = room < 229;
    this.checkers(left + 16 * u, y, 18 * u);
    if (room > 206)
      this.text('积木小队', left + (room < 285 ? 65 : 80) * u, y, room < 285 ? 14 : 20, 'white', 3.6);
    const settingsX = toolsRight - 18 * u;
    const bookW = (short ? 38 : room < 285 ? 89 : 116) * u;
    const bookX = toolsRight - 43 * u - bookW / 2;
    this.badge(bookX, y, bookW, 36 * u);
    this.icon('trophy', bookX - (short ? 0 : room < 285 ? 29 * u : 38 * u), y, 20 * u, sun);
    if (!short)
      this.text('路线 ' + this.records.playedRoutes.length + ' / 8', bookX + 11 * u, y, room < 285 ? 12 : 14);
    this.hit(bookX, y, bookW, 40 * u, this.action.showBook);
    this.badge(settingsX, y, 36 * u, 36 * u);
    this.icon('settings', settingsX, y, 20 * u);
    this.hit(settingsX, y, 40 * u, 40 * u, this.action.settings);

    const titleSize = wide ? Math.min(46, avail * 0.085) : Math.min(62, avail * 0.18, (zone / u) * 0.096);
    const titleY = top + zone * (wide ? 0.373 : tall ? 0.24 : 0.276);
    const scale = Math.min(1, titleSize / 42);
    c.save();
    c.translate(x, titleY);
    c.rotate(-0.078);
    c.transform?.(1, 0, -0.11, 1, 0, 0);
    const mapY = -(titleSize * 0.65 + 14 * scale) * u;
    this.rect(0, mapY, 160 * scale * u, 23 * scale * u, ink, 5);
    this.icon('flag', -64 * scale * u, mapY, 15 * u * scale, sun);
    const build = challenge ? challenge.build : this.workshop.build;
    this.text(
      build ? courses[build.course].name + '  /  366 m' : '海岛环线  /  366 m',
      9 * u * scale,
      mapY,
      13 * scale,
    );
    // Deep extruded title, with one shared navy outline across the two words.
    for (const shadow of [true, false]) {
      for (const side of [-1, 1]) {
        this.text(
          build ? (side < 0 ? '疯狂' : '造车') : side < 0 ? '极速' : '拼装',
          side * titleSize * u * 0.988,
          shadow ? titleSize * u * 0.11 : 0,
          titleSize,
          shadow ? ink : side < 0 ? '#fff' : sun,
          titleSize * 0.137,
        );
      }
    }
    const captionY = (titleSize * 0.71 + 15 * scale) * u;
    const labelWidth = Math.min(wide ? avail * 0.47 : avail * 0.86, 217 * (tall ? 1.25 : 1)) * u;
    this.rect(0, captionY + 3 * u, labelWidth, 25 * u, ink, 5);
    this.rect(0, captionY, labelWidth, 25 * u, '#fff', 5);
    this.text(
      challenge ? '好友挑战 · ' + challenge.score + ' 分' : '一路拼装，撞碎终点城堡！',
      0,
      captionY,
      14 * scale,
      ink,
      0,
      labelWidth - 10 * u,
    );
    c.restore();

    const height = (tall ? 60 : 45) * u;
    const by = bottom - (wide ? 29 : tall ? 26 : 19) * u;
    const startY = by - (tall ? 68 : 52) * u;
    const btnW = Math.min(wide ? avail * 0.43 : avail * 0.97, wide ? 224 : 340) * u;
    const pulse = 1 + 0.016 * Math.sin(clock * 3.3);
    const dx = btnW * 0.256;
    if (challenge) {
      this.button(
        '接受挑战',
        x,
        startY,
        btnW * pulse,
        height,
        this.action.start,
        'gold',
        tall ? 23 : 19,
        'arrow',
      );
    } else {
      const door = btnW * 0.478;
      const tx = x - dx;
      this.face(tx, startY, door * pulse, height, 'gold');
      this.text('巡回赛', tx, startY - (tall ? 10 : 8) * u, tall ? 21 : 16, ink);
      this.text(
        '第 ' + next + ' / ' + stages.length + ' 关',
        tx,
        startY + (tall ? 10 : 8) * u,
        tall ? 13 : 11,
        ink,
      );
      this.hit(tx, startY, door, height, this.action.tour);
      this.button('开始飞驰', x + dx, startY, door, height, this.action.start, 'blue', tall ? 19 : 16);
    }
    this.button(
      challenge ? '退出挑战' : '造车台',
      x - dx,
      by,
      btnW * 0.478,
      37 * u,
      challenge ? this.action.clearCode : this.action.garage,
      'dark',
      14,
    );
    if (has3d)
      this.button(
        '经典战役',
        x + dx,
        by,
        btnW * 0.478,
        (tall ? 46 : 37) * u,
        this.action.campaign,
        'dark',
        tall ? 17 : 14,
        'brick',
      );
    else this.text('2D · 战役需 WebGL 2', x + dx, by, 11, '#fff', 3, btnW * 0.48);
    const px = wide ? w * 0.685 : mid,
      py = wide ? by : Math.min(h * 0.735, startY - height / 2 - 30 * u);
    const cx = challenge ? px : px - 49 * u;
    this.badge(cx, py, 158 * u, 39 * u);
    if (!challenge) {
      this.badge(px + 83 * u, py, 94 * u, 39 * u, sun);
      this.text(this.workshop.done ? '选图 · 已摘星' : '选图 · 每日', px + 83 * u, py, 13, ink);
      this.hit(px + 83 * u, py, 94 * u, 39 * u, this.action.daily);
    }
    for (const part of ['spring', 'wide'] as const) {
      const bx = cx + (part === 'spring' ? -37 : 37) * u,
        selected = part === preview;
      if (selected) this.rect(bx, py, 73 * u, 29 * u, part === 'spring' ? sun : aqua, 9);
      this.icon(part, bx - 17 * u, py, 16 * u, selected ? ink : '#fff');
      this.text(partName(part), bx + 9 * u, py, 14, selected ? ink : '#fff');
      this.hit(bx, py, 74 * u, 40 * u, () => this.action.changePart(part));
    }
  }

  race(r: RallyRun, notice: string, noticeAge: number, pulse: number, held: Lane | null, eventStatus = '') {
    const { left, top, bottom, right, toolsRight } = this.view;
    const u = this.u,
      mid = (left + right) / 2,
      y = top + 18 * u;
    const width = right - left,
      compact = width < 475 * u;
    const cap = toolsRight - left;
    const stacked = cap < 386 * u;
    const tiny = cap < 240 * u;
    const tallyW = (tiny ? 104 : 134) * u,
      tallyX = left + tallyW / 2;
    this.badge(tallyX, y, tallyW, 36 * u);
    this.icon('brick', left + 17 * u, y, (20 + 4 * pulse) * u, sun);
    this.text(String(r.bricks), left + 40 * u, y, 16 + pulse * 3, pulse > 0 ? sun : '#fff');
    for (let j = 0; j < 3; j++)
      this.icon(
        'heart',
        left + tallyW - (14 + j * (tiny ? 14 : 21)) * u,
        y,
        (tiny ? 14 : 19) * u,
        j < r.hits ? '#516480' : '#ff5867',
      );
    const pauseX = toolsRight - 18 * u;
    this.badge(pauseX, y, 36 * u, 36 * u);
    this.icon('pause', pauseX, y - 6 * u, 15 * u);
    this.text('暂停', pauseX, y + 8 * u, 10);
    this.hit(pauseX, y, 40 * u, 40 * u, this.action.pause);
    const timeX = tiny ? right - 35 * u : toolsRight - 78 * u;
    const timeY = tiny ? y + 42 * u : y;
    this.badge(timeX, timeY, 69 * u, 36 * u);
    this.text(r.time.toFixed(1) + ' s', timeX, timeY, 15);
    const l = stacked ? left + 2 * u : left + tallyW + 16 * u;
    const rr = (stacked ? (tiny ? right - 80 * u : right) : toolsRight - 130 * u) - 23 * u;
    const py = y + (stacked ? 43 * u : 0);
    const pw = Math.min(rr - l, width * (stacked ? 0.93 : 0.34));
    const px = Math.min(rr - pw / 2, Math.max(l + pw / 2, mid - 10 * u));
    const begin = px - pw / 2;
    this.rect(px, py, pw + 4 * u, 14 * u, '#fff');
    this.rect(px, py, pw, 11 * u, ink);
    const fill = ((pw - 5 * u) * r.d) / LENGTH;
    this.rect(begin + 2.5 * u + fill / 2, py, fill, 6 * u, sun);
    for (let i = 0; i < GATES.length; i++) {
      const c = this.c;
      c.save();
      c.translate(begin + (pw * GATES[i]) / LENGTH, py);
      c.rotate(Math.PI / 4);
      if (i === r.waitingGate) this.rect(0, 0, 17 * u, 17 * u, '#fff', 3);
      this.rect(0, 0, 14 * u, 14 * u, ink, 3);
      this.rect(0, 0, 9 * u, 9 * u, r.route[i] === 'S' ? sun : r.route[i] === 'W' ? aqua : '#fff', 2);
      c.restore();
    }
    this.icon('flag', px + pw / 2 + 14 * u, py + u, 19 * u, ink);
    this.icon('flag', px + pw / 2 + 14 * u, py - u, 17 * u, sun);
    const warn = (r.offset > 44 && r.offset < 58) || (r.offset > 70 && r.offset < 80);
    const main =
      eventStatus ||
      (r.stage && !r.over
        ? chapter(r.stage) +
          ' · ' +
          r.stage.goals[0] +
          (r.stage.targets[0].kind === 'finish' ? '' : '  ' + goalProgress(r.stage, r, 0))
        : '');
    const msg =
      r.targetLane !== null
        ? r.guidance
        : r.tourFailure ||
          notice ||
          (r.build ? r.guidance || main : warn ? '躲开红白路障' : r.d > LENGTH - 25 ? '冲向终点！' : '');
    const ny = py + 36 * u;
    if (msg) {
      const k = notice ? 1 - 0.25 * Math.pow(1 - Math.min(1, noticeAge / 0.24), 3) : 1;
      const w = Math.min(width - 6 * u, (msg.length * 13 + 28) * k * u);
      this.rect(mid, ny, w, 27 * k * u, 'rgba(16,39,76,.94)', 11);
      this.text(msg, mid, ny, 13 * k, '#fff', 0, w - 10 * u);
    }
    if (r.streak >= 3) {
      const cy = ny + (compact && msg ? 34 * u : 0);
      this.rect(left + 40 * u, cy, 80 * u, 26 * u, sun);
      this.text(r.streak % 5 === 0 ? '连收 +50' : '连收 ×' + r.streak, left + 40 * u, cy, 13, ink);
    }
    const gate = r.waitingGate;
    if (gate >= 0) {
      const spread = compact ? width * 0.253 : Math.min(width * 0.5 - 84 * u, 236 * u);
      const promptY = bottom - (compact ? 83 : 18) * u;
      if (r.build && !r.pending) {
        const bar = 148 * u;
        const left = mid - bar / 2;
        const at = (d: number) => left + fitFraction(d) * bar;
        const y = promptY - 19 * u;
        this.rect(mid, y, bar + 5 * u, 12 * u, ink);
        this.rect(mid, y, bar, 7 * u, '#55709b');
        this.rect((at(FIT.begin) + at(FIT.end)) / 2, y, at(FIT.end) - at(FIT.begin), 7 * u, sun);
        this.rect(at(r.fitDistance), y, 5 * u, 14 * u, '#fff');
      }
      this.rect(mid, promptY, 168 * u, 25 * u, r.inWindow && !r.pending ? '#007959' : ink);
      this.text(
        (r.perfectPending
          ? '完美拼装 · 加速'
          : r.build && !r.pending && r.fitDistance >= FIT.end
            ? r.inWindow
              ? '现在选择零件加速'
              : '金区选择零件加速'
            : (r.build ? ['底盘', '海空套件', '冲刺套件'][gate] : captions[gate]) + ' · 选择零件') +
          '  ' +
          (gate + 1) +
          ' / 3',
        mid,
        promptY,
        11.8,
      );
      for (const side of [-1, 1] as const) {
        const x = mid + side * spread,
          y = bottom - 30 * u,
          part = lanePart(gate, side);
        const mod = moduleAt(gate, part === 'spring' ? 'S' : 'W', !!r.build);
        const active = r.pending === side;
        const w = Math.min(166 * u, width * 0.469);
        this.face(x, y, w, 54 * u, part === 'spring' ? 'gold' : 'blue', active);
        if (r.stage) {
          const index = gate * 2 + Number(part === 'wide');
          const recommended = r.stage.route[gate] === (part === 'spring' ? 'S' : 'W');
          if (recommended) {
            this.rect(x, y - 30 * u, 68 * u, 17 * u, '#016247', 6);
            this.text('★ 推荐', x, y - 30 * u, 11);
          }
          this.text(moduleNames[r.chassis][index], x, y - 8 * u, 16, ink, 0, w - 40 * u);
          this.text(moduleHints[r.chassis][index], x, y + 9 * u, 11, ink, 0, w - 16 * u);
        } else {
          if (gate && r.build) this.text(mod.tag, x - 43 * u, y, 18, ink);
          else this.icon(part, x - 40 * u, y - u, 28 * u, ink);
          this.text(mod.name, x + 11 * u, y - 9 * u, 17, ink);
          this.text(mod.hint, x + 12 * u, y + 9 * u, 10.5, ink);
        }
        if (active) this.icon('check', x + w / 2 - 14 * u, y - 12 * u, 14 * u, ink);
        this.hit(x, y - (r.stage ? 5 : 0) * u, w, (r.stage ? 68 : 58) * u, () => r.choose(side));
      }
    } else this.drivingControls(r, held);
  }

  private drivingControls(r: RallyRun, held: Lane | null) {
    const { left, right, bottom } = this.view;
    const u = this.u,
      mid = (left + right) / 2,
      width = right - left;
    // Wide screens have a centre-lane key beside each thumb. Leave the middle
    // clear for stunts. On narrow screens the stunt has its own row instead.
    const paired = !!r.build && width >= 524 * u;
    const y = bottom - (paired ? 46 : 38) * u;
    const touchH = (paired ? 98 : 82) * u;
    const outer = paired
      ? Math.min(144 * u, width / 2 - 168 * u)
      : Math.min(128 * u, (width - (r.build ? 103 : 154) * u) / 2);
    const pad = r.build ? { leftEnd: left + outer, rightStart: right - outer } : undefined;
    const queued = r.queuedLane;
    const selected = queued ?? (r.innerLine ? null : Math.round(r.target / 4));
    const target = r.targetLane;
    const key = (side: Lane, x: number, span: number) => {
      const pressed = held === side;
      const tint = pressed ? ink : '#fff';
      const w = Math.min(span - 10 * u, 104 * u);
      const h = (side === 0 && paired ? 55 : paired ? 65 : 58) * u;
      const cy = y + (pressed ? 3 * u : 0);
      if (side * 4 === target) this.rect(x, cy, w + 9 * u, h + 11 * u, '#3affa7', 18);
      this.face(x, cy, w, h, pressed ? 'blue' : 'dark', pressed);
      if (r.build && side === selected)
        this.rect(x, cy + h / 2 - 6 * u, w * 0.46, 4 * u, queued === side ? '#3affa7' : aqua);
      if (side === 0) {
        if (paired) this.icon('center', x, cy - 11 * u, 20 * u, tint);
        else
          this.text(
            queued === 0 ? '已预选' : '绿门 ' + r.boosts + '/6',
            x,
            cy + 11 * u,
            11,
            pressed ? ink : aqua,
          );
        this.text('中路', x, cy + (paired ? 9 : -8) * u, paired ? 14 : 17, tint);
      } else {
        const name = side < 0 ? '左' : '右';
        this.icon(side < 0 ? 'back' : 'arrow', x + side * 19 * u, cy - u, 29 * u, tint);
        this.text(name + '转', x - side * 16 * u, cy - u, 16, tint);
      }
      // Extend only towards the outside bezel. Neighbouring keys never overlap.
      const bleed = side ? 10 * u : 0;
      this.hit(x + (side * bleed) / 2, y, span + bleed, touchH, (id) =>
        this.action.steer(side, id ?? -1, x, pad),
      );
    };
    for (const side of [-1, 1] as const) {
      const edge = side < 0 ? left : right;
      key(side, edge - (side * outer) / 2, outer);
      if (paired) key(0, edge - side * (outer + 36 * u), 72 * u);
    }
    if (r.build && !paired) key(0, mid, width - outer * 2);
    if (r.canTrick || r.trickArmed) {
      const by = paired ? y : y - 74 * u;
      const armed = r.trickArmed;
      const fraction = armed ? r.trickProgress : (TRICK.close - r.offset) / (TRICK.close - TRICK.open);
      const label = armed
        ? fraction
          ? r.trickName + '中'
          : '准备' + r.trickName
        : '点按' + r.trickName + ' +' + r.trickPoints;
      this.face(mid, by, 172 * u, 48 * u, armed ? 'blue' : 'gold');
      this.text(label, mid, by - 6 * u, 16, ink, 0, 158 * u);
      this.rect(mid, by + 9 * u, 138 * u, 6 * u, ink);
      this.rect(mid - (1 - fraction) * 67 * u, by + 9 * u, fraction * 134 * u, 3 * u, '#fff');
      this.hit(mid, by, 172 * u, 52 * u, () => r.trick());
    } else if (paired || !r.build) {
      this.badge(mid, y, 144 * u, 43 * u, '#fffef4', ink, 12);
      const title = r.stage
        ? chapter(r.stage) + ' · ' + chassisNames[r.chassis] + '底盘'
        : !r.part
          ? r.build
            ? '点按或滑过方向键'
            : '向左右拖动'
          : r.build
            ? [...r.route].map((v, i) => moduleAt(i, v).name).join('·')
            : partName(r.part) + ' · ' + captions[r.route.length - 1];
      const hint = r.build
        ? (queued === null ? '点按换道' : '已预选' + ['左路', '中路', '右路'][queued + 1]) +
          ' · 绿门 ' +
          r.boosts +
          '/6'
        : r.lane
          ? '沿路线收集金砖'
          : '按住方向键转向';
      this.text(title, mid, y - 8 * u, 12, ink, 0, 134 * u);
      this.text(hint, mid, y + 9 * u, 10, ink);
    }
  }

  sheet(age: number, height = 286, maxWidth = 406) {
    const { w, h, left, right, top, bottom } = this.view;
    const u = this.u,
      mx = (left + right) / 2;
    const k = Math.pow(1 - Math.min(1, age / 0.18), 3);
    const my = (top + bottom) / 2 + 10 * u * k;
    const sw = Math.min(right - left - 4 * u, maxWidth * u);
    this.c.fillStyle = 'rgba(12,35,89,.49)';
    this.c.fillRect(0, 0, w, h);
    this.rect(mx, my + 4 * u, sw, height * u + 6 * u, ink, 23);
    this.rect(mx, my, sw - 7 * u, height * u - 7 * u, '#efd78b', 20);
    this.rect(mx, my - 2 * u, sw - 7 * u, height * u - 11 * u, cream, 20);
    return { mx, my, sw, u };
  }

  pause(age: number, hasTricks: boolean, stage?: TourStage, mode?: string) {
    const { mx, my, sw, u } = this.sheet(age, 264, 404);
    this.checkers(mx - 78 * u, my - 97 * u, 20 * u);
    this.text('休息一下', mx + 14 * u, my - 98 * u, 28, ink);
    this.text(
      mode === 'weekly'
        ? '周赛 · 标准底盘 · 得分优先'
        : mode === 'endless'
          ? '无尽接力 · 从头重开会重置距离'
          : stage
            ? chapter(stage) + ' ' + stage.title + ' · ' + stage.goals[0]
            : hasTricks
              ? '点左、中、右换道，也能拖动转向。'
              : '左右拖动转向，撞上三次路障就会散架。',
      mx,
      my - 60 * u,
      14,
      '#466181',
      0,
      sw - 28 * u,
    );
    this.text(
      mode === 'weekly' || mode === 'endless'
        ? '推荐件特技 +220 分，其他特技 +100 分'
        : stage
          ? '加星目标  ' + stage.goals.slice(1).join(' · ')
          : hasTricks
            ? '连收 5 块金砖 +50，点金色特技键 +' + TRICK.points + '。'
            : '连续收集 5 块金砖加 50 分。',
      mx,
      my - 37 * u,
      14,
      '#466181',
      0,
      sw - 28 * u,
    );
    this.button('继续比赛', mx, my + 5 * u, sw - 65 * u, 43 * u, this.action.resume, 'gold', 18, 'arrow');
    this.button(
      mode === 'endless' ? '从头重开' : '重新出发',
      mx,
      my + 57 * u,
      sw - 65 * u,
      40 * u,
      this.action.start,
      'dark',
      16,
    );
    const dx = stage ? 67 * u : 0;
    if (stage) {
      this.text(
        mode === 'weekly' ? '周赛榜' : mode === 'endless' ? '接力设置' : '返回选关',
        mx - dx,
        my + 103 * u,
        14,
        ink,
      );
      this.hit(mx - dx, my + 103 * u, 128 * u, 36 * u, this.action.tour);
    }
    this.text('返回首页', mx + dx, my + 103 * u, 14, ink);
    this.hit(mx + dx, my + 103 * u, 128 * u, 36 * u, this.action.home);
  }

  result(
    age: number,
    run: RallyRun,
    previous: RallyResult | null,
    newBest: boolean,
    challenge: RallyResult | null,
    canReplay: boolean,
  ) {
    const { mx, my, sw, u } = this.sheet(age, 288, 445);
    const win = run.finished && !run.crashed;
    const caption = !win
      ? '车身散架了'
      : challenge
        ? run.score > challenge.score
          ? '超越好友！'
          : '好友目标 ' + challenge.score + ' 分'
        : newBest
          ? '刷新个人最佳！'
          : '顺利冲线！';
    this.rect(mx, my - 117 * u, 198 * u, 29 * u, ink);
    this.icon(win ? 'trophy' : 'flag', mx - 77 * u, my - 117 * u, 20 * u, sun);
    this.text(caption, mx + 8 * u, my - 117 * u, 16, sun);
    this.text(
      Math.round(run.score * (1 - Math.pow(1 - Math.min(1, age / 0.54), 3))) + ' 分',
      mx,
      my - 81 * u,
      32,
      ink,
    );
    this.rect(mx, my - 34 * u, sw - 36 * u, 48 * u, 'white');
    const cols = [
      [win ? run.time.toFixed(2) + ' s' : Math.floor(run.d) + ' m', win ? '用时' : '距离'],
      [String(run.bricks), '金砖'],
      ['×' + run.maxStreak, '最高连收'],
    ];
    cols.forEach(([value, label], i) => {
      const x = mx + ((i - 1) * (sw - 34 * u)) / 3;
      this.text(value, x, my - 42 * u, 17, ink);
      this.text(label, x, my - 24 * u, 11, '#51617c');
    });
    this.text(
      run.build
        ? (win ? carName(run.route) + ' · ' : '') + equipment(run.route)
        : routeText(run.route) || '尚未装配',
      mx,
      my + 6 * u,
      15,
      ink,
      0,
      sw - 18 * u,
    );
    const diff = previous ? run.score - previous.score : 0,
      next = nextRoute(this.records.playedRoutes, run.route);
    const info =
      '探索路线 ' +
      this.records.playedRoutes.length +
      '/8' +
      (run.tricks ? ' · 特技 ' + run.tricks + ' 次' : '') +
      (win && previous ? '   比上局 ' + (diff >= 0 ? '+' : '') + diff + ' 分' : '');
    this.text(info, mx, my + 26 * u, 12, '#466181', 0, sw - 20 * u);
    const tip = run.build
      ? !win
        ? '点左、中、右穿过绿门，避开红白条纹。'
        : (this.earned ? '★ 每日挑战完成！ ' : run.wheels === 1 ? '独轮冲线！ ' : '') +
          '城堡 +' +
          run.smashed * 150 +
          ' · 绿门 ' +
          run.boosts +
          '/6'
      : !win
        ? '绕过红白路障，经过绿色箭头可加速。'
        : next
          ? '下次试试 ' + routeText(next)
          : '八条路线全部跑通！';
    this.text(tip, mx, my + 45 * u, 12, '#466181');
    if (canReplay) {
      this.button('终点回放', mx - sw * 0.24, my + 80 * u, sw * 0.4, 39 * u, this.action.replay, 'dark', 15);
      this.button(
        '再来一局',
        mx + sw * 0.22,
        my + 80 * u,
        sw * 0.48,
        39 * u,
        this.action.start,
        'gold',
        16,
        'arrow',
      );
    } else
      this.button('再来一局', mx, my + 80 * u, sw - 66 * u, 39 * u, this.action.start, 'gold', 18, 'arrow');
    const advance = win && !!run.build && !challenge;
    if (advance) {
      this.text('下一赛道', mx, my + 120 * u, 14, ink);
      this.hit(mx, my + 120 * u, 92 * u, 32 * u, () => this.action.map((run.build!.course + 1) % 3, true));
    }
    const spread = advance ? 100 : 70;
    const x = mx - (win ? spread * u : 0);
    this.text('返回首页', x, my + 120 * u, 14, ink);
    this.hit(x, my + 120 * u, 95 * u, 32 * u, this.action.home);
    if (win) {
      this.text('挑战好友', mx + spread * u, my + 120 * u, 14, ink);
      this.hit(mx + spread * u, my + 120 * u, 95 * u, 32 * u, this.action.share);
    }
  }

  daily(age: number) {
    const { mx, my, u, sw } = this.sheet(age, 289);
    const task = this.workshop.daily;
    this.text('每日挑战 · ' + this.workshop.medals + ' 星', mx, my - 114 * u, 21, ink);
    this.text(
      courses[task.course].name + ' · ' + (this.workshop.done ? '今日已完成' : task.title),
      mx,
      my - 84 * u,
      14,
      ink,
    );
    this.button('挑战今日赛道', mx, my - 48 * u, sw * 0.78, 39 * u, () => this.action.map(task.course, true));
    courses.forEach((course, i) => {
      const y = my + (2 + i * 36) * u;
      this.rect(mx, y, sw * 0.89, 31 * u, this.workshop.build.course === i ? aqua : '#fff');
      this.text(course.name + '   ' + course.detail, mx, y, 13, ink, 0, sw * 0.87);
      this.hit(mx, y, sw * 0.89, 33 * u, () => this.action.map(i, false));
    });
    this.text('返回首页', mx, my + 113 * u, 15, ink);
    this.hit(mx, my + 113 * u, 140 * u, 36 * u, this.action.home);
  }
  garage(age: number) {
    const { mx, my, u, sw } = this.sheet(age, 292);
    const action = (label: string, x: number, y: number, w: number, callback: () => void, bg = '#fff') => {
      this.rect(mx + x * u, my + y * u, w * u, 27 * u, bg, 6);
      this.text(label, mx + x * u, my + y * u, 13, ink);
      this.hit(mx + x * u, my + y * u, w * u, 29 * u, callback);
    };
    this.text('造车台 · 点格子堆叠车顶', mx, my - 121 * u, 17, ink);
    paints.forEach((p, i) =>
      action(
        +this.draft[0] === i ? '✓' : '',
        (i - 1.5) * 68,
        -87,
        63,
        () => {
          this.draft = i + this.draft.slice(1);
        },
        p,
      ),
    );
    for (let j = 0; j < 15; j++) {
      const v = +this.draft[j + 1];
      action(
        v ? String(v) : '＋',
        ((j % 5) - 2) * 54,
        -54 + Math.floor(j / 5) * 31,
        50,
        () => {
          this.draft = stack(this.draft, j + 1);
        },
        ['#c7d8f2', paints[+this.draft[0]], '#fff', sun][v],
      );
    }
    patterns.forEach((p, i) =>
      action(['清空', '皇冠', '双角', '飞鸟'][i], (i - 1.5) * 68, 40, 63, () => {
        this.draft = this.draft[0] + p.slice(1);
      }),
    );
    const saved = this.workshop.collection;
    if (saved.length)
      saved.forEach((p, i) =>
        action('收藏' + (i + 1), (i - (saved.length - 1) / 2) * 48, 72, 46, () => {
          this.draft = p;
        }),
      );
    else this.text('每格最多三层，再点清空', mx, my + 72 * u, 12, ink);
    this.button('取消', mx - sw * 0.22, my + 110 * u, sw * 0.38, 35 * u, this.action.home, 'dark', 14);
    this.button(
      '保存并装车',
      mx + sw * 0.22,
      my + 110 * u,
      sw * 0.46,
      35 * u,
      () => this.action.save(this.draft),
      'gold',
      14,
    );
  }
  stats(age: number) {
    const { mx, my, sw, u } = this.sheet(age, 284);
    this.text('本机试玩记录', mx, my - 111 * u, 21, ink);
    this.text('三张赛道合计 · 仅本机手动模式', mx, my - 82 * u, 12, ink);
    this.records.playtest?.lines.forEach((line, i) =>
      this.text(line, mx, my + (-51 + i * 29) * u, 14, ink, 0, sw - 22 * u),
    );
    this.text('再开含中途重开 · 计时仅含已结算局', mx, my + 65 * u, 12, ink);
    this.button('返回图鉴', mx, my + 104 * u, sw * 0.7, 38 * u, this.action.showBook);
  }
  book(age: number, goal: RallyResult | null) {
    const { mx, my, sw, u } = this.sheet(age, 290, 445);
    const visited = this.records.playedRoutes,
      best = this.records.best;
    this.text(
      '路线册  ' + visited.length + '/8',
      mx - (this.records.playtest ? 44 : 0) * u,
      my - 117 * u,
      21,
      ink,
    );
    if (this.records.playtest) {
      this.rect(mx + 86 * u, my - 117 * u, 88 * u, 28 * u, aqua);
      this.text('本机记录', mx + 86 * u, my - 117 * u, 14, ink);
      this.hit(mx + 86 * u, my - 117 * u, 93 * u, 32 * u, this.action.stats);
    }
    this.text(
      best ? '最佳 ' + best.score + ' 分 · ' + equipment(best.route, !!best.build) : '三次装配，开出八条路线',
      mx,
      my - 90 * u,
      13,
      '#466181',
    );
    const width = (sw - 43 * u) / 2;
    routes.forEach((route, i) => {
      const x = mx + ((i % 2) - 0.5) * (width + 8 * u),
        y = my + (-62 + 30 * Math.floor(i / 2)) * u;
      const done = visited.includes(route);
      this.rect(x, y, width, 26 * u, done ? '#fff' : '#e2e9ef', 8);
      for (let j = 0; j < 3; j++) {
        const x0 = x - width / 2 + (15 + j * 23) * u;
        this.rect(x0, y, 20 * u, 20 * u, route[j] === 'S' ? sun : aqua, 6);
        this.text(moduleAt(j, route[j], this.records.course !== undefined).tag, x0, y, 12, ink);
      }
      this.text(
        this.records.course !== undefined && done
          ? carName(route)
          : best?.route === route
            ? '最佳'
            : done
              ? '完成'
              : '待探索',
        x + 32 * u,
        y,
        12,
        done ? ink : '#617391',
        0,
        width - 78 * u,
      );
    });
    this.text(
      goal
        ? '好友目标 ' + goal.score + ' 分 · ' + equipment(goal.route, !!goal.build)
        : '可载入网页或小游戏好友挑战码',
      mx,
      my + 61 * u,
      13,
      ink,
    );
    this.button(
      goal ? '退出挑战' : '粘贴挑战码',
      mx - sw * 0.225,
      my + 104 * u,
      sw * 0.411,
      39 * u,
      goal ? this.action.clearCode : this.action.loadCode,
      'dark',
      15,
    );
    this.button('返回首页', mx + sw * 0.225, my + 104 * u, sw * 0.411, 39 * u, this.action.home, 'gold', 15);
  }
}
