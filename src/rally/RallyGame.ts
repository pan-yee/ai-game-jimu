import {
  Workshop,
  courses,
  paints,
  paintNames,
  moduleAt,
  equipment,
  carName,
  stack,
  patterns,
  STOCK,
} from './Workshop';
import './rally.css';
import { nextRoute, readDuel, routeBook, routeText } from './RallyBook';
import { badges, Career, careerPanel } from './Career';
import { TimeTrial, type GhostFrame } from './TimeTrial';
import { audioManager as sound } from '../audio/AudioManager';
import { platformBridge as bridge } from '../systems/PlatformBridge';
import { challengeHash, RallyRecords, RallyResult } from './RallyRecords';
import {
  clamp,
  FIT,
  fitFraction,
  GATES,
  LENGTH,
  lanePart,
  Part,
  RallyRun,
  RunEvent,
  Side,
  TRICK,
} from './RallyRun';
import { rallyLogo } from './RallyLogo';
import { RallyScene } from './RallyScene';
import { CanvasScene } from './CanvasScene';
import { RaceTouch, type Lane } from './RaceTouch';

const paths = {
  wing: 'M2 5l10 4 10-4-2 7-6 2-2 5-2-5-6-2z',
  float: 'M2 13l10 3 10-3-3 6H5zM12 3v9m0-9 6 7h-6',
  turbo: 'M4 10l8-6 8 6M4 16l8-6 8 6M4 22l8-6 8 6',
  magnet: 'M4 4v10a8 8 0 0016 0V4h-5v10a3 3 0 01-6 0V4zM4 9h5m6 0h5',
  calendar: 'M3 6h18v15H3zM7 3v5m10-5v5M3 11h18m-13 5 3 2 5-4',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  launch: 'm4 5 7 7-7 7m9-14 7 7-7 7',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  center: 'M5 19V5m14 14V5M12 19V5m-3 4 3-4 3 4',
  drive: 'M4 16a9 9 0 1 1 16 0M12 14l5-6M5 20h14',
  back: 'M19 12H5m6-6-6 6 6 6',
  pause: 'M8 5v14M16 5v14',
  trophy: 'M6 3h12v6a6 6 0 0 1-12 0zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-4 1h8',
  spring: 'M3 3h18M3 21h18M5 17l14-4-14-3 14-4',
  wide: 'M12 2a10 10 0 1 0 .01 0M12 7a5 5 0 1 0 .01 0M12 2v3m10 7h-3m-7 10v-3M2 12h3',
  brick: 'm2 9 10-5 10 5-10 5zM2 9v7l10 5 10-5V9M12 14v7m-3-11 2-1m3-1 1-.5',
  settings: 'M4 6h5m4 0h7M4 18h8m4 0h4M4 12h1m4 0h11M9 4v4m0-4h4v4H9m-4 2v4h4v-4Zm7 6v4h4v-4Z',
  flag: 'M4 21V4c6-5 10 4 17-1v11c-7 5-11-4-17 1',
  retry: 'M3 4v6h6m-6 0a9 9 0 1 1 2 9',
  heart: 'M12 21 3 12C-2 5 7 0 12 6 17 0 26 5 21 12Z',
  share: 'M8 9H4v12h16V9h-4m-4 5V2m-4 4 4-4 4 4',
};
function icon(name: keyof typeof paths) {
  return (
    '<svg viewBox="0 0 24 24" fill="' +
    (name === 'heart' ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
const partName = (p: Part) => (p === 'spring' ? '弹簧' : '宽胎');
const timeText = (seconds: number) => seconds.toFixed(2) + ' s';
const nameOf = (i: number) => ['珊瑚浅湾', '灯塔岬角', '日光码头'][i];
type State = 'garage' | 'daily' | 'ending' | 'lobby' | 'book' | 'race' | 'paused' | 'result';
interface Options {
  campaign: () => void;
  settings: () => void;
}
export class RallyGame {
  private run = new RallyRun();
  private scene: RallyScene | CanvasScene;
  private view = document.createElement('div');
  private state: State = 'lobby';
  private frame = 0;
  private lastTick = 0;
  private preview: Part = 'wide';
  private abort = new AbortController();
  private pressed = new Set<string>();
  private touch = new RaceTouch();
  private rotation?: { id: number; start: number; last: number };
  private duel = readDuel(location.hash);
  private pendingDuel?: ReturnType<typeof readDuel>;
  private get challenge() {
    return this.duel?.goal ?? null;
  }
  private career = new Career();
  private tab = 0;
  private trials = courses.map((_, i) => new TimeTrial(i));
  private raceGhost: ((time: number) => GhostFrame | null) | null = null;
  private reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  private get trial() {
    const course = this.build?.course;
    return this.auto || course === undefined ? undefined : this.trials[course];
  }
  private auto = !this.challenge && new URLSearchParams(location.search).get('rally') === 'auto';
  private workshop = new Workshop();
  private draft = STOCK;
  private records = this.readRecords();
  private get build() {
    return this.challenge ? (this.challenge.build ?? null) : this.workshop.build;
  }
  private readRecords() {
    return new RallyRecords(this.auto ? 'auto' : 'manual', undefined, this.build?.course);
  }
  private ending = 0;
  private controlsKey = '';
  private promptUntil = 0;
  private transient = 0;
  private laneButtons: HTMLButtonElement[] = [];
  private marker?: HTMLElement;
  private timing?: HTMLElement;
  private courseLabel(course?: number) {
    const name = course === undefined ? '经典海岛' : courses[course].name;
    const arrows = !this.challenge;
    return `<div class="rr-route">
      ${arrows ? '<button data-do="previous" aria-label="上一赛道">' + icon('left') + '</button>' : ''}
      <button class="rr-map" data-do="course" ${arrows ? '' : 'disabled'}>${icon('flag')} ${name} <b>/</b> ${LENGTH} m</button>
      ${arrows ? '<button data-do="course" aria-label="下一赛道">' + icon('right') + '</button>' : ''}
    </div>`;
  }
  private hud!: Record<string, HTMLElement>;

  constructor(
    mount: HTMLElement,
    ui: HTMLElement,
    private options: Options,
  ) {
    try {
      this.scene = new RallyScene(mount);
      mount.querySelector('canvas')?.addEventListener(
        'webglcontextlost',
        () => {
          // Preserve the current race, book and input bindings when a mobile browser
          // reclaims the GPU. Intentional navigation removes this listener first.
          this.pause();
          this.scene.dispose();
          this.scene = new CanvasScene(mount);
          this.scene.preview(this.preview);
          this.scene.setBadge(this.build ? this.career.badge : 0);
          this.scene.setGhost(this.raceGhost?.(this.run.time) ?? null);
          if (this.state === 'lobby') this.home();
          else this.scene.render(this.run, 0, this.state === 'book');
        },
        { once: true, signal: this.abort.signal },
      );
    } catch (error) {
      console.warn('3D 场景不可用，切换至 2D 赛道', error);
      this.scene = new CanvasScene(mount);
    }
    this.view.className = 'rally';
    ui.appendChild(this.view);
    courses.forEach((_, i) => {
      if (new RallyRecords('manual', undefined, i).best) this.career.importFinish(i);
    });
    this.home();
    const opts = { signal: this.abort.signal };
    this.view.addEventListener('click', this.click, opts);
    window.addEventListener(
      'hashchange',
      () => {
        const duel = readDuel(location.hash);
        if (!duel && location.hash) return;
        this.pendingDuel = duel;
        // Fragment navigation does not reload the game. Never change opponents mid-race.
        if (this.state !== 'race' && this.state !== 'paused' && this.state !== 'ending') this.home();
      },
      opts,
    );
    this.view.addEventListener('pointerdown', this.down, opts);
    this.view.addEventListener('pointermove', this.move, opts);
    this.view.addEventListener('pointerup', this.up, opts);
    this.view.addEventListener('pointercancel', this.cancel, opts);
    this.view.addEventListener('lostpointercapture', this.cancel, opts);
    window.addEventListener('keydown', this.keyDown, opts);
    window.addEventListener('keyup', this.keyUp, opts);
    window.addEventListener('blur', this.pause, opts);
    window.addEventListener('resize', this.resize, opts);
    document.addEventListener('visibilitychange', this.hidden, opts);
    this.frame = requestAnimationFrame(this.tick);
  }

  private home() {
    this.resetInput();
    bridge.notifyGameplayStop();
    sound.playBgm('lobby');
    this.state = 'lobby';
    if (this.pendingDuel !== undefined) {
      this.duel = this.pendingDuel;
      this.pendingDuel = undefined;
      this.auto = false;
      this.records = this.readRecords();
    }
    this.raceGhost = null;
    this.workshop.refresh();
    if (this.records.course !== this.build?.course) this.records = this.readRecords();
    this.run = new RallyRun(undefined, false, this.build);
    this.scene.reset();
    this.scene.preview(this.preview);
    const best = this.records.best;
    const build = this.build;
    this.scene.setBadge(build ? this.career.badge : 0);
    const trophy =
      !this.challenge && !this.auto
        ? `<button class="rr-best" data-do="career" title="车手生涯、图鉴与好友挑战">${icon('trophy')}生涯 ${this.career.count}/9</button>`
        : `<button class="rr-best" data-do="book" aria-label="路线册与好友挑战">${icon('trophy')} ${best ? best.score : this.records.playedRoutes.length + '/8'}</button>`;

    this.view.innerHTML = `
      <div class="rr-home course-${build?.course ?? 0}">
        <header class="rr-top">
          <span class="rr-brand"><i class="rr-check"></i>积木小队</span>
          <div class="rr-tools">${!this.challenge ? '<button class="rr-best rr-daily" data-do="daily">' + icon('calendar') + (this.workshop.done ? '已摘星' : '每日挑战') + '</button>' : '<button class="rr-best" data-do="clear">退出挑战</button>'}${trophy}
          <button class="rr-circle" data-do="settings" aria-label="音画设置">${icon('settings')}</button></div>
        </header>
        <section class="rr-title">
          ${rallyLogo(!!build)}
          <p class="${this.challenge || this.auto ? 'mode' : ''}">${this.challenge ? (this.duel?.replay ? '好友幽灵车 · ' + timeText(this.challenge.seconds) : '好友挑战') + ' · ' + this.challenge.score + ' 分' : this.auto ? '自动装配 · 试驾模式' : build?.course === 0 ? '一路拼装，撞碎终点城堡！' : courses[build?.course ?? 0].detail}</p>
          ${this.courseLabel(build?.course)}
        </section>
        <div class="rr-preview" aria-label="试装零件">
          ${(['spring', 'wide'] as Part[]).map((p) => `<button data-do="${p}" aria-pressed="${p === this.preview}">${icon(p)}${partName(p)}</button>`).join('')}
        </div>
        <div class="rr-start">
          <button class="rr-button primary" data-do="start">${this.challenge ? '接受挑战' : '开始飞驰'}${icon('launch')}</button>
          <div class="rr-secondary">
            ${this.challenge ? '<button class="rr-button dark" data-do="book">挑战详情</button>' : '<button class="rr-button dark" data-do="garage">' + icon('brick') + ' 造车台</button>'}
            ${this.scene instanceof CanvasScene ? '<small class="rr-compat">2D 模式 · 战役需 WebGL 2</small>' : '<button class="rr-button dark" data-do="campaign">经典战役</button>'}
          </div>
        </div>
      </div>`;
  }

  private garage() {
    this.state = 'garage';
    this.run = new RallyRun(undefined, false, { ...this.workshop.build, design: this.draft });
    const cells = [...this.draft.slice(1)]
      .map(
        (height, i) =>
          `<button data-do="stack" data-value="${i + 1}" aria-label="第${i + 1}格，${height}层" class="level${height}">${height === '0' ? '＋' : height}</button>`,
      )
      .join('');
    const collection = this.workshop.collection;
    this.view.innerHTML = `<section class="rr-studio" style="--paint:${paints[+this.draft[0]]}">
      <div class="rr-row"><h2>造车台</h2><button data-do="home">取消</button></div>
      <div class="rr-colors">${paints.map((p, i) => `<button aria-label="${paintNames[i]}" data-do="paint" data-value="${i}" style="background:${p}" aria-pressed="${+this.draft[0] === i}"></button>`).join('')}<b>${paintNames[+this.draft[0]]}</b></div>
      <p>点格子拼车顶 · 叠三层后清空</p>
      <div class="rr-grid">${cells}</div>
      <div class="rr-row">${patterns.map((p, i) => `<button data-do="pattern" data-value="${p}">${['清空', '皇冠', '双角', '飞鸟'][i]}</button>`).join('')}</div>
      ${collection.length ? '<div class="rr-row rr-saves">收藏 ' + collection.map((p, i) => `<button data-do="restore" style="border-color:${paints[+p[0]]}" data-value="${p}">${i + 1}</button>`).join('') + '</div>' : ''}
      <button class="rr-button primary" data-do="save">保存并装车</button>
    </section>`;
  }
  private daily() {
    this.state = 'daily';
    this.workshop.refresh();
    const t = this.workshop.daily;
    this.view.innerHTML = `<div class="rr-overlay"><section class="rr-sheet rr-tasks">
      <div class="rr-ribbon">${icon('calendar')} 每日挑战 · 已获 ${this.workshop.medals} 星</div>
      <h2>${courses[t.course].name}</h2>
      <b>${this.workshop.done ? '★ 今日已完成' : t.title}</b>
      <p>${courses[t.course].detail}。当天首次完成目标可得一颗星。</p>
      <button data-do="today" class="rr-button primary">挑战今日赛道</button>
      <div class="rr-row">${courses.map((c, i) => `<button data-do="map" data-value="${i}">${c.name}</button>`).join('')}</div>
      <button data-do="home" class="rr-link">返回首页</button>
    </section></div>`;
  }
  private openCareer(course = this.tab) {
    this.state = 'book';
    this.resetInput();
    this.tab = course;
    this.view.innerHTML = careerPanel(this.career, this.trials[course], course);
  }
  private start() {
    this.resetInput();
    this.state = 'race';
    this.scene.reset();
    this.workshop.refresh();
    this.run = new RallyRun(this.onEvent, this.auto, this.build);
    const trial = this.trial;
    trial?.begin();
    this.raceGhost = this.duel
      ? this.duel.replay
      : this.career.ghost && trial?.fastest
        ? (time) => trial.ghostAt(time)
        : null;
    this.records.start(!!this.challenge);
    this.lastTick = performance.now();
    this.view.innerHTML = `
      <div class="rr-race">
        <header class="rr-top">
          <div class="rr-panel rr-tally"><span>${icon('brick')}<b data-stat="bricks">0</b></span><span class="rr-hearts" data-stat="hp">${icon('heart').repeat(3)}</span></div>
          <div class="rr-velocity">${icon('drive')}<strong data-stat="velocity">0</strong><small>km/h</small></div>
          <div class="rr-tools"><b class="rr-panel rr-time" data-stat="time">0.0 s</b><button class="rr-circle" data-do="pause" aria-label="暂停">${icon('pause')}</button></div>
        </header>
        <div class="rr-progress"><div><i data-stat="progress"></i>${GATES.map((g) => `<em style="left:${(g / LENGTH) * 100}%"></em>`).join('')}<span data-stat="rival" hidden></span></div>${icon('flag')}</div>
        <div class="rr-gap" data-stat="gap" hidden></div>
        <div class="rr-notice" data-stat="notice" aria-live="polite"></div>
        <div class="rr-reward" data-stat="reward" aria-live="polite"></div>
        <div class="rr-combo" data-stat="combo"></div>
        <div class="rr-controls" data-stat="controls"></div>
      </div>`;
    this.hud = {};
    this.view.querySelectorAll<HTMLElement>('[data-stat]').forEach((el) => (this.hud[el.dataset.stat!] = el));
    this.controlsKey = '';
    this.laneButtons = [];
    this.marker = this.timing = undefined;
    this.promptUntil = 0;
    this.renderHud();
    bridge.notifyGameplayStart();
    sound.playBgm('battle');
    sound.playGarageSnap();
  }

  private say(text: string, duration = 1.1) {
    const el = this.hud.notice;
    el.textContent = text;
    this.promptUntil = this.run.time + duration;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  private reward(text: string, kind: 'boost' | 'hit' | 'perfect') {
    const el = this.hud.reward;
    el.textContent = text;
    el.className = 'rr-reward ' + kind;
    void el.offsetWidth;
    el.classList.add('show');
  }

  private onEvent = (event: RunEvent) => {
    const r = this.run;
    this.scene.effect(event, r);
    switch (event) {
      case 'spring':
      case 'wide':
        this.records.choose(event, r.route.length - 1);
        sound.playGarageSnap();
        bridge.vibrate('light');
        if (r.lastPerfect) {
          this.reward('完美拼装', 'perfect');
          sound.playRallyImpact('boost');
        }
        if (r.build && r.route.length > 1)
          this.say(moduleAt(r.route.length - 1, r.route.slice(-1)).name + '就位！', 1.35);
        else this.say(event === 'spring' ? '弹簧就位 · 准备起跳' : '宽胎就位 · 沙地寻宝', 1.4);
        break;
      case 'jump':
        sound.playSpringBoing();
        this.say(
          !r.build || !r.currentTerrain
            ? '飞越断桥！'
            : r.currentTerrain === 1
              ? '滑翔翼展开！'
              : '涡轮起飞！',
        );
        break;
      case 'land':
        sound.playRallyImpact('land');
        break;
      case 'trick':
        sound.playGarageSnap();
        bridge.vibrate('light');
        break;
      case 'trickLand':
        this.reward('特技 +' + TRICK.points + ' · 加速！', 'perfect');
        sound.playRallyImpact('trick');
        break;
      case 'sand':
        this.say(
          r.magnet
            ? '磁铁启动 · 自动吸附'
            : r.float && r.currentTerrain === 1
              ? '浮筒入水 · 乘浪寻宝'
              : '沿金砖路线开，连续收集加分',
          1.6,
        );
        break;
      case 'brick':
      case 'bank':
        sound.playBrickPickup(event === 'bank');
        if (event === 'bank') {
          const el = this.hud.bricks;
          el.classList.remove('bank');
          void el.offsetWidth;
          el.classList.add('bank');
        }
        break;
      case 'boost':
        sound.playRallyImpact('boost');
        this.reward('加速 +80', 'boost');
        break;
      case 'smash':
        this.say('城堡击破 +' + r.smashed * 150, 2);
        sound.playRallyImpact('smash');
        bridge.vibrate('medium');
        break;
      case 'hit':
        sound.playRallyImpact('hit');
        bridge.vibrate('medium');
        this.reward(
          r.build
            ? r.crashed
              ? '车身散架了'
              : r.hits === 2
                ? '只剩一个轮子！'
                : '掉了一个轮子！'
            : '撞上路障！',
          'hit',
        );
        this.hud.hp.children[3 - r.hits].classList.add('lost');
        break;
    }
  };

  private renderHud() {
    const r = this.run,
      h = this.hud;
    const set = (el: HTMLElement, s: string) => {
      if (el.textContent !== s) el.textContent = s;
    };
    set(h.bricks, String(r.bricks));
    set(h.time, r.time.toFixed(1) + ' s');
    set(h.velocity, String(Math.round(r.speed * 3.6)));
    h.velocity.parentElement!.classList.toggle('boost', !!r.boost);
    h.progress.style.transform = 'scaleX(' + r.d / LENGTH + ')';
    if (this.raceGhost) {
      const ghost = this.raceGhost(r.time);
      this.scene.setGhost(ghost);
      h.rival.hidden = h.gap.hidden = false;
      h.rival.style.left = (ghost ? (ghost.d / LENGTH) * 100 : 100) + '%';
      const delta = ghost ? Math.round(r.d - ghost.d) : 0;
      const rival = this.challenge ? '好友' : '幽灵车';
      set(
        h.gap,
        !ghost
          ? rival + '已冲线'
          : delta === 0
            ? '与' + rival + '并肩'
            : (delta > 0 ? '领先' : '落后') + rival + ' ' + Math.abs(delta) + ' m',
      );
    }
    const index = r.waitingGate;
    const held = this.touch.held(r);
    const queued = r.queuedLane;
    if (r.targetLane !== null) {
      set(h.notice, (r.hits === 2 ? '独轮 · ' : '') + r.guidance);
      h.notice.classList.add('safe');
      this.promptUntil = 0;
    } else h.notice.classList.remove('safe');
    if (r.targetLane === null && r.time >= this.promptUntil) {
      const warn = (r.offset > 44 && r.offset < 58) || (r.offset > 70 && r.offset < 80);
      set(
        h.notice,
        r.innerLine
          ? '已靠内 · 出岔路后可换道'
          : r.build
            ? r.guidance
            : warn
              ? '躲开红白路障'
              : r.d > LENGTH - 25
                ? '冲向终点！'
                : '',
      );
    }
    set(h.combo, r.streak >= 3 ? (r.streak % 5 === 0 ? '连收 +50' : '连收 ×' + r.streak) : '');
    const key = [index, r.route, r.boosts, !r.build && !!r.lane, this.trickLabel].join('|');
    if (this.controlsKey !== key) this.updateControls(key, index);
    if (r.canTrick)
      h.controls.style.setProperty(
        '--window',
        (100 * (TRICK.close - r.offset)) / (TRICK.close - TRICK.open) + '%',
      );
    if (this.timing && this.marker) {
      const active = r.inWindow && !r.pending;
      const label = r.pending
        ? r.perfectPending
          ? '完美拼装 · 加速就绪'
          : '已选 ' + moduleAt(index, lanePart(index, r.pending) === 'spring' ? 'S' : 'W').name
        : active
          ? '现在选，完美加速！'
          : r.fitDistance < FIT.end
            ? '选一件装上车'
            : '指针进金区时选件加速';
      set(this.timing, label);
      this.timing.parentElement!.classList.toggle('lit', active || r.perfectPending);
      const bar = this.marker.parentElement!;
      const hidden = !!r.pending || r.fitDistance < FIT.end;
      if (bar.hidden !== hidden) bar.hidden = hidden;
      if (!hidden) this.marker.style.left = fitFraction(r.fitDistance) * 100 + '%';
    }
    const target = r.targetLane;
    const selected = queued ?? (r.innerLine ? null : Math.round(clamp(r.target / 4, -1, 1)));
    for (const button of this.laneButtons) {
      if (button.dataset.side !== undefined) {
        const state = String(Number(button.dataset.side) === r.pending);
        if (button.getAttribute('aria-pressed') !== state) button.setAttribute('aria-pressed', state);
      } else {
        const side = Number(button.dataset.steer);
        button.classList.toggle('suggest', target !== null && side * 4 === target);
        button.classList.toggle('chosen', side === selected);
        button.classList.toggle('held', side === held);
        const state = String(side === selected);
        if (button.getAttribute('aria-pressed') !== state) button.setAttribute('aria-pressed', state);
        const caption = button.querySelector('span');
        if (caption) set(caption, side === queued ? '已预选' : button.getAttribute('aria-label')!);
      }
    }
  }

  private get trickLabel() {
    const r = this.run;
    if (!r.trickName || (!r.trickArmed && r.offset > TRICK.close)) return '';
    return (r.trickArmed ? '✓ ' : r.canTrick ? '点按' : '准备') + r.trickName;
  }
  private updateControls(key: string, index: number) {
    const r = this.run,
      h = this.hud;
    this.controlsKey = key;
    this.timing = this.marker = undefined;
    h.progress.parentElement!.querySelectorAll('em').forEach((el, i) => {
      el.className = r.route[i] || (index === i ? 'next' : '');
    });
    if (index >= 0 && !this.auto) {
      const opt = (side: Side) => {
        const p = lanePart(index, side);
        const mod = moduleAt(index, p === 'spring' ? 'S' : 'W', !!r.build);
        return `<button class="rr-part ${p}" data-do="pick" data-side="${side}" aria-pressed="${side === r.pending}">
          ${icon(mod.icon)}<span>${mod.name}<small>${mod.hint}</small></span></button>`;
      };
      const prompt = r.build
        ? `<b class="rr-fit"><span>${index + 1}/3</span><strong></strong>
          <i style="--from:${fitFraction(FIT.begin) * 100}%;--to:${fitFraction(FIT.end) * 100}%"><em></em></i></b>`
        : `<b>${nameOf(index)} · 选一件装上车　${index + 1}/3</b>`;
      h.controls.innerHTML = `<div class="rr-choice">${prompt}<div>${opt(-1)}${opt(1)}</div></div>`;
      if (r.build) {
        this.timing = h.controls.querySelector('strong')!;
        this.marker = h.controls.querySelector('em')!;
      }
    } else if (r.build) {
      const title = this.auto ? '自动装配' : !r.part ? '点按或滑过方向键换道' : equipment(r.route);
      const button = (side: Side | 0, label: string, arrow: keyof typeof paths) =>
        `<button data-steer="${side}" aria-label="${label}">${icon(arrow)}<span>${label}</span></button>`;
      const middle = this.trickLabel
        ? `<button class="rr-trick ${r.trickArmed ? 'done' : ''}" data-do="trick" ${r.canTrick ? '' : 'disabled'}>${this.trickLabel}</button>`
        : button(0, '中路', 'center');
      h.controls.innerHTML = `<div class="rr-steering">
        <div class="rr-kit"><span>${this.trickLabel ? (r.trickArmed ? '特技已启动' : '点金色键或按空格 · 特技 +100') : title}</span><b>绿门 ${r.boosts}/6</b></div>
        <div class="rr-drive lanes">${button(-1, '左转', 'back')}${middle}${button(1, '右转', 'arrow')}</div>
      </div>`;
    } else {
      h.controls.innerHTML = `<div class="rr-drive">
        <button data-steer="-1" aria-label="左转">${icon('back')}</button>
        <div><b>${r.part ? icon(r.part) + partName(r.part) + ' · ' + nameOf(r.route.length - 1) : '向左右拖动'}</b>
          <small>${!r.part ? '也可用 ← → 操控' : r.lane ? '沿路线收集金砖' : '避路障 · 过绿带加速'}</small></div>
        <button data-steer="1" aria-label="右转">${icon('arrow')}</button>
      </div>`;
    }
    this.laneButtons = Array.from(h.controls.querySelectorAll('button[data-side],button[data-steer]'));
  }

  private pause = () => {
    if (this.state !== 'race') return;
    this.state = 'paused';
    sound.stopDrive();
    this.resetInput();
    bridge.notifyGameplayStop();
    this.view.insertAdjacentHTML(
      'beforeend',
      `<div class="rr-overlay">
      <section class="rr-sheet"><i class="rr-check"></i><h2>休息一下</h2>
      <p>${this.run.build ? '点左、中、右或按 ← ↓ → 变道，撞三次会散架。' + (this.auto ? '' : '指针进金区时选零件。岔路上点金色键或按空格完成特技，得 100 分并加速。') + '集齐 36 块金砖、通过 4 道绿门，各多得 150 分城堡奖励。' : '左右拖动或按方向键转向，撞上三次路障就会散架。连续收集 5 块金砖加 50 分。'}</p>
      <button class="rr-button primary" data-do="resume">继续比赛 ${icon('arrow')}</button>
      <button class="rr-button dark" data-do="retry">${icon('retry')} 重新出发</button>
      <button class="rr-link" data-do="home">返回首页</button></section></div>`,
    );
  };
  private resume() {
    this.view.querySelector('.rr-overlay')?.remove();
    this.lastTick = performance.now();
    this.state = 'race';
    bridge.notifyGameplayStart();
  }
  private settle() {
    this.state = 'result';
    this.resetInput();
    bridge.notifyGameplayStop();
    const r = this.run,
      result = r.result;
    const win = r.finished;
    const prev = this.records.last;
    const discovered = !!r.build && win && !this.records.playedRoutes.includes(r.route);
    const changed = win && this.records.finish(result);
    const rivalTime = this.duel?.replay ? this.challenge!.seconds : this.trial?.fastest?.seconds;
    const fastest = win && this.trial?.finish(r);
    const level = this.career.level;
    const earned = this.career.finish(r);
    if (earned) this.scene.setBadge(this.career.badge);
    const unlock =
      this.career.level > level
        ? '解锁' + badges[this.career.level] + '套件'
        : earned
          ? '勋章 +' + earned
          : '';
    const delta = rivalTime ? Math.round((rivalTime - result.seconds) * 100) : 0;
    const split = this.duel?.replay
      ? delta === 0
        ? '与好友同时冲线'
        : '比好友' + (delta > 0 ? '快 ' : '慢 ') + timeText(Math.abs(delta) / 100)
      : fastest
        ? delta > 0
          ? '纪录快了 ' + timeText(delta / 100)
          : '赛道最快纪录'
        : delta < 0
          ? '距最快 ' + timeText(-delta / 100)
          : '';
    const progress = [unlock, split].filter(Boolean).join(' · ');
    if (!win) this.records.crash(r.d, r.time);
    const daily =
      win && r.build && !this.auto && this.workshop.complete(r.build.course, r.bricks, r.boosts, r.hits);
    const best = changed && changed.newBest;
    if (win) {
      this.scene.effect('finish', r);
      sound.playFanfare('victory');
      bridge.notifyHappytime();
    }
    const caption =
      this.challenge && win
        ? result.score > this.challenge.score
          ? '得分超越好友！'
          : '好友目标 ' + this.challenge.score + ' 分'
        : best
          ? '刷新个人最高分！'
          : win
            ? '顺利冲线！'
            : '车身散架了';
    const diff = prev ? result.score - prev.score : 0;
    const compare = prev && win ? '比上局 ' + (diff >= 0 ? '+' : '') + diff + ' 分' : '';
    const next = nextRoute(this.records.playedRoutes, result.route);
    const tip = r.build
      ? !win
        ? '点赛道左、中、右切换车道，跟着绿色箭头走。'
        : (daily ? '<span>★ 每日挑战完成！</span>' : r.wheels === 1 ? '独轮冲线！ ' : '') +
          '城堡 +' +
          r.smashed * 150 +
          ' · 绿门 ' +
          r.boosts +
          '/6' +
          (this.auto ? '' : ' · 特技 ' + r.tricks + '/3') +
          (progress
            ? '<span class="rr-earned">' + progress + '</span>'
            : next
              ? '<span>再试 ' + equipment(next) + '</span>'
              : ' · 图鉴集齐！')
      : win
        ? next
          ? '下一条试试 ' + routeText(next)
          : '八条路线全部跑通！挑战自己的最高分。'
        : '从红白路障旁绕过，绿色箭头可以加速。';
    this.view.innerHTML = `<div class="rr-overlay${this.podium ? ' rr-podium' : ''}"><section class="rr-sheet result">
      <div class="rr-ribbon">${icon(win ? 'trophy' : 'flag')} ${caption}</div>
      <h2>${result.score}<small> 分</small></h2>
      <div class="rr-summary">
        <div><b>${win ? timeText(result.seconds) : Math.floor(r.d) + ' m'}</b>${win ? '用时' : '距离'}</div>
        <div><b>${r.bricks}</b>金砖</div><div><b>×${r.maxStreak}</b>最高连收</div>
      </div>
      <div class="rr-path">${r.build ? (win ? '<b>' + (discovered ? '新车入册 · ' : '') + carName(r.route) + '</b>' : '') + equipment(r.route) : routeText(result.route) || '尚未装配'}</div>
      <small>${r.perfectCount ? '<span class="rr-stars">完美拼装 ' + '★'.repeat(r.perfectCount) + '☆'.repeat(3 - r.perfectCount) + '</span>　' : ''}${r.build ? '收藏' : '探索路线'} ${this.records.playedRoutes.length}/8${compare ? '　' + compare : ''}</small>
      <p>${tip}</p>
      <button class="rr-button primary" data-do="retry">${icon('retry')} 同图再来</button>
      <div class="rr-row"><button class="rr-link" data-do="home">回首页</button>
      ${win && r.build && !this.challenge ? '<button class="rr-link" data-do="next">下一赛道</button>' : ''}
      ${win && challengeHash(result) ? `<button class="rr-link" data-do="share">${icon('share')} 挑战好友</button>` : ''}</div>
      <div class="rr-share" aria-live="polite"></div>
    </section></div>`;
  }
  private get podium() {
    return (
      this.state === 'result' && this.run.finished && !!this.run.build && this.scene instanceof RallyScene
    );
  }
  private loadGoal(clear = false) {
    const input = this.view.querySelector<HTMLInputElement>('#rr-code')!;
    const duel = clear ? null : readDuel(input.value);
    if (!clear && !duel) {
      this.view.querySelector<HTMLElement>('.rr-share')!.textContent = '没有识别出挑战码，请检查是否完整。';
      return;
    }
    this.duel = duel;

    this.auto = false;
    this.records = this.readRecords();
    try {
      const url = new URL(location.href);
      url.searchParams.delete('rally');
      url.hash = duel?.hash ?? '';
      history.replaceState(null, '', url);
    } catch {
      /* Sandboxed preview frames may not permit URL changes. */
    }
    this.home();
  }
  private async share(result: RallyResult, replay = this.trial?.exportReplay()) {
    const label = this.view.querySelector<HTMLElement>('.rr-share')!;
    const url = new URL(location.href);
    url.search = '';
    url.hash = challengeHash(result) + (replay ? '~' + replay : '');
    const local = url.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const value = local ? url.hash : url.href;
    if (!local && navigator.share) {
      try {
        await navigator.share({
          title: '积木小队',
          text:
            '我用' + equipment(result.route, !!result.build) + '跑出' + result.score + '分，来挑战我的纪录！',
          url: value,
        });
        label.textContent = '已打开分享';
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    const reveal = (copied: boolean) => {
      const input = document.createElement('input');
      input.value = value;
      input.readOnly = true;
      input.setAttribute('aria-label', '复制同图挑战链接');
      input.addEventListener('click', () => input.select());
      label.replaceChildren((copied ? '已复制' : '点选复制') + ' · 在生涯 → 好友挑战中粘贴', input);
      if (!copied) input.select();
      label.scrollIntoView({ block: 'nearest' });
    };
    try {
      await navigator.clipboard.writeText(value);
      reveal(true);
    } catch {
      reveal(false);
    }
  }

  private click = (e: MouseEvent) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!btn) return;
    if (this.state === 'race' && this.raceButton(btn)) {
      // Pointer actions are handled on contact. Keep keyboard/assistive activation.
      if (e.detail === 0 && !btn.disabled) this.driveButton(btn);
      return;
    }
    if (!btn.dataset.do) return;
    sound.unlock();
    sound.playUiClick();
    const value = btn.dataset.value || '';
    switch (btn.dataset.do) {
      case 'career':
        this.openCareer(this.workshop.build.course);
        break;
      case 'tab':
        this.openCareer(+value);
        break;
      case 'shareBest': {
        const trial = this.trials[this.tab];
        if (trial.fastest) void this.share(trial.fastest, trial.exportFastest());
        break;
      }
      case 'collection':
        this.view.innerHTML = routeBook(
          this.tab === this.records.course ? this.records : new RallyRecords('manual', undefined, this.tab),
          null,
        );
        break;
      case 'badge':
      case 'ghost':
        this.career.toggle(btn.dataset.do === 'ghost' ? 'ghost' : 'equipped');
        this.openCareer();
        break;
      case 'daily':
        this.daily();
        break;
      case 'garage':
        this.draft = this.workshop.build.design;
        this.garage();
        break;
      case 'stack':
        this.draft = stack(this.draft, +value);
        this.garage();
        break;
      case 'paint':
        this.draft = value + this.draft.slice(1);
        this.garage();
        break;
      case 'pattern':
        this.draft = this.draft[0] + value.slice(1);
        this.garage();
        break;
      case 'restore':
        this.draft = value;
        this.garage();
        break;
      case 'save':
        this.workshop.save({ ...this.workshop.build, design: this.draft }, true);
        this.home();
        break;
      case 'raceCourse':
      case 'map':
      case 'previous':
      case 'course':
      case 'today':
      case 'next': {
        const op = btn.dataset.do;
        const course =
          op === 'today'
            ? this.workshop.daily.course
            : op === 'map' || op === 'raceCourse'
              ? +value
              : (this.workshop.build.course + (op === 'previous' ? courses.length - 1 : 1)) % courses.length;
        this.workshop.save({ ...this.workshop.build, course });
        this.home();
        if (op === 'today' || op === 'next' || op === 'raceCourse') this.start();
        break;
      }
      case 'start':
      case 'retry':
        this.start();
        break;
      case 'campaign':
        this.options.campaign();
        break;
      case 'settings':
        this.options.settings();
        break;
      case 'stats':
        this.view.innerHTML = `<div class="rr-overlay"><section class="rr-sheet">
          <h2>本机试玩记录</h2><p>疯狂造车 · 三张赛道合计 · 仅本机手动模式</p>
          ${this.records.playtest?.lines.map((line) => '<b>' + line + '</b>').join('') ?? ''}
          <p>再开从首次出发计时，包含中途重开。<br>结算时间不含暂停和中途退出。</p>
          <button class="rr-button primary" data-do="${this.challenge || this.auto ? 'book' : 'collection'}">返回图鉴</button>
        </section></div>`;
        break;
      case 'book':
        this.state = 'book';
        this.resetInput();
        this.view.innerHTML = routeBook(this.records, this.challenge);
        break;
      case 'clear':
        this.loadGoal(true);
        break;
      case 'accept':
        this.loadGoal();
        break;
      case 'home':
        this.home();
        break;
      case 'pause':
        this.pause();
        break;
      case 'resume':
        this.resume();
        break;
      case 'share':
        void this.share(this.run.result);
        break;
      case 'wide':
      case 'spring':
        this.preview = btn.dataset.do;
        this.scene.preview(this.preview);
        sound.playGarageSnap();
        this.view
          .querySelectorAll('.rr-preview button')
          .forEach((el) => el.setAttribute('aria-pressed', String(el === btn)));
        break;
    }
  };
  private keyDown = (e: KeyboardEvent) => {
    if (this.state === 'garage' || this.state === 'daily') {
      if (e.code === 'Escape') this.home();
      return;
    }
    if (this.state === 'book') {
      if (e.code === 'Escape') this.home();
      if (e.code === 'Enter' && e.target instanceof HTMLInputElement && e.target.id === 'rr-code')
        this.loadGoal();
      return;
    }
    if (
      document.querySelector('.modal-backdrop') ||
      e.metaKey ||
      e.altKey ||
      e.ctrlKey ||
      e.target instanceof HTMLInputElement
    )
      return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!e.repeat) {
        if (this.state === 'paused') this.resume();
        else this.pause();
      }
      return;
    }
    if (e.code === 'Space' && this.state === 'race' && this.run.trickName) {
      e.preventDefault();
      if (!e.repeat) this.run.trick();
      return;
    }
    if (e.code === 'Space' || e.code === 'Enter') {
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (e.repeat) return;
      if (this.state === 'paused') this.resume();
      else if (this.state === 'lobby' || this.state === 'result') this.start();
      return;
    }
    if (this.state !== 'race') return;
    if ((e.code === 'ArrowDown' || e.code === 'KeyS') && this.run.build) {
      e.preventDefault();
      this.run.tapLane(0);
      return;
    }
    const left = e.code === 'ArrowLeft' || e.code === 'KeyA';
    if (!left && e.code !== 'ArrowRight' && e.code !== 'KeyD') return;
    e.preventDefault();
    this.pressed.add(e.code);
    if (!e.repeat) this.nudge(left ? -1 : 1);
  };
  private keyUp = (e: KeyboardEvent) => {
    this.pressed.delete(e.code);
  };
  private nudge(side: Side) {
    if (this.run.waitingGate >= 0) this.run.choose(side);
    else if (this.run.build) this.run.tapLane(side);
    else this.run.steer(this.run.x + side * 2.2);
  }
  private raceButton(b: HTMLButtonElement) {
    return b.dataset.steer !== undefined || b.dataset.do === 'pick' || b.dataset.do === 'trick';
  }
  private driveButton(b: HTMLButtonElement) {
    if (b.dataset.do === 'trick') this.run.trick();
    else if (b.dataset.do === 'pick') {
      this.touch.cancel();
      this.run.choose(Number(b.dataset.side) as Side);
      sound.playUiClick();
    } else this.run.tapLane(Number(b.dataset.steer) as Lane);
  }
  private down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const b = (e.target as Element).closest('button');
    if (this.state === 'race') {
      if (b && (!this.raceButton(b) || b.disabled)) return;
      if (b && b.dataset.steer === undefined) {
        e.preventDefault();
        this.driveButton(b);
        return;
      }
      // Capture on the persistent layer: the HUD swaps its controls during
      // tricks, boosts and at gates. The finger can slide across all three keys.
      const row = b?.closest('.lanes');
      let pad;
      if (row) {
        const [left, middle, right] = Array.from(row.children, (el) => el.getBoundingClientRect());
        pad = { leftEnd: (left.right + middle.left) / 2, rightStart: (middle.right + right.left) / 2 };
      }
      e.preventDefault();
      this.view.setPointerCapture(e.pointerId);
      this.touch.begin(this.run, e.pointerId, e.clientX, b ? (Number(b.dataset.steer) as Lane) : null, pad);
      return;
    }
    if (!e.isPrimary || b || (this.state !== 'lobby' && this.state !== 'garage')) return;
    if (this.state === 'garage' && (e.target as Element).closest('.rr-studio')) return;
    this.view.setPointerCapture(e.pointerId);
    this.rotation = { id: e.pointerId, start: e.clientX, last: e.clientX };
  };
  private move = (e: PointerEvent) => {
    if (this.state === 'race') {
      this.touch.move(this.run, e.pointerId, e.clientX, innerWidth, e.pointerType === 'touch');
      return;
    }
    const p = this.rotation;
    if (!p || p.id !== e.pointerId || (p.last === p.start && Math.abs(e.clientX - p.start) <= 5)) return;
    this.scene.turn((p.last - e.clientX) * 0.014);
    p.last = e.clientX;
  };
  private up = (e: PointerEvent) => {
    if (this.state === 'race') this.touch.end(this.run, e.pointerId, innerWidth);
    this.cancel(e);
  };
  private cancel = (e: PointerEvent) => {
    this.touch.cancel(e.pointerId);
    if (this.rotation?.id === e.pointerId) this.rotation = undefined;
  };
  private resetInput() {
    this.pressed.clear();
    this.touch.cancel();
    this.rotation = undefined;
  }
  private resize = () => {
    this.touch.cancel();
    this.scene.resize();
    if (this.state === 'paused' || this.state === 'book' || this.state === 'result') {
      this.scene.render(this.run, 0, this.state === 'book', false, this.podium);
    }
  };
  private hidden = () => {
    if (document.hidden) this.pause();
  };
  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    if (this.state === 'paused' || this.state === 'book' || document.hidden) return;
    let dt = clamp((now - this.lastTick) / 1000, 0, 0.15);
    if (this.run.smashed && this.run.smashAge < 0.2 && !this.reduced?.matches) dt *= 0.38;
    this.lastTick = now;
    if (this.state === 'race') {
      const dir =
        this.touch.held(this.run) ||
        Number(this.pressed.has('ArrowRight') || this.pressed.has('KeyD')) -
          Number(this.pressed.has('ArrowLeft') || this.pressed.has('KeyA'));
      if (dir && !this.run.build) this.nudge(dir < 0 ? -1 : 1);
      this.run.advance(dt);
      this.trial?.record(this.run);
      this.renderHud();
      if (this.run.over) {
        sound.stopDrive();
        this.ending = this.run.build ? (this.run.finished ? 0.62 : 1) : 0;
        this.state = 'ending';
        this.resetInput();
      } else sound.updateDrive(this.run.speed, !!this.run.boost, this.run.air, this.run.yaw);
    } else if (this.state === 'ending') {
      if (this.run.smashed) this.run.smashAge += dt;
      this.ending -= dt;
      if (this.ending <= 0) {
        this.transient = now;
        this.settle();
      }
    }
    if (this.state === 'result' && now - this.transient > 1800) return;
    if (this.state === 'result' && now !== this.transient && this.run.smashed) this.run.smashAge += dt;
    this.scene.render(
      this.run,
      dt,
      this.state === 'lobby' || this.state === 'garage' || this.state === 'daily',
      this.state === 'garage',
      this.podium,
    );
  };
  dispose() {
    sound.stopDrive();
    this.abort.abort();
    cancelAnimationFrame(this.frame);
    bridge.notifyGameplayStop();
    this.scene.dispose();
    this.view.remove();
  }
}
