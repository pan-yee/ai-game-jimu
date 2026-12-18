import type { RallyHud } from './RallyHud';
import type { EventPage } from './MiniEvents';
import { ink, sun } from './RallyPaint';
import type { RallyRun } from '../rally/RallyRun';
import { chapter, type Payout, type TourSeason } from '../rally/TourSeason';
import {
  stages,
  chassisNames,
  chassisHints,
  goalMet,
  goalProgress,
  type TourStage,
} from '../rally/TourStages';
import { worlds } from '../rally/TourWorlds';

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

// Native canvas sheets deliberately share stage rules and save data with the web game.
export class MiniTour {
  constructor(
    private hud: RallyHud,
    private season: TourSeason,
    private open: (id: number) => void,
    private play: (id: number) => void,
    private home: () => void,
    private page: (page: EventPage) => void,
    private replay: () => void,
  ) {}

  map(age: number, stage: TourStage) {
    const h = this.hud,
      season = this.season;
    const { mx, my, sw, u } = h.sheet(age, 302, 460);
    const w = sw - 30 * u;
    const world = worlds[stage.world];
    const first = stage.world * 8;
    const active = season.unlocked(stage.id);
    const top = my - 121 * u;
    // Keep the first row's actions outside native capsules on short landscape phones.
    const x1 = mx - w / 2;
    const x2 = top < h.view.top + 61 * u ? Math.min(mx + w / 2, h.view.toolsRight) : mx + w / 2;
    const nav = Math.min(62 * u, (x2 - x1) * 0.24);
    const labelW = x2 - x1 - 2 * nav - 8 * u;
    const shift = (dir: number) => {
      const page = (stage.world + dir + worlds.length) % worlds.length;
      this.open(Math.floor(season.next / 8) === page ? season.next : page * 8);
    };
    h.button('上一章', x1 + nav / 2, top, nav, 34 * u, () => shift(-1), 'dark', 13);
    h.button('下一章', x2 - nav / 2, top, nav, 34 * u, () => shift(1), 'dark', 13);
    h.text('第 ' + (stage.world + 1) + ' 章  ' + world.name, (x1 + x2) / 2, top - 8 * u, 16, ink, 0, labelW);
    h.text(
      '巡回赛  ★ ' + season.total + ' / ' + stages.length * 3,
      (x1 + x2) / 2,
      top + 9 * u,
      11,
      world.ink,
      0,
      labelW,
    );

    // Two rows on a continuous bend. Numbers keep the route legible without lock glyphs.
    const span = (w - 12 * u) / 4;
    const centre = my - 56 * u;
    h.rect(mx, centre, w, 88 * u, world.ink, 14);
    h.rect(mx, centre - 20 * u, 3 * span, 6 * u, world.color);
    h.rect(mx + 1.5 * span, centre, 6 * u, 40 * u, world.color);
    h.rect(mx, centre + 20 * u, 3 * span, 6 * u, world.color);
    for (let i = 0; i < 8; i++) {
      const id = first + i;
      const allowed = season.unlocked(id);
      const chosen = stage.id === id;
      const x = mx + (i < 4 ? i - 1.5 : 5.5 - i) * span;
      const y = centre + (i < 4 ? -20 : 20) * u;
      h.rect(x, y, span - 8 * u, 34 * u, chosen ? sun : allowed ? '#fff' : '#304760', 9);
      h.text('第' + (id + 1) + '关', x, y - 7 * u, 13, chosen || allowed ? ink : '#d3e0ed');
      h.text(
        allowed ? stars(season.stars[id]) : '未解锁',
        x,
        y + 7 * u,
        10,
        chosen || allowed ? '#785119' : '#b1c0cb',
      );
      h.hit(x, y, span, 40 * u, () => this.open(id));
    }

    h.text(stage.title + '  ·  ' + stage.goals[0], mx, my + 2 * u, 16, ink, 0, w);
    h.text('加星  ' + stage.goals.slice(1).join('  ·  '), mx, my + 21 * u, 12, '#47627f', 0, w);
    chassisNames.forEach((name, i) => {
      const selected = season.chassis === i;
      const x = mx + ((i - 1.5) * w) / 4;
      const y = my + 51 * u;
      h.rect(x, y, w / 4 - 4 * u, 32 * u, selected ? ink : '#d9e9f4', 8);
      h.text(name + '底盘', x, y, 13, selected ? sun : ink);
      h.hit(x, y, w / 4, 39 * u, () => {
        season.select(i);
        if (!selected) this.open(stage.id);
      });
    });
    h.text(chassisHints[season.chassis], mx, my + 81 * u, 12, '#385775', 0, w);
    const y = my + 116 * u;
    const tabWidth = w * 0.155;
    const actions = [
      this.home,
      () => this.page('weekly'),
      () => this.page('endless'),
      () => this.page('closet'),
    ];
    actions.forEach((fn, i) => {
      const x = mx - w / 2 + (i + 0.5) * tabWidth;
      h.rect(x, y, tabWidth - 3 * u, 39 * u, i === 0 ? ink : '#b3eafe', 9);
      h.text(
        ['回首页', '周赛', '无尽', '收藏'][i],
        x,
        y,
        i === 0 ? 12 : 14,
        i === 0 ? '#fff' : ink,
        0,
        tabWidth - 5 * u,
      );
      h.hit(x, y, tabWidth, 42 * u, fn);
    });
    h.button(
      active ? '挑战第 ' + (stage.id + 1) + ' 关' : '去第 ' + (season.next + 1) + ' 关解锁',
      mx + w * 0.316,
      y,
      w * 0.36,
      40 * u,
      () => (active ? this.play(stage.id) : this.open(season.next)),
      active ? 'gold' : 'blue',
      16,
    );
  }

  result(age: number, run: RallyRun, award: Payout | null, canReplay: boolean) {
    const h = this.hud,
      s = run.stage!;
    const { mx, my, sw, u } = h.sheet(age, 294, 420);
    const w = sw - 34 * u;
    const earned = award?.stars ?? 0;
    const next = earned > 0 && this.season.unlocked(s.id + 1);
    const caption = earned
      ? next
        ? '挑战成功'
        : '巡回赛通关'
      : run.tourFailure || (run.crashed ? '车身散架了' : '主目标未达成');
    const world = worlds[s.world];
    h.rect(mx, my - 119 * u, w, 30 * u, world.ink);
    h.text(chapter(s) + '  ' + s.title + '  ·  ' + caption, mx, my - 119 * u, 16, '#fff', 0, w - 10 * u);
    h.text(stars(earned), mx - w * 0.24, my - 82 * u, 25, '#9d5904');
    h.text(run.score + ' 分', mx + w * 0.23, my - 82 * u, 22, ink);
    s.goals.forEach((name, i) => {
      const met = !!earned && goalMet(s, run, i);
      const y = my + (-45 + 30 * i) * u;
      h.rect(mx, y, w, 26 * u, met ? '#c0f8dd' : '#e1eaf2', 8);
      h.text((i === 0 ? '主目标  ' : '加星  ') + name, mx - w * 0.17, y, 13, ink, 0, w * 0.62);
      h.text(goalProgress(s, run, i), mx + w * 0.32, y, 13, met ? '#006246' : '#873625', 0, w * 0.34);
    });
    const tip =
      run.tourFailure === '超时'
        ? '试试竞速底盘，选件时也在计时'
        : run.crashed || run.tourFailure
          ? '绿门提示出现后，提前点按对应方向'
          : '推荐路线  ' + s.tips.join(' · ');
    h.text(
      earned && award
        ? '经验 +' + award.xp + '   金币 +' + (award.coins + award.bonus) + '   累计 ★ ' + this.season.total
        : tip,
      mx,
      my + 47 * u,
      13,
      ink,
      0,
      w,
    );
    const width = w * (next ? 0.31 : 0.47);
    const row = my + 87 * u;
    h.button('选关', mx - w * (next ? 0.33 : 0.25), row, width, 40 * u, () => this.open(s.id), 'dark', 16);
    h.button(
      '重试',
      mx + (next ? 0 : w * 0.25),
      row,
      width,
      40 * u,
      () => this.play(s.id),
      next ? 'blue' : 'gold',
      16,
    );
    if (next) h.button('下一关', mx + w * 0.33, row, width, 40 * u, () => this.play(s.id + 1), 'gold', 16);
    const off = canReplay ? w * 0.24 : 0;
    h.text('返回首页', mx - off, my + 126 * u, 14, ink);
    h.hit(mx - off, my + 126 * u, w * 0.46, 32 * u, this.home);
    if (canReplay) {
      h.text('终点回放', mx + off, my + 126 * u, 14, ink);
      h.hit(mx + off, my + 126 * u, w * 0.46, 32 * u, this.replay);
    }
  }
}
