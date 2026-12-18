import type { RallyHud } from './RallyHud';
import { aqua, ink, sun } from './RallyPaint';
import { LENGTH, type RallyRun } from '../rally/RallyRun';
import type { RallyResult } from '../rally/RallyRecords';
import { cupStage, legStage, readCup, skins, type Payout, type TourSeason } from '../rally/TourSeason';
import { chassisHints, chassisNames } from '../rally/TourStages';
import { worlds } from '../rally/TourWorlds';
import { paints } from '../rally/Workshop';

export type EventPage = 'tour' | 'weekly' | 'endless' | 'closet';
type Action = {
  open(page: EventPage): void;
  home(): void;
  launch(continueRace: boolean): void;
  paste(): void;
  copy(): void;
  equip(id: number): void;
  replay(): void;
};

// The weekly board consists only of the local best and validated, explicitly imported runs.
export class MiniEvents {
  opponent = '';
  note = '';
  row = 0;
  skin = 0;
  private boardKey = '';
  private entries: { owner: number; hash: string; goal: RallyResult }[] = [];

  constructor(
    private h: RallyHud,
    private season: TourSeason,
    private a: Action,
  ) {}

  // Decode each imported trace only when the board changes. Don't retain its
  // playback samples for every entry while rendering the results animation.
  private get board() {
    const t = this.season;
    const key = [t.week, t.cup, ...t.friends].join('|');
    if (key !== this.boardKey) {
      this.boardKey = key;
      this.entries = t.board.map(({ owner, hash, goal }) => ({ owner, hash, goal }));
    }
    return this.entries;
  }

  refresh() {
    const before = this.season.week;
    this.season.refresh();
    if (before !== this.season.week) {
      this.row = 0;
      this.note = '新一周已开始，请重新选择对手';
    }
    if (this.opponent && ![this.season.cup, ...this.season.friends].includes(this.opponent))
      this.opponent = '';
    return before !== this.season.week;
  }

  receive(code: string) {
    this.refresh();
    const friend = readCup(code, this.season.week);
    if (!friend || !this.season.addFriend(code)) {
      this.note = friend ? '这是自己的周赛纪录' : '周赛码无效或已过期';
      return false;
    }
    this.opponent = friend.hash;
    this.row = Math.floor(this.board.findIndex((entry) => entry.hash === friend.hash) / 3);
    this.note = '已选择好友幽灵车';
    return true;
  }

  page(age: number, tab: Exclude<EventPage, 'tour'>) {
    const h = this.h,
      { mx, my, u, sw } = h.sheet(age, 302, 450);
    const w = sw - 32 * u;
    const top = my - 120 * u;
    const left = mx - w / 2;
    const right = top < h.view.top + 61 * u ? Math.min(mx + w / 2, h.view.toolsRight) : mx + w / 2;
    const span = (right - left) / 4;
    const tabs: EventPage[] = ['tour', 'weekly', 'endless', 'closet'];
    tabs.forEach((page, i) => {
      const x = left + (i + 0.5) * span;
      const active = page === tab;
      h.rect(x, top, span - 3 * u, 34 * u, active ? ink : '#dae7f5', 9);
      h.text(['选关', '周赛', '无尽', '收藏'][i], x, top, 15, active ? sun : ink);
      h.hit(x, top, span, 39 * u, () => this.a.open(page));
    });
    if (tab === 'weekly') this.weekly(mx, my, w);
    if (tab === 'endless') this.endless(mx, my, w);
    if (tab === 'closet') this.closet(mx, my, w);
  }

  private footer(x: number, y: number, w: number, label: string, fn: () => void, enabled = true) {
    const h = this.h,
      u = h.u;
    h.button('回首页', x - w * 0.34, y, w * 0.31, 40 * u, this.a.home, 'dark', 15);
    if (enabled) h.button(label, x + w * 0.17, y, w * 0.65, 40 * u, fn, 'gold', 16);
    else {
      h.rect(x + w * 0.17, y, w * 0.65, 40 * u, '#dae6ef');
      h.text(label, x + w * 0.17, y, 15, ink);
    }
  }

  private weekly(x: number, y: number, w: number) {
    this.refresh();
    const t = this.season,
      h = this.h,
      u = h.u,
      stage = cupStage(t.week);
    const board = this.board;
    const pages = Math.max(1, Math.ceil(board.length / 3));
    this.row = Math.min(this.row, pages - 1);
    h.text('本周赛道 · ' + stage.title + ' · 标准底盘', x, y - 85 * u, 16, ink, 0, w);
    h.text(this.note || '本机榜单 · 点选幽灵车，再点可取消', x, y - 63 * u, 12, '#315679', 0, w);
    if (!board.length) {
      h.rect(x, y, w, 89 * u, '#d6edf5');
      h.icon('trophy', x, y - 23 * u, 24 * u, ink);
      h.text('本周首次有效完赛 +30 金币', x, y + 4 * u, 15, ink);
      h.text('粘贴好友的周赛码，和幽灵车同场比赛', x, y + 24 * u, 12, ink, 0, w - 8 * u);
    }
    const inner = pages > 1 ? w - 76 * u : w;
    if (pages > 1) {
      for (const dir of [-1, 1])
        h.button(
          dir < 0 ? '‹' : '›',
          x + dir * (w / 2 - 17 * u),
          y,
          34 * u,
          45 * u,
          () => {
            this.row = (this.row + dir + pages) % pages;
          },
          'dark',
          18,
        );
    }
    board.slice(this.row * 3, this.row * 3 + 3).forEach((entry, i) => {
      const line = y + (i - 1) * 34 * u,
        selected = entry.hash === this.opponent;
      h.rect(x, line, inner, 31 * u, selected ? ink : '#fff');
      const tag = entry.owner ? '好友 ' + entry.owner : '自己';
      h.text(
        (selected ? '✓ ' : '') +
          (this.row * 3 + i + 1) +
          '  ' +
          tag +
          '   ' +
          entry.goal.score +
          ' 分   ' +
          entry.goal.seconds.toFixed(2) +
          ' 秒',
        x,
        line,
        13,
        selected ? sun : ink,
        0,
        inner - 10 * u,
      );
      h.hit(x, line, inner, 34 * u, () => {
        if (this.refresh()) return;
        this.opponent = selected ? '' : entry.hash;
        this.note = this.opponent ? '已选择' + tag + '的幽灵车' : '';
      });
    });
    h.button(
      '粘贴周赛码',
      x - (t.cup ? w * 0.25 : 0),
      y + 72 * u,
      w * 0.48,
      35 * u,
      this.a.paste,
      'blue',
      14,
    );
    if (t.cup) h.button('复制周赛码', x + w * 0.25, y + 72 * u, w * 0.48, 35 * u, this.a.copy, 'dark', 14);
    this.footer(x, y + 116 * u, w, this.opponent ? '挑战幽灵车' : '开始周赛', () => this.a.launch(false));
  }

  private endless(x: number, y: number, w: number) {
    const h = this.h,
      t = this.season,
      u = h.u;
    h.text('无尽接力', x, y - 81 * u, 21, ink);
    h.rect(x, y - 41 * u, w, 43 * u, ink);
    h.text('最远纪录  ' + t.endless + ' 米', x, y - 41 * u, 19, sun);
    h.text('首棒  ' + worlds[legStage(0).world].name + ' · ' + legStage(0).title, x, y - 3 * u, 15, ink);
    h.text('连续冲线累加距离，损伤带到下一棒', x, y + 19 * u, 13, '#345676', 0, w);
    chassisNames.forEach((name, i) => {
      const cx = x + ((i - 1.5) * w) / 4,
        active = i === t.chassis;
      h.rect(cx, y + 51 * u, w / 4 - 4 * u, 33 * u, active ? ink : '#dae6f3');
      h.text(name + '底盘', cx, y + 51 * u, 13, active ? sun : ink);
      h.hit(cx, y + 51 * u, w / 4, 38 * u, () => {
        if (i === t.chassis) return;
        t.select(i);
        this.a.open('endless');
      });
    });
    h.text(chassisHints[t.chassis], x, y + 82 * u, 12, '#345676');
    this.footer(x, y + 116 * u, w, '开始接力', () => this.a.launch(false));
  }

  private closet(x: number, y: number, w: number) {
    const h = this.h,
      u = h.u,
      t = this.season;
    const page = Math.floor(this.skin / 8);
    const pages = Math.ceil(skins.length / 8);
    const step = (dir: number) => {
      this.skin = ((page + dir + pages) % pages) * 8;
    };
    h.button('上一页', x - w / 2 + 30 * u, y - 79 * u, 60 * u, 33 * u, () => step(-1), 'dark', 12);
    h.button('下一页', x + w / 2 - 30 * u, y - 79 * u, 60 * u, 33 * u, () => step(1), 'dark', 12);
    h.text('车顶 ' + t.skins.size + '/32  ·  金币 ' + t.coins, x, y - 86 * u, 14, ink, 0, w - 128 * u);
    h.text('第 ' + (page + 1) + ' / ' + pages + ' 页', x, y - 71 * u, 11, '#365570');
    skins.slice(page * 8, page * 8 + 8).forEach(({ design }, i) => {
      const id = page * 8 + i;
      const cx = x + (((i % 4) - 1.5) * w) / 4,
        cy = y + (-31 + 56 * Math.floor(i / 4)) * u;
      const chosen = this.skin === id;
      h.rect(cx, cy, w / 4 - 4 * u, 51 * u, chosen ? ink : '#dbeaf4');
      const paint = paints[+design[0]];
      h.rect(cx, cy - 7 * u, 48 * u, 29 * u, paint, 6);
      for (let j = 0; j < 15; j++) {
        const n = +design[j + 1],
          px = cx + ((j % 5) - 2) * 8 * u,
          py = cy + (Math.floor(j / 5) - 2) * 8 * u;
        h.rect(px, py, 6 * u, 6 * u, ['#00000024', '#fff', sun, aqua][n], 1.5);
      }
      const equipped = h.workshop.build.design === design;
      h.text(
        '款式 ' + (id + 1) + (equipped ? ' · 装车' : t.skins.has(id) ? ' ✓' : ''),
        cx,
        cy + 16 * u,
        10,
        chosen ? sun : ink,
        0,
        w / 4 - 8 * u,
      );
      h.hit(cx, cy, w / 4, 55 * u, () => {
        this.skin = id;
      });
    });
    const item = skins[this.skin],
      owned = t.skins.has(this.skin);
    const equipped = h.workshop.build.design === item.design;
    const cost = owned ? 0 : item.price;
    h.text(item.name + '   ·   ' + (owned ? '已收藏' : cost + ' 金币'), x, y + 66 * u, 14, ink);
    h.text('车型图鉴 ' + t.catalogue.size + '/32  ·  车顶不影响性能', x, y + 83 * u, 11, '#365570');
    this.footer(
      x,
      y + 116 * u,
      w,
      equipped
        ? '已装车'
        : cost > t.coins
          ? '还差 ' + (cost - t.coins) + ' 金币'
          : owned
            ? '装上车顶'
            : '兑换并装车',
      () => this.a.equip(this.skin),
      !equipped && cost <= t.coins,
    );
  }

  result(
    age: number,
    run: RallyRun,
    mode: 'weekly' | 'endless',
    award: Payout | null,
    leg: number,
    week: number,
    canReplay: boolean,
    opponent?: RallyResult,
  ) {
    const h = this.h,
      t = this.season;
    const { mx: x, my: y, sw, u } = h.sheet(age, 283, 420),
      w = sw - 33 * u;
    const weekly = mode === 'weekly',
      win = !!award?.stars;
    const title = weekly ? '周赛' : '接力第 ' + (leg + 1) + ' 棒';
    h.text(title + (win ? ' · 顺利冲线' : ' · 车身散架了'), x, y - 109 * u, 20, ink);
    h.rect(x, y - 58 * u, w, 51 * u, ink);
    h.text(
      weekly ? run.score + ' 分' : '累计 ' + Math.floor(leg * LENGTH + run.d) + ' 米',
      x,
      y - 58 * u,
      24,
      sun,
    );
    const best = weekly ? this.board.find((entry) => entry.owner === 0)?.goal.score : 0;
    const detail = weekly
      ? week !== t.week
        ? '已跨周，本局不计入新榜'
        : best
          ? '本周最佳 ' + best + ' 分'
          : '本周尚无有效纪录'
      : '最远 ' + t.endless + ' 米  ·  ' + (win ? '累计损伤 ' + run.hits + '/3' : '接力结束');
    h.text(detail, x, y - 13 * u, 15, ink);
    let performance = '用时 ' + run.time.toFixed(2) + ' 秒 · 绿门 ' + run.boosts + '/6 · 金砖 ' + run.bricks;
    if (weekly && win && opponent) {
      const delta = run.score - opponent.score;
      const seconds = opponent.seconds - run.result.seconds;
      performance =
        '对比幽灵车 · ' +
        (delta
          ? (delta > 0 ? '领先 ' : '落后 ') + Math.abs(delta) + ' 分'
          : seconds
            ? '同分，' + (seconds > 0 ? '快 ' : '慢 ') + Math.abs(seconds).toFixed(2) + ' 秒'
            : '同分同时冲线');
    }
    h.text(performance, x, y + 11 * u, 13, '#365570');
    h.text(
      award && win
        ? '经验 +' + award.xp + '   金币 +' + (award.coins + award.bonus)
        : '看绿门提示，提前按下对应方向',
      x,
      y + 35 * u,
      14,
      ink,
    );
    h.button(
      weekly ? '周赛榜' : '接力设置',
      x - w * 0.32,
      y + 72 * u,
      w * 0.34,
      39 * u,
      () => this.a.open(mode),
      'dark',
      14,
    );
    if (weekly && t.cup && week === t.week)
      h.button('复制周赛码', x + w * 0.01, y + 72 * u, w * 0.3, 39 * u, this.a.copy, 'blue', 13);
    const pair = weekly && t.cup && week === t.week;
    h.button(
      weekly ? '再战一局' : win ? '下一棒' : '重新接力',
      x + w * (pair ? 0.33 : 0.18),
      y + 72 * u,
      w * (pair ? 0.31 : 0.61),
      39 * u,
      () => this.a.launch(!weekly && win),
      'gold',
      15,
    );
    const off = canReplay ? w * 0.24 : 0;
    h.text('返回首页', x - off, y + 117 * u, 14, ink);
    h.hit(x - off, y + 117 * u, w * 0.46, 34 * u, this.a.home);
    if (canReplay) {
      h.text('终点回放', x + off, y + 117 * u, 14, ink);
      h.hit(x + off, y + 117 * u, w * 0.46, 34 * u, this.a.replay);
    }
  }
}
