import type { RallyRun } from './RallyRun';
import type { TimeTrial } from './TimeTrial';
import { carName, courses } from './Workshop';

export const badges = ['原装', '青铜', '白银', '黄金'];
const limits = [0, 1, 4, 9];
const objectives = ['单局连收 20 块金砖', '单局无碰撞冲线', '32 秒内冲线'];
type Store = Pick<Storage, 'getItem' | 'setItem'>;

// Each course gets three permanent bits. No currency, session IDs or clock dependencies.
export class Career {
  private key = 'block_squad_licence_v1';
  private mask = 0;
  ghost = true;
  equipped = true;
  constructor(private store?: Store) {
    try {
      const data = JSON.parse((store ?? localStorage).getItem(this.key) || '{}');
      if (Number.isInteger(data.mask) && data.mask >= 0 && data.mask < 512) this.mask = data.mask;
      this.ghost = data.ghost !== false;
      this.equipped = data.equipped !== false;
    } catch {
      /* Storage may be unavailable in an embedded game. */
    }
  }
  private save() {
    try {
      const { mask, ghost, equipped } = this;
      (this.store ?? localStorage).setItem(this.key, JSON.stringify({ mask, ghost, equipped }));
    } catch {
      /* Keep the session playable. */
    }
  }
  toggle(option: 'ghost' | 'equipped') {
    this[option] = !this[option];
    this.save();
  }
  get count() {
    return this.mask.toString(2).split('1').length - 1;
  }
  get level() {
    const n = this.count;
    return n === 9 ? 3 : n >= 4 ? 2 : n >= 1 ? 1 : 0;
  }
  get badge() {
    return this.equipped ? this.level : 0;
  }
  get next() {
    return this.level === 3
      ? '全部达成'
      : '再拿 ' + (limits[this.level + 1] - this.count) + ' 枚解锁' + badges[this.level + 1] + '套件';
  }
  importFinish(course: number) {
    const flag = 1 << (course * 3);
    if (!(this.mask & flag)) {
      this.mask |= flag;
      this.save();
    }
  }
  goals(course: number) {
    return ['首次冲线', objectives[course], '同局 3 次完美拼装、3 次特技、6 道绿门'].map((name, i) => ({
      name,
      done: !!(this.mask & (1 << (course * 3 + i))),
    }));
  }
  finish(r: RallyRun) {
    if (!r.build || r.automatic || !r.finished || r.crashed) return 0;
    const before = this.count;
    const c = r.build.course;
    const target = [r.maxStreak >= 20, r.hits === 0, r.result.seconds <= 32][c];
    const ace = r.perfectCount === 3 && r.tricks === 3 && r.boosts === 6;
    this.mask |= (1 | (target ? 2 : 0) | (ace ? 4 : 0)) << (c * 3);
    if (before !== this.count) this.save();
    return this.count - before;
  }
}

export function careerPanel(career: Career, trial: TimeTrial, course: number) {
  const board = trial.board;
  const rows = board
    .map(
      (r, i) =>
        `<li><i>${i + 1}</i><strong>${carName(r.route)}</strong><span>${r.score} 分</span><b>${r.seconds.toFixed(2)} s</b></li>`,
    )
    .join('');
  return `<div class="rr-overlay"><section class="rr-sheet rr-career" role="dialog" aria-label="车手生涯">
    <div class="rr-row"><h2>车手生涯</h2><button class="rr-link" data-do="home">返回首页</button></div>
    <div class="rr-medal tier-${career.level}">
      <div><b>${career.count} / 9 枚勋章</b><small>${career.next}</small></div>
      <button data-do="badge" ${!career.level ? 'disabled' : ''} aria-pressed="${!!career.badge}">${career.level ? badges[career.level] + (career.equipped ? ' · 已装车' : ' · 装车') : '青铜待解锁'}</button>
    </div>
    <nav class="rr-row" aria-label="查看各赛道">${courses.map((c, i) => `<button data-do="tab" data-value="${i}" aria-pressed="${i === course}">${c.name}</button>`).join('')}</nav>
    <ul>${career
      .goals(course)
      .map((g) => `<li class="${g.done ? 'won' : ''}"><i>${g.done ? '★' : '☆'}</i>${g.name}</li>`)
      .join('')}</ul>
    <div class="rr-row"><b>本机用时榜 · 前五名</b><button class="rr-ghost-switch" data-do="ghost" aria-pressed="${career.ghost}">个人幽灵车 ${career.ghost ? '开' : '关'}</button></div>
    ${rows ? '<ol>' + rows + '</ol>' : '<p>首次冲线后，这里会保存你的最快行车轨迹。<br>再跑一次，和自己的幽灵车竞速。</p>'}
    <button data-do="raceCourse" class="rr-button primary" data-value="${course}">${board.length && career.ghost ? '挑战个人最快' : '出发'} · ${courses[course].name}</button>
    <div class="rr-row rr-career-links"><button data-do="collection" class="rr-link">车型图鉴与好友挑战</button>
    ${rows ? '<button data-do="shareBest" class="rr-link">分享最快纪录</button>' : ''}</div>
    <div class="rr-share" aria-live="polite"></div>
  </section></div>`;
}
