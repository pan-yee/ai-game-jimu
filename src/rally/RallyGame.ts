import {
  Workshop,
  courses,
  paints,
  paintNames,
  moduleAt,
  equipment,
  carName,
  combinations,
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
  FENCES,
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
import {
  TourSeason,
  cupStage,
  legStage,
  chapter,
  readCup,
  skins,
  type TourMode,
  type Payout,
} from './TourSeason';
import {
  freeRide,
  stages,
  goalMet,
  goalProgress,
  moduleNames,
  moduleHints,
  type TourStage,
} from './TourStages';
import { tourPanel, tourResults, type Tab } from './TourPanel';
import { RallyMetrics } from './RallyMetrics';
import { FinishReplay } from './FinishReplay';
import './tour.css';
import { DriverCoach } from './DriverCoach';
import { rallyPoster } from './RallyPoster';
import { showroomPanel, debrief, practiceReport } from './Showroom';
import './showroom.css';
import {
  attachBoosterToDesign,
  BLUEPRINT_MILESTONES,
  BlueprintTracker,
  BOOSTER_SLOT_INDEX,
  getBlueprintProgress,
  getDailySeedChallenge,
  hasBoosterMounted,
  STARTER_TRUCK_DESIGN,
  type DailySeedChallenge,
} from './Blueprints';
import { CASTLE_ENDING_DURATION, computeDemolishedBricks, evaluateSmashFinale } from './SmashFinale';
import {
  BADGES_EN,
  CAR_NAMES_EN,
  COURSE_EN,
  DAILY_TASK_EN,
  goalLabelEn,
  isEn,
  MODULE_HINTS_EN,
  MODULE_NAMES_EN,
  PAINT_NAMES_EN,
  PART_EN,
  stageTitleEn,
  t,
  toggleLang,
  TRICK_NAMES_EN,
} from './i18n';
import { equipmentLocalized } from './RallyBook';

const practiceLength = GATES[0] + FENCES[1];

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
  rocket: 'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09zM12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2zM9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
  burst: 'M12 2l2.4 6.2L21 6l-3.8 5.4L22 16l-6.6-.4L14 22l-3.4-5.6L4 19l3.2-5.8L2 8.5l6.5.2z',
  nitro: 'M13 2L4 14h6l-1 8 9-12h-6l1-8z',
  missile: 'M14 4l6 6-9 9H5v-6l9-9zm-7 13l-3 3m11-11l-4-4',
  jump: 'M12 18V5m-6 6 6-6 6 6M5 21h14',
  brake: 'M7 6l5 5 5-5M7 13l5 5 5-5',
  crown: 'M3 18h18l-2-10-4.5 4L12 6l-2.5 6L5 8l-2 10z',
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
const partName = (p: Part) => (isEn() ? (p === 'spring' ? 'Spring' : 'Wide Tires') : p === 'spring' ? '弹簧' : '宽胎');
const timeText = (seconds: number) => seconds.toFixed(2) + ' s';
const nameOf = (i: number) =>
  isEn() ? ['Coral Shallows', 'Lighthouse Cape', 'Sunlit Pier'][i] : ['珊瑚浅湾', '灯塔岬角', '日光码头'][i];
const courseName = (i?: number) =>
  i === undefined ? t('经典海岛', 'Classic Island') : isEn() ? COURSE_EN[i].name : courses[i].name;
const courseDetail = (i: number) => (isEn() ? COURSE_EN[i].detail : courses[i].detail);
const carTitle = (route: string) =>
  isEn() ? CAR_NAMES_EN[combinations.indexOf(route)] || 'Building' : carName(route);
const modInfo = (i: number, letter: string, modern = true) =>
  isEn()
    ? { ...PART_EN[modern ? i : 0][letter === 'S' ? 0 : 1], icon: moduleAt(i, letter, modern).icon }
    : moduleAt(i, letter, modern);
type State =
  | 'poster'
  | 'showroom'
  | 'garage'
  | 'daily'
  | 'ending'
  | 'lobby'
  | 'book'
  | 'race'
  | 'paused'
  | 'result'
  | 'replay'
  | 'repair';
interface Options {
  campaign: () => void;
  settings: () => void;
}
export class RallyGame {
  private run = new RallyRun();
  private practice = false;
  private coach = new DriverCoach(this.run, false);
  private coachActive = false;
  private goldCueGate = -1;
  private achievedGoals = [false, false, false];
  private draggedHome = false;
  private countRaf = 0;
  private smashCountRaf = 0;
  private blueprints = new BlueprintTracker();
  private dailySeedActive: DailySeedChallenge | null = null;
  private sampleRoute = stages[0].route;
  private sampleChassis = 0;
  private scene: RallyScene | CanvasScene;
  private view = document.createElement('div');
  private state: State = 'lobby';
  private frame = 0;
  private lastTick = 0;
  private preview: Part = 'wide';
  private abort = new AbortController();
  private pressed = new Set<string>();
  private keySteerSince = 0;
  private keySteerDir: -1 | 0 | 1 = 0;
  private touch = new RaceTouch();
  private nitroPointers = new Set<number>();
  private brakePointers = new Set<number>();
  private steerPointers = new Map<number, { side: Side; startMs: number; startX: number }>();
  private rotation?: { id: number; start: number; last: number };
  private duel = readDuel(location.hash);
  private pendingDuel?: ReturnType<typeof readDuel>;
  private get challenge() {
    return this.duel?.goal ?? null;
  }
  private career = new Career();
  private season = new TourSeason();
  private metrics = new RallyMetrics();
  private level = this.season.next;
  private tourTab: Tab = 'tour';
  private skin = 0;
  private mode?: TourMode;
  private stage?: TourStage;
  private week = this.season.week;
  private opponent = '';
  private weeklyTrial?: TimeTrial;
  private leg = 0;
  private damage = 0;
  private payout?: Payout;
  private reel = new FinishReplay();
  private resultUI?: Element;
  private watching = false;
  private tab = 0;
  private trials = courses.map((_, i) => new TimeTrial(i));
  private raceGhost: ((time: number) => GhostFrame | null) | null = null;
  private reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  private get trial() {
    if (this.stage) return this.weeklyTrial;
    const course = this.build?.course;
    return this.auto || course === undefined ? undefined : this.trials[course];
  }
  private auto = !this.challenge && new URLSearchParams(location.search).get('rally') === 'auto';
  private workshop = new Workshop();
  private draft = STOCK;
  private records = this.readRecords();
  private get build() {
    if (this.stage) return { ...this.workshop.build, course: this.stage.course };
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
    const name = courseName(course);
    const arrows = !this.challenge;
    return `<div class="rr-route">
      ${arrows ? '<button data-do="previous" aria-label="' + t('上一赛道', 'Previous Track') + '">' + icon('left') + '</button>' : ''}
      <button class="rr-map" data-do="course" ${arrows ? '' : 'disabled'}>${icon('flag')} ${name} <b>/</b> ${LENGTH} m</button>
      ${arrows ? '<button data-do="course" aria-label="' + t('下一赛道', 'Next Track') + '">' + icon('right') + '</button>' : ''}
    </div>`;
  }
  private get totalStars(): number {
    return this.season.total + this.workshop.medals + this.career.count;
  }
  private get activeHomeDesign(): string {
    return this.workshop.build.design === STOCK ? STARTER_TRUCK_DESIGN : this.workshop.build.design;
  }
  private get dailySeed(): DailySeedChallenge {
    return getDailySeedChallenge();
  }
  private hud!: Record<string, HTMLElement>;

  constructor(
    private mount: HTMLElement,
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
    if (location.hash.startsWith('#cup=')) this.acceptCup(location.hash);
    const opts = { signal: this.abort.signal };
    this.view.addEventListener('click', this.click, opts);
    window.addEventListener(
      'hashchange',
      () => {
        if (this.watching) return;
        if (location.hash.startsWith('#cup=')) {
          if (this.state === 'lobby' || this.state === 'book' || this.state === 'result')
            this.acceptCup(location.hash);
          return;
        }
        const duel = readDuel(location.hash);
        if (!duel && location.hash) return;
        this.pendingDuel = duel;
        // Fragment navigation does not reload the game. Never change opponents mid-race.
        if (
          this.state !== 'race' &&
          this.state !== 'paused' &&
          this.state !== 'repair' &&
          this.state !== 'ending' &&
          this.state !== 'replay'
        )
          this.home();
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
    this.practice = false;
    this.dailySeedActive = null;
    this.metrics.abandon();
    this.mode = this.stage = this.weeklyTrial = this.payout = undefined;
    this.reel = new FinishReplay();
    this.resultUI = undefined;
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
    const displayBuild = this.build ? { ...this.build, design: this.challenge ? this.build.design : this.activeHomeDesign } : null;
    this.run = new RallyRun(undefined, false, displayBuild);
    this.scene.reset();
    this.scene.preview(this.preview);
    const best = this.records.best;
    const build = displayBuild;
    this.scene.setBadge(build ? this.career.badge : 0);
    const en = isEn();
    const seed = this.dailySeed;
    const seedCleared = this.blueprints.isDailySeedCleared(seed) || this.workshop.done;
    const boosterOn = hasBoosterMounted(this.activeHomeDesign);
    const bp = getBlueprintProgress(this.blueprints.destroyedBricks, this.totalStars);
    const nextBpName = bp.next ? (en ? bp.next.enName : bp.next.zhName) : t('全部蓝图已解锁', 'All Blueprints Unlocked');
    const trophy =
      !this.challenge && !this.auto
        ? `<button class="rr-best" data-do="career" title="${t('车手生涯、图鉴与好友挑战', 'Career, Dex & Duels')}">${icon('trophy')}${t('生涯', 'Career')} ${this.career.count}/9</button>`
        : `<button class="rr-best" data-do="book" aria-label="${t('路线册与好友挑战', 'Route Book & Duels')}">${icon('trophy')} ${best ? best.score : this.records.playedRoutes.length + '/8'}</button>`;

    this.view.innerHTML = `
      <div class="rr-home course-${build?.course ?? 0}">
        <header class="rr-top">
          <span class="rr-brand"><i class="rr-check"></i>${t('积木小队', 'Block Squad')}</span>
          <div class="rr-tools">${!this.challenge ? '<button class="rr-best rr-daily" data-do="daily">' + icon('calendar') + (seedCleared ? t('种子已破', 'Seed Done') : t('每日种子', 'Daily Seed')) + '</button>' : '<button class="rr-best" data-do="clear">' + t('退出挑战', 'Exit Duel') + '</button>'}${trophy}
          <button class="rr-best rr-lang-btn" data-do="lang" aria-label="${en ? 'Switch to Chinese' : 'Switch to English'}">${icon('globe')}<span>${en ? 'ZH' : 'EN'}</span></button>
          <button class="rr-circle" data-do="settings" aria-label="${t('音画设置', 'Settings')}">${icon('settings')}</button></div>
        </header>
        <section class="rr-title">
          ${rallyLogo(!!build)}
          <p class="${this.challenge || this.auto ? 'mode' : ''}">${this.challenge ? (this.duel?.replay ? t('好友幽灵车 · ', 'Friend Ghost · ') + timeText(this.challenge.seconds) : t('好友挑战', 'Friend Duel')) + ' · ' + this.challenge.score + t(' 分', ' pts') : this.auto ? t('自动装配 · 试驾模式', 'Auto-Build · Demo') : build?.course === 0 ? t('一路拼装，撞碎终点城堡！', 'Snap parts on the fly & smash the castle!') : courseDetail(build?.course ?? 0)}</p>
          ${this.courseLabel(build?.course)}
        </section>
        <div class="rr-preview" aria-label="${t('快速装车', 'Quick Assembly')}">
          ${this.draggedHome ? '' : `<span class="rr-drag-hint" aria-hidden="true">${t('↔ 拖动旋转赏车', '↔ Drag to rotate truck')}</span>`}
          ${!this.challenge ? `<button class="rr-booster-btn${boosterOn ? ' mounted' : ' glow'}" data-do="quickBooster" aria-pressed="${boosterOn}">${icon('rocket')}<span>${boosterOn ? t('火箭已装', 'Rocket On') : t('装上火箭', 'Add Rocket')}</span></button>` : ''}
          ${(['spring', 'wide'] as Part[]).map((p) => `<button data-do="${p}" aria-pressed="${p === this.preview}">${icon(p)}${partName(p)}</button>`).join('')}
          ${!this.challenge && !this.auto ? `<button class="rt-train" data-do="practice">${icon('drive')}${t('练车', 'Practice')}</button>` : ''}
        </div>
        <div class="rr-start">
          ${!this.challenge && !this.auto ? `<div class="rt-start"><button class="rr-button rt-go" data-do="tour">${icon('flag')}${t('巡回赛', 'Tour')}</button>` : ''}
          <button class="rr-button primary rr-launch-pulse" data-do="start">${this.challenge ? t('接受挑战', 'ACCEPT DUEL') : t('立即发车!', 'LAUNCH!')}${icon('launch')}</button>
          ${!this.challenge && !this.auto ? '</div>' : ''}
          <div class="rr-secondary">
            ${this.challenge ? `<button class="rr-button dark" data-do="book">${t('挑战详情', 'Duel Info')}</button>` : `<button class="rr-button dark" data-do="garage">${icon('brick')} ${t('造车台', 'Garage')}</button>`}
            ${this.scene instanceof CanvasScene ? `<small class="rr-compat">${t('2D 模式 · 战役需 WebGL 2', '2D Mode · Campaign needs WebGL 2')}</small>` : `<button class="rr-button dark" data-do="campaign">${t('经典战役', 'Campaign')}</button>`}
          </div>
          ${
            !this.challenge && !this.auto
              ? `<button class="rr-bp-strip" data-do="garage" aria-label="${t('蓝图解锁进度', 'Blueprint Unlock Progress')}">
                  <span class="rr-bp-head"><b>${t('蓝图', 'Blueprint')} ${bp.unlocked.length}/${BLUEPRINT_MILESTONES.length}</b><em>${bp.next ? `${bp.destroyedBricks}/${bp.next.bricksRequired} ${t('积木', 'Bricks')} → ${nextBpName}` : nextBpName}</em></span>
                  <span class="rr-bp-bar"><i style="width:${bp.progressPct}%"></i></span>
                </button>`
              : ''
          }
        </div>
      </div>`;
  }

  private garage() {
    this.state = 'garage';
    const en = isEn();
    if (this.draft === STOCK) this.draft = STARTER_TRUCK_DESIGN;
    const boosterOn = hasBoosterMounted(this.draft);
    const bp = getBlueprintProgress(this.blueprints.destroyedBricks, this.totalStars);
    this.run = new RallyRun(undefined, false, { ...this.workshop.build, design: this.draft });
    const cells = [...this.draft.slice(1)]
      .map((height, i) => {
        const slotIdx = i + 1;
        const isBoosterSlot = slotIdx === BOOSTER_SLOT_INDEX;
        const slotClass = `level${height}${isBoosterSlot ? (boosterOn ? ' booster-ready' : ' booster-slot') : ''}`;
        const label = en
          ? `Slot ${slotIdx}, height ${height}${isBoosterSlot ? ' (Rocket Booster slot)' : ''}`
          : `第${slotIdx}格，${height}层${isBoosterSlot ? '（火箭推进槽）' : ''}`;
        const inner = isBoosterSlot && !boosterOn ? icon('rocket') : height === '0' ? '＋' : height;
        return `<button data-do="stack" data-value="${slotIdx}" aria-label="${label}" class="${slotClass}">${inner}</button>`;
      })
      .join('');
    const collection = this.workshop.collection;
    const paintLabel = en ? PAINT_NAMES_EN[+this.draft[0]] : paintNames[+this.draft[0]];
    const presetLabels = en ? ['Reset', 'Crown', 'Horns', 'Wing'] : ['清空', '皇冠', '双角', '飞鸟'];
    const bpCards = BLUEPRINT_MILESTONES.map((m) => {
      const unlocked = bp.unlocked.some((u) => u.id === m.id);
      const active = this.draft === m.design;
      return `<button class="rr-bp-chip${unlocked ? ' unlocked' : ' locked'}${active ? ' active' : ''}" data-do="equipBlueprint" data-value="${m.id}" ${unlocked ? '' : 'disabled'}>
        <strong>${en ? m.enName : m.zhName}</strong>
        <small>${unlocked ? (active ? t('已选用', 'Active') : t('一键套用', 'Equip')) : `${m.bricksRequired} ${t('积木', 'Bricks')} / ${m.starsRequired}★`}</small>
      </button>`;
    }).join('');
    this.view.innerHTML = `<section class="rr-studio" style="--paint:${paints[+this.draft[0]]}">
      <div class="rr-row"><h2>${t('战车装配台', 'Battle-Truck Garage')}</h2><button data-do="home">${t('返回', 'Back')}</button></div>
      <div class="rr-colors">${paints.map((p, i) => `<button aria-label="${en ? PAINT_NAMES_EN[i] : paintNames[i]}" data-do="paint" data-value="${i}" style="background:${p}" aria-pressed="${+this.draft[0] === i}"></button>`).join('')}<b>${paintLabel}</b></div>
      <div class="rr-booster-banner${boosterOn ? ' ready' : ''}">
        <span>${boosterOn ? t('火箭推进器已就位 · 随时发车！', 'Rocket Booster mounted · Ready to launch!') : t('高亮槽位：点一下装上火箭推进器！', 'Glowing slot: 1-tap to attach Rocket Booster!')}</span>
        <button data-do="attachBooster" class="${boosterOn ? '' : 'glow'}">${icon('rocket')} ${boosterOn ? t('已装好', 'Mounted') : t('装上火箭', 'Attach Rocket')}</button>
      </div>
      <div class="rr-grid">${cells}</div>
      <div class="rr-row">${patterns.map((p, i) => `<button data-do="pattern" data-value="${p}">${presetLabels[i]}</button>`).join('')}</div>
      <div class="rr-bp-drawer">
        <div class="rr-bp-head"><b>${t('车库蓝图解锁', 'Blueprint Milestones')} (${bp.unlocked.length}/${BLUEPRINT_MILESTONES.length})</b><em>${bp.next ? `${bp.destroyedBricks}/${bp.next.bricksRequired} ${t('积木', 'Bricks')} · ${bp.stars}/${bp.next.starsRequired}★` : t('全部解锁', 'Maxed')}</em></div>
        <div class="rr-bp-bar"><i style="width:${bp.progressPct}%"></i></div>
        <div class="rr-bp-list">${bpCards}</div>
      </div>
      ${collection.length ? `<div class="rr-row rr-saves">${t('收藏', 'Saved')} ` + collection.map((p, i) => `<button data-do="restore" style="border-color:${paints[+p[0]]}" data-value="${p}">${i + 1}</button>`).join('') + '</div>' : ''}
      <div class="rr-studio-actions">
        <button class="rr-button primary rr-launch-pulse" data-do="saveLaunch">${t('装车并立即发车!', 'LAUNCH!')}${icon('launch')}</button>
        <button class="rr-button dark" data-do="save">${t('仅保存', 'Save')}</button>
      </div>
    </section>`;
  }
  private daily() {
    this.state = 'daily';
    this.workshop.refresh();
    const en = isEn();
    const tTask = this.workshop.daily;
    const seed = this.dailySeed;
    const seedCleared = this.blueprints.isDailySeedCleared(seed);
    const seedTitle = en ? stageTitleEn(seed.stage.world, seed.stage.id) : seed.stage.title;
    const seedCourse = courseName(seed.course);
    this.view.innerHTML = `<div class="rr-overlay"><section class="rr-sheet rr-tasks">
      <div class="rr-ribbon">${icon('calendar')} ${t('每日种子赛道', 'Daily Seed Track')} · ${this.workshop.medals + this.blueprints.dailyClears} ★</div>
      <div class="rr-seed-code"><span>${t('今日种子', 'Seed')}</span><code>${seed.seedCode}</code></div>
      <h2>${seedCourse} · ${seedTitle}</h2>
      <b>${seedCleared ? t('★ 今日种子挑战已通关', '★ Daily Seed Cleared') : en ? `Target: ${seed.targetScore} pts · +${seed.bonusBricksReward} Blueprint Bricks` : `目标 ${seed.targetScore} 分 · 首通赠 +${seed.bonusBricksReward} 蓝图积木`}</b>
      <p>${en ? `${DAILY_TASK_EN[tTask.task]}. Same deterministic track seed for every player today!` : `${tTask.title}。每日固定种子赛道，所有车手同图冲分！`}${this.blueprints.dailyBestScore && seedCleared ? (en ? ` Best today: ${this.blueprints.dailyBestScore} pts.` : ` 今日最高 ${this.blueprints.dailyBestScore} 分。`) : ''}</p>
      <button data-do="dailySeed" class="rr-button primary rr-launch-pulse">${t('发车挑战今日种子!', 'LAUNCH DAILY SEED!')}${icon('launch')}</button>
      <div class="rr-row">${courses.map((_, i) => `<button data-do="map" data-value="${i}">${courseName(i)}</button>`).join('')}</div>
      <button data-do="home" class="rr-link">${t('返回首页', 'Back Home')}</button>
    </section></div>`;
  }
  private openCareer(course = this.tab) {
    this.state = 'book';
    this.resetInput();
    this.tab = course;
    this.view.innerHTML = careerPanel(this.career, this.trials[course], course);
  }
  private tour(tab: Tab = 'tour', notice = '') {
    this.practice = false;
    const scroll =
      tab === this.tourTab && this.state === 'book' ? this.view.querySelector('.rt-overlay')?.scrollTop : 0;
    this.resetInput();
    if (this.state === 'paused') this.metrics.abandon();
    this.state = 'book';
    this.mode = this.stage = this.payout = this.weeklyTrial = undefined;
    this.season.refresh();
    this.refreshOpponent();
    this.tourTab = tab;
    this.view.innerHTML = tourPanel(
      this.season,
      tab,
      this.level,
      this.skin,
      this.workshop.build.design,
      notice,
      this.opponent,
      bridge.tourAdAvailable,
    );
    if (scroll) this.view.querySelector('.rt-overlay')!.scrollTop = scroll;
    sound.playBgm('lobby');
  }
  private refreshOpponent() {
    if (this.opponent && !this.season.board.some((item) => item.hash === this.opponent)) this.opponent = '';
  }
  private acceptCup(code: string) {
    this.season.refresh();
    if (this.challenge || this.auto) {
      this.duel = null;
      this.pendingDuel = undefined;
      this.auto = false;
      this.records = this.readRecords();
    }
    const friend = readCup(code, this.season.week);
    const ok = this.season.addFriend(code);
    if (ok && friend) this.opponent = friend.hash;
    this.tour(
      'weekly',
      ok
        ? t('已加入本周对手', 'Added weekly rival!')
        : friend
          ? t('这是你的本周最佳', 'That is already your weekly best')
          : t('周赛码无效或已过期', 'Invalid or expired cup code'),
    );
    if (location.hash.startsWith('#cup=')) {
      try {
        history.replaceState(null, '', location.pathname + location.search);
      } catch {}
    }
  }
  private fitCar() {
    const sample = this.tourTab === 'endless' ? legStage(0) : stages[this.level];
    const closet = this.tourTab === 'closet';
    const design = closet ? skins[this.skin].design : this.workshop.build.design;
    this.run = new RallyRun(undefined, false, { course: sample.course, design }, sample, this.sampleChassis);
    this.run.route = this.sampleRoute;
    this.scene.preview(this.sampleRoute[0] === 'S' ? 'spring' : 'wide');
    this.view.innerHTML = showroomPanel(this.run, closet, this.scene instanceof RallyScene);
  }
  private finishPractice() {
    this.resetInput();
    sound.stopDrive();
    bridge.notifyGameplayStop();
    this.state = 'book';
    this.view.innerHTML = practiceReport(this.run, this.coach);
    sound.playBgm('lobby');
    sound.playGarageSnap();
  }
  private openPoster() {
    const canvas = this.mount.querySelector('canvas');
    if (!canvas || !this.run.finished || this.state !== 'result') return;
    const en = isEn();
    const title =
      this.mode === 'weekly'
        ? t('好友周赛', 'Weekly Cup')
        : this.mode === 'endless'
          ? en
            ? `Endless Relay · Leg ${this.leg + 1}`
            : '无尽接力 · 第' + (this.leg + 1) + '棒'
          : this.stage
            ? chapter(this.stage) + ' · ' + (en ? stageTitleEn(this.stage.world, this.stage.id) : this.stage.title)
            : this.challenge
              ? t('好友挑战', 'Friend Duel')
              : courseName(this.run.build?.course ?? 0);
    let src = '';
    try {
      const frame = Object.assign(Object.create(RallyRun.prototype), this.run, { smashAge: 2 }) as RallyRun;
      if (this.scene instanceof RallyScene) this.scene.renderPhoto(frame);
      else this.scene.render(frame, 0, false);
      src = rallyPoster(canvas, this.run, this.podium, title, this.coach.splits);
    } catch {
      /* A WebView may disallow canvas export. */
    }
    if (!src) {
      const notice = this.view.querySelector('.rr-share');
      if (notice) notice.textContent = t('当前浏览器无法生成战报，可以直接截图保存', 'Unable to export card here — take a screenshot instead');
      return;
    }
    this.state = 'poster';
    const sheet = this.view.firstElementChild as HTMLElement;
    sheet.inert = true;
    this.view.insertAdjacentHTML(
      'beforeend',
      `<div class="rr-overlay rt-poster" role="dialog" aria-modal="true" aria-label="${t('本局战报', 'Race Card')}">
      <img alt="${title} · ${this.run.score} ${t('分战报', 'pts card')}">
      <div><button class="rr-button dark" data-do="closePoster">${t('返回', 'Back')}</button>
      <a class="rr-button primary" download="${en ? 'block-squad' : '疯狂造车'}-${this.run.score}.png">${t('保存战报', 'Save Card')}</a></div>
      <small aria-live="polite">${t('手机也可长按图片保存', 'Long-press image on mobile to save')}</small></div>`,
    );
    this.view.querySelector<HTMLImageElement>('.rt-poster img')!.src = src;
    const link = this.view.querySelector<HTMLAnchorElement>('.rt-poster a')!;
    link.href = src;
    const tip = this.view.querySelector<HTMLElement>('.rt-poster small')!;
    link.addEventListener('click', () => {
      tip.textContent = t('若未开始下载，可长按图片或截图保存', 'Long-press or screenshot if download does not start');
    });
    if (typeof navigator.canShare === 'function' && typeof navigator.share === 'function') {
      try {
        const bytes = Uint8Array.from(atob(src.split(',')[1]), (c) => c.charCodeAt(0));
        const files = [new File([bytes], link.download, { type: 'image/png' })];
        if (navigator.canShare({ files })) {
          const share = document.createElement('button');
          share.className = 'rr-button primary';
          share.textContent = t('分享', 'Share');
          share.addEventListener('click', async () => {
            try {
              await navigator.share({ files });
            } catch (error) {
              if ((error as Error)?.name !== 'AbortError') tip.textContent = t('无法分享，请保存图片后再试', 'Unable to share — save the image instead');
            }
          });
          link.after(share);
        }
      } catch {
        /* Keep the plain download link in limited WebViews. */
      }
    }
    this.view.querySelector<HTMLButtonElement>('.rt-poster button')!.focus();
  }
  private closePoster() {
    this.view.querySelector('.rt-poster')?.remove();
    (this.view.firstElementChild as HTMLElement).inert = false;
    this.state = 'result';
    this.scene.render(this.run, 0, false, false, this.podium);
    this.view.querySelector<HTMLButtonElement>('[data-do="card"]')?.focus();
  }
  private launchTour() {
    if (this.tourTab === 'closet' || this.challenge || this.auto) return;
    if (this.tourTab === 'tour' && !this.season.unlocked(this.level)) return;
    this.mode = this.tourTab;
    this.stage = stages[this.level];
    this.start();
  }
  private showPayout() {
    if (!this.mode || !this.payout) return;
    this.view.innerHTML = tourResults(
      this.run,
      this.payout,
      this.mode,
      this.season,
      this.leg * LENGTH,
      bridge.tourAdAvailable,
      this.mode === 'weekly' ? readCup(this.opponent, this.week)?.goal.score : undefined,
      debrief(this.coach, this.run.finished),
    );
  }
  private async watchReward() {
    if (this.watching || !bridge.tourAdAvailable) return false;
    this.watching = true;
    const actions = this.view.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
    actions.forEach((b) => (b.disabled = true));
    sound.pauseForReward(true);
    try {
      return (await bridge.watchTourReward()) && !this.abort.signal.aborted;
    } finally {
      this.watching = false;
      actions.forEach((b) => (b.disabled = false));
      sound.pauseForReward(false);
    }
  }
  private async doubleCoins() {
    if (!this.payout || this.watching || !bridge.tourAdAvailable) return;
    const payout = this.payout;
    const success = await this.watchReward();
    if (this.abort.signal.aborted) return;
    if (success) this.season.double(payout);
    if (this.payout !== payout || this.state !== 'result') return;
    this.showPayout();
    const label = this.view.querySelector<HTMLElement>('.rr-share');
    if (label) label.textContent = success ? t('金币已到账', 'Coins credited!') : t('视频未完成，保留原有奖励', 'Ad skipped — base reward kept');
  }
  private async tryRoof(btn: HTMLButtonElement) {
    const skin = this.skin;
    if (this.state !== 'book' || this.tourTab !== 'closet' || this.season.skins.has(skin)) return;
    if (!(await this.watchReward())) {
      btn.textContent = t('视频未完成 · 再试一次', 'Ad skipped · Try again');
      return;
    }
    this.mode = 'tour';
    this.tourTab = 'tour';
    this.level = this.season.next;
    this.stage = stages[this.level];
    this.start(false, skins[skin].design);
  }
  private offerRepair() {
    this.state = 'repair';
    bridge.notifyGameplayStop();
    this.view.insertAdjacentHTML(
      'beforeend',
      `<div class="rr-overlay"><section class="rr-sheet">
    <h2>${t('掉光轮子了！', 'Out of Wheels!')}</h2><p>${isEn() ? `Reached ${Math.floor(this.run.d)} m. Repair one wheel to keep rolling (1 per run).` : `已经跑了 ${Math.floor(this.run.d)} 米。修好一个轮子，从这里继续，每局限一次。`}</p>
    <button class="rr-button primary" data-do="skipRepair">${t('直接结算', 'Finish Run')}</button>
    <button class="rr-button dark" data-do="repair">${t('看视频修复一轮', 'Repair 1 Wheel')}</button></section></div>`,
    );
  }
  private async repair(btn: HTMLButtonElement) {
    if (this.state !== 'repair' || this.mode !== 'tour' || !this.run.canRepair) return;
    if (!(await this.watchReward())) {
      btn.textContent = t('视频未完成 · 再试一次', 'Ad skipped · Try again');
      return;
    }
    if (!this.run.repairWheel()) return;
    this.scene.reset();
    this.hud.hp.children[0].classList.remove('lost');
    this.resume();
    sound.playGarageSnap();
    this.say(t('独轮复活，继续冲线！', 'One-wheel comeback — GO!'));
    if (document.hidden) this.pause();
  }
  private showMetrics() {
    this.view.innerHTML = `<div class="rr-overlay"><section class="rr-sheet rt-stats"><h2>${t('本机试玩记录', 'Local Session Stats')}</h2>
    <p>${t('手动比赛 · 各模式合计 · 仅在这台设备保存', 'Manual races · All modes · Saved locally only')}</p>
    ${this.metrics.lines.map((line) => `<b>${line}</b>`).join('')}
    <p>${t('导出包含本机随机编号、首次开局时间和游戏统计，保存在本地，不会自动发送。', 'Export saves local stats as JSON to your device.')}</p>
    <button class="rr-button primary" data-do="exportMetrics">${t('导出统计文件', 'Export JSON')}</button>
    <button class="rr-link" data-do="tourTab" data-value="closet">${t('返回收藏', 'Back to Closet')}</button></section></div>`;
  }
  private replay() {
    if (!this.reel.ready || this.state !== 'result') return;
    this.state = 'replay';
    this.resultUI = this.view.firstElementChild!;
    this.resultUI.remove();
    this.reel.begin();
    this.scene.reset();
    this.lastTick = performance.now();
    this.view.innerHTML = `<div class="rr-top"><b class="rr-panel">${t('精彩回放 · 终点冲刺', 'Finish Replay · Castle Smash')}</b><button class="rr-panel" data-do="replayStop">${t('跳过 ›', 'Skip ›')}</button></div>`;
  }
  private stopReplay() {
    if (!this.resultUI) return;
    this.view.replaceChildren(this.resultUI);
    this.resultUI = undefined;
    this.state = 'result';
    this.transient = performance.now();
    this.scene.effect('finish', this.run);
  }
  private start(continueRelay = false, trialDesign?: string) {
    if (this.mode === 'endless' && !continueRelay) {
      this.leg = this.damage = 0;
      this.stage = legStage(0);
    }
    if (this.mode === 'weekly') {
      this.season.refresh();
      this.week = this.season.week;
      this.refreshOpponent();
      this.stage = freeRide(cupStage(this.week));
      this.weeklyTrial = new TimeTrial(this.stage.course, { getItem: () => null, setItem: () => {} });
    }
    this.resetInput();
    this.state = 'race';
    this.scene.reset();
    this.workshop.refresh();
    this.reel = new FinishReplay();
    this.payout = undefined;
    this.run = new RallyRun(
      this.onEvent,
      this.auto,
      trialDesign && this.stage ? { course: this.stage.course, design: trialDesign } : this.build,
      this.stage,
      this.stage && this.mode !== 'weekly' && !this.practice ? this.season.chassis : 0,
    );
    if (this.mode === 'endless') this.run.hits = this.damage;
    this.coach = new DriverCoach(
      this.run,
      this.practice ||
        (this.mode === 'tour' && this.stage?.id === 0 && !this.season.stars[0] && this.run.chassis === 0),
    );
    this.coachActive = false;
    this.goldCueGate = -1;
    this.achievedGoals = [false, false, false];
    if (this.countRaf) {
      cancelAnimationFrame(this.countRaf);
      this.countRaf = 0;
    }
    if (this.smashCountRaf) {
      cancelAnimationFrame(this.smashCountRaf);
      this.smashCountRaf = 0;
    }
    const en = isEn();
    const launchTitle = this.practice
      ? t('练车模式', 'Practice Mode')
      : this.dailySeedActive
        ? `${t('每日种子', 'Daily Seed')} · ${this.dailySeedActive.seedCode}`
        : this.mode === 'weekly'
          ? t('好友周赛 · 出发！', 'Weekly Cup · GO!')
          : this.mode === 'endless'
            ? en
              ? `Endless Relay · Leg ${this.leg + 1}`
              : '无尽接力 · 第 ' + (this.leg + 1) + ' 棒'
            : this.stage
              ? chapter(this.stage) + ' · ' + (en ? stageTitleEn(this.stage.world, this.stage.id) : this.stage.title)
              : courseName(this.build?.course ?? 0) + ' · GO!';
    const trial = this.trial;
    trial?.begin();
    this.raceGhost =
      this.mode === 'weekly'
        ? (readCup(this.opponent, this.week)?.replay ?? null)
        : this.duel
          ? this.duel.replay
          : this.career.ghost && trial?.fastest
            ? (time) => trial.ghostAt(time)
            : null;
    if (!this.stage) this.records.start(!!this.challenge);
    if (!this.auto && !this.practice)
      this.metrics.start(this.mode ?? (this.challenge ? 'friend' : 'race'), this.stage?.id);
    this.lastTick = performance.now();
    this.view.innerHTML = `
      <div class="rr-race">
        <header class="rr-top">
          <div class="rr-left-group">
            ${this.run.build ? `<div class="rr-rank rank-4" data-stat="rank" aria-label="${t('当前排名', 'Race Position')}">${icon('crown')}<b>${t('第4', '4th')}</b><small>/4</small></div>` : ''}
            <div class="rr-panel rr-tally"><span>${icon('brick')}<b data-stat="bricks">0</b></span><span class="rr-score-live"><b data-stat="score">0</b><small>${t('分', 'pts')}</small></span><span class="rr-hearts" data-stat="hp">${icon('heart').repeat(3)}</span></div>
          </div>
          <div class="rr-velocity">${icon('drive')}<strong data-stat="velocity">0</strong><small>km/h</small></div>
          <div class="rr-tools"><b class="rr-panel rr-time" data-stat="time">0.0 s</b><button class="rr-circle" data-do="pause" aria-label="${t('暂停', 'Pause')}">${icon('pause')}</button></div>
        </header>
        <div class="rr-progress"><div><i data-stat="progress"></i>${(this.practice ? [GATES[0]] : GATES).map((g) => `<em style="left:${(g / (this.practice ? practiceLength : LENGTH)) * 100}%"></em>`).join('')}<span data-stat="rival" hidden></span></div>${icon('flag')}</div>
        <div class="rr-nitro-hud" data-stat="nitroHud" aria-label="${t('氮气槽', 'Nitro Gauge')}">
          <span class="rr-nitro-tag">${icon('nitro')}<b>${t('氮气', 'NITRO')}</b></span>
          <div class="rr-nitro-track"><i data-stat="nitroFill" style="transform:scaleX(0.45)"></i></div>
          <em data-stat="nitroPct">45%</em>
        </div>
        <div class="rr-gap" data-stat="gap" hidden></div>
        <div class="rr-notice" data-stat="notice" aria-live="polite"></div>
        <div class="rr-reward" data-stat="reward" aria-live="polite"></div>
        <div class="rr-smash-banner" data-stat="smashBanner" aria-live="polite" hidden></div>
        <div class="rr-launch" aria-hidden="true">${launchTitle}</div>
        <div class="rr-combo" data-stat="combo"></div>
        <div class="rr-controls" data-stat="controls"></div>
      </div>`;
    this.hud = {};
    this.view.querySelectorAll<HTMLElement>('[data-stat]').forEach((el) => (this.hud[el.dataset.stat!] = el));
    for (let i = 0; i < this.run.hits; i++) this.hud.hp.children[2 - i].classList.add('lost');
    this.controlsKey = '';
    this.laneButtons = [];
    this.marker = this.timing = undefined;
    this.promptUntil = 0;
    this.renderHud();
    bridge.notifyGameplayStart();
    sound.playBgm('battle');
    sound.playGarageSnap();
    sound.playVoice('launch');
  }

  private say(text: string, duration = 1.1) {
    const el = this.hud.notice;
    el.textContent = text;
    this.promptUntil = this.run.time + duration;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  private reward(text: string, kind: 'boost' | 'hit' | 'perfect' | 'nitro' | 'smash' | 'takedown') {
    const el = this.hud.reward;
    el.textContent = text;
    el.className = 'rr-reward ' + kind;
    void el.offsetWidth;
    el.classList.add('show');
  }

  private triggerSmashBanner(demolished: number, bonus: number) {
    const el = this.hud?.smashBanner;
    if (!el) return;
    el.hidden = false;
    el.className = 'rr-smash-banner show';
    el.innerHTML = `<div class="rr-smash-tag">${icon('burst')}<span>${t('慢动作破城大爆炸！', 'SLOW-MO CASTLE SMASH!')}</span></div>
      <div class="rr-smash-count"><strong data-smash-num>0</strong><small>${t('块积木炸飞', 'BRICKS BLASTED')}</small></div>
      <div class="rr-smash-pts">+${bonus} ${t('城堡奖励分', 'FORTRESS BONUS')}</div>`;
    const numEl = el.querySelector<HTMLElement>('[data-smash-num]');
    if (!numEl) return;
    if (this.smashCountRaf) cancelAnimationFrame(this.smashCountRaf);
    if (this.reduced?.matches || typeof requestAnimationFrame !== 'function') {
      numEl.textContent = String(demolished);
      return;
    }
    const start = performance.now();
    const duration = 620;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      numEl.textContent = String(Math.round(demolished * eased));
      if (p < 1) this.smashCountRaf = requestAnimationFrame(step);
    };
    this.smashCountRaf = requestAnimationFrame(step);
  }

  private onEvent = (event: RunEvent) => {
    const r = this.run;
    const en = isEn();
    this.scene.effect(event, r);
    switch (event) {
      case 'spring':
      case 'wide':
        if (!this.stage) this.records.choose(event, r.route.length - 1);
        sound.playGarageSnap();
        bridge.vibrate('light');
        if (r.lastPerfect) {
          this.reward(
            r.perfectCount === 3 ? t('完美三连装！', 'TRIPLE PERFECT MOUNT!') : t('完美拼装 · 加速！', 'PERFECT MOUNT · BOOST!'),
            'perfect',
          );
          sound.playRallyImpact('boost');
        }
        if (r.build && r.route.length > 1)
          this.say(modInfo(r.route.length - 1, r.route.slice(-1)).name + t('就位！', ' Mounted!'), 1.35);
        else
          this.say(
            event === 'spring'
              ? t('弹簧就位 · 准备起跳', 'Springs Mounted · Jump Ready')
              : t('宽胎就位 · 沙地寻宝', 'Wide Tires · Dune Grip'),
            1.4,
          );
        break;
      case 'jump':
        sound.playSpringBoing();
        this.say(
          !r.build || !r.currentTerrain
            ? t('飞越断桥！', 'Bridge Cleared!')
            : r.currentTerrain === 1
              ? t('滑翔翼展开！', 'Glider Deployed!')
              : t('涡轮起飞！', 'Turbo Launch!'),
        );
        break;
      case 'land':
        sound.playRallyImpact('land');
        break;
      case 'trick':
        sound.playTrickLaunch(r.part === 'spring');
        bridge.vibrate('light');
        break;
      case 'trickLand':
        this.reward(t('特技 +', 'STUNT +') + r.trickPoints + t(' · 加速！', ' · BOOST!'), 'perfect');
        sound.playRallyImpact('trick');
        break;
      case 'sand':
        this.say(
          r.magnet
            ? t('磁铁启动 · 自动吸附', 'Magnet Active · Auto-Collect')
            : r.float && r.currentTerrain === 1
              ? t('浮筒入水 · 乘浪寻宝', 'Pontoons Down · Wave Run')
              : t('沿金砖路线开，连续收集加分', 'Follow gold bricks for streak bonuses'),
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
        if (!this.auto && !this.practice && r.build) this.metrics.gate(true);
        sound.playRallyImpact('boost');
        sound.playGateStreak(r.boosts);
        this.reward(
          r.boosts === 6
            ? t('六门全过！+80', 'ALL 6 GATES! +80')
            : r.boosts >= 3
              ? (en ? `GATE ×${r.boosts} · +80` : '绿门 ×' + r.boosts + ' · +80')
              : t('加速 +80', 'BOOST +80'),
          'boost',
        );
        break;
      case 'smash': {
        const demolished = computeDemolishedBricks(r);
        this.say(en ? `CASTLE SMASHED +${r.smashed * 150}` : '城堡击破 +' + r.smashed * 150, 2);
        this.triggerSmashBanner(demolished, r.smashed * 150);
        sound.duckBgm(1050, 0.32);
        sound.playRallyImpact('smash');
        bridge.vibrate('medium');
        break;
      }
      case 'hit':
        if (!this.auto && !this.practice && r.build) this.metrics.gate(false);
        sound.playRallyImpact('hit');
        bridge.vibrate('medium');
        {
          const raceEl = this.view.querySelector?.('.rr-race');
          if (raceEl) {
            raceEl.classList.remove('damaged');
            void (raceEl as HTMLElement).offsetWidth;
            raceEl.classList.add('damaged');
          }
        }
        this.reward(
          r.build
            ? r.crashed
              ? t('车身散架了', 'TRUCK WRECKED')
              : r.hits === 2
                ? t('只剩一个轮子！', 'LAST WHEEL!')
                : t('掉了一个轮子！', 'LOST A WHEEL!')
            : t('撞上路障！', 'BARRIER HIT!'),
          'hit',
        );
        this.hud.hp.children[3 - r.hits].classList.add('lost');
        break;
      case 'nitroStart':
        sound.playNitroIgnite();
        bridge.vibrate('light');
        this.reward(t('氮气冲刺 · 撞盾开启！', 'NITRO OVERDRIVE!'), 'nitro');
        break;
      case 'nitroSmash':
        sound.playTakedown();
        bridge.vibrate('medium');
        this.reward(t('冲撞破障！+8 金砖', 'BARRIER SMASH! +8 BRICKS'), 'smash');
        break;
      case 'nearMiss':
        sound.playNearMiss();
        bridge.vibrate('light');
        this.reward(t('擦身漂移！+氮气', 'NEAR MISS! +NITRO'), 'nitro');
        break;
      case 'missileFire':
        sound.playMissileLaunch();
        bridge.vibrate('light');
        break;
      case 'missileHit':
        sound.playBrickExplosion('medium');
        bridge.vibrate('light');
        this.reward(
          en
            ? `MISSILE HIT! +${r.hasRocketBooster ? 7 : 5} BRICKS`
            : `导弹爆破！+${r.hasRocketBooster ? 7 : 5} 金砖`,
          'smash',
        );
        break;
      case 'takedown':
        sound.playTakedown();
        bridge.vibrate('heavy');
        this.reward(t('击毁对手！+15 金砖', 'TAKEDOWN! +15 BRICKS'), 'takedown');
        break;
      case 'manualJump':
        sound.playSpringBoing();
        bridge.vibrate('light');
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
    if (h.score) set(h.score, String(r.score));
    const raceEl = h.bricks.closest?.('.rr-race');
    if (raceEl) {
      raceEl.classList.toggle('boosting', r.boost > 0 || r.nitroActive);
      raceEl.classList.toggle('nitro-on', r.nitroActive);
      raceEl.classList.toggle('braking', r.braking);
    }
    if (h.rank && r.build) {
      const rank = r.raceRank;
      const enOrd = ['1st', '2nd', '3rd', '4th'][rank - 1] ?? `${rank}th`;
      const zhOrd = `第${rank}`;
      const b = h.rank.querySelector('b');
      if (b) set(b, isEn() ? enOrd : zhOrd);
      h.rank.className = `rr-rank rank-${rank}`;
    }
    if (h.nitroFill && h.nitroPct && h.nitroHud) {
      const pct = Math.round(r.nitro);
      h.nitroFill.style.transform = `scaleX(${clamp(r.nitro / 100, 0, 1)})`;
      set(h.nitroPct, pct + '%');
      h.nitroHud.classList.toggle('active', r.nitroActive);
      h.nitroHud.classList.toggle('full', pct >= 90);
      h.nitroHud.classList.toggle('low', pct < 12 && !r.nitroActive);
    }
    if (this.mode === 'tour' && this.stage && !this.practice) {
      this.achievedGoals ??= [false, false, false];
      for (const i of [1, 2]) {
        const kind = this.stage.targets[i].kind;
        if (
          !this.achievedGoals[i] &&
          kind !== 'finish' &&
          kind !== 'hits' &&
          kind !== 'time' &&
          goalMet(this.stage, r, i)
        ) {
          this.achievedGoals[i] = true;
          sound.playStarChime();
          const goalTxt = isEn() ? goalLabelEn(this.stage.targets[i].kind, this.stage.targets[i].value) : this.stage.goals[i];
          this.reward('★ ' + goalTxt, 'perfect');
        }
      }
    }
    const en = isEn();
    const goal = this.stage?.targets[0];
    const countdown = goal?.kind === 'time' ? Math.max(0, goal.value - r.time) : null;
    set(h.time, countdown === null ? r.time.toFixed(1) + ' s' : (en ? `${countdown.toFixed(1)}s left` : '剩 ' + countdown.toFixed(1) + 's'));
    h.time.classList.toggle('urgent', countdown !== null && countdown < 6);
    set(h.velocity, String(Math.round(r.speed * 3.6)));
    h.velocity.parentElement!.classList.toggle('boost', !!r.boost || r.nitroActive);
    h.velocity.parentElement!.classList.toggle('nitro', r.nitroActive);
    h.progress.style.transform =
      'scaleX(' + Math.min(1, r.d / (this.practice ? practiceLength : LENGTH)) + ')';
    if (this.raceGhost) {
      const ghost = this.raceGhost(r.time);
      this.scene.setGhost(ghost);
      h.rival.hidden = h.gap.hidden = false;
      h.rival.style.left = (ghost ? (ghost.d / LENGTH) * 100 : 100) + '%';
      const delta = ghost ? Math.round(r.d - ghost.d) : 0;
      const friend = this.challenge || (this.mode === 'weekly' && this.opponent !== this.season.cup);
      const rival = friend ? t('好友', 'Friend') : t('幽灵车', 'Ghost');
      set(
        h.gap,
        !ghost
          ? en
            ? `${rival} finished`
            : rival + '已冲线'
          : delta === 0
            ? en
              ? `Neck & neck with ${rival}`
              : '与' + rival + '并肩'
            : en
              ? `${delta > 0 ? 'Ahead of' : 'Behind'} ${rival} ${Math.abs(delta)} m`
              : (delta > 0 ? '领先' : '落后') + rival + ' ' + Math.abs(delta) + ' m',
      );
    }
    const guideText = () => {
      if (!en) return r.guidance;
      const lane = r.targetLane;
      if (lane !== null) return lane < 0 ? '← Left Green Gate' : lane > 0 ? 'Right Green Gate →' : 'Tap Center · Middle Gate';
      return r.build && r.d > 347 ? (r.smashed ? 'Castle Smashed!' : 'Smash the Brick Castle!') : '';
    };
    const index = r.waitingGate;
    const held = this.touch.held(r);
    const queued = r.queuedLane;
    if (r.targetLane !== null) {
      set(h.notice, (r.hits === 2 ? t('独轮 · ', '1-Wheel · ') : '') + guideText());
      h.notice.classList.add('safe');
      this.promptUntil = 0;
    } else h.notice.classList.remove('safe');
    if (r.targetLane === null && r.time >= this.promptUntil) {
      const warn = (r.offset > 44 && r.offset < 58) || (r.offset > 70 && r.offset < 80);
      set(
        h.notice,
        r.innerLine
          ? t('已靠内 · 出岔路后可换道', 'Inner line · Free steer after split')
          : r.build
            ? guideText()
            : warn
              ? t('躲开红白路障', 'Dodge red barriers')
              : r.d > LENGTH - 25
                ? t('冲向终点！', 'Sprint to finish!')
                : '',
      );
    }
    const hint = this.coach.hint;
    if (hint) {
      set(h.notice, hint);
      h.notice.classList.add('safe');
      this.coachActive = true;
    } else if (this.coachActive) {
      // Immediately clear stale coaching text once the player performs the prompted action.
      this.coachActive = false;
      this.promptUntil = 0;
      const fallback =
        r.targetLane !== null ? (r.hits === 2 ? t('独轮 · ', '1-Wheel · ') : '') + guideText() : r.build ? guideText() : '';
      set(h.notice, fallback);
      h.notice.classList.toggle('safe', r.targetLane !== null);
    }
    set(h.combo, r.streak >= 3 ? (r.streak % 5 === 0 ? t('连收 +50', 'STREAK +50') : t('连收 ×', 'STREAK ×') + r.streak) : '');
    const key = [index, !!r.pending, r.route, r.boosts, !r.build && !!r.lane, this.trickLabel].join('|');
    if (this.controlsKey !== key) this.updateControls(key, index);
    if (this.stage) {
      const target = h.controls.querySelector<HTMLElement>('[data-objective]');
      if (target) {
        const liveStars =
          this.mode === 'tour' && !this.practice
            ? ' ' + [1, 2].map((i) => (this.achievedGoals[i] ? '★' : '☆')).join('')
            : '';
        const primaryGoal = en ? goalLabelEn(this.stage.targets[0].kind, this.stage.targets[0].value) : this.stage.goals[0];
        const progStr = goalProgress(this.stage, r, 0).replace('秒', en ? 's' : '秒');
        set(
          target,
          this.practice
            ? t('练车 · 看绿门提前换道', 'Practice · Steer early for green gates')
            : this.mode === 'endless'
              ? en
                ? `Leg ${this.leg + 1} · ${Math.floor(this.leg * LENGTH + r.d)} m`
                : '第 ' + (this.leg + 1) + ' 棒 · ' + Math.floor(this.leg * LENGTH + r.d) + ' m'
              : this.mode === 'weekly'
                ? `${t('周赛', 'Weekly')} · ${r.score} ${t('分', 'pts')}`
                : chapter(this.stage) +
                  ' ' +
                  primaryGoal +
                  (goal?.kind === 'finish' || goal?.kind === 'time' ? '' : ' · ' + progStr) +
                  liveStars,
        );
      }
    }
    if (r.canTrick)
      h.controls.style.setProperty(
        '--window',
        (100 * (TRICK.close - r.offset)) / (TRICK.close - TRICK.open) + '%',
      );
    if (this.timing && this.marker) {
      const active = r.inWindow && !r.pending;
      if (active && this.goldCueGate !== index) {
        this.goldCueGate = index;
        sound.playGoldWindowCue();
      }
      const label = r.pending
        ? r.perfectPending
          ? t('完美拼装 · 加速就绪', 'PERFECT MOUNT · BOOST READY')
          : t('已选 ', 'Locked ') + modInfo(index, lanePart(index, r.pending) === 'spring' ? 'S' : 'W').name
        : active
          ? hint
            ? t('完美加速区！', 'GOLD BOOST ZONE!')
            : t('现在选，完美加速！', 'TAP NOW FOR BOOST!')
          : r.fitDistance < FIT.end
            ? t('选一件装上车', 'Pick a part to mount')
            : t('指针进金区时选件加速', 'Tap in the gold zone for boost');
      set(this.timing, label);
      this.timing.parentElement!.classList.toggle('lit', active || r.perfectPending);
      const bar = this.marker.parentElement!;
      const hidden = !!r.pending || r.fitDistance < FIT.end;
      if (bar.hidden !== hidden) bar.hidden = hidden;
      if (!hidden) this.marker.style.left = fitFraction(r.fitDistance) * 100 + '%';
    }
    const target = r.targetLane;
    const selected = queued ?? (r.innerLine ? null : Math.round(clamp(r.target / 4, -1, 1)));
    const steerBtnSide = this.activeSteerSide();
    for (const button of this.laneButtons) {
      if (button.dataset.side !== undefined) {
        const state = String(Number(button.dataset.side) === r.pending);
        if (button.getAttribute('aria-pressed') !== state) button.setAttribute('aria-pressed', state);
      } else {
        const side = Number(button.dataset.steer);
        button.classList.toggle('suggest', target !== null && side * 4 === target);
        button.classList.toggle('chosen', side === selected);
        button.classList.toggle('held', side === held || side === steerBtnSide);
        const state = String(side === selected || side === steerBtnSide);
        if (button.getAttribute('aria-pressed') !== state) button.setAttribute('aria-pressed', state);
        const caption = button.querySelector('span');
        if (caption) set(caption, side === queued ? t('已预选', 'Queued') : button.getAttribute('aria-label')!);
      }
    }
    // Live Action Deck button states (Nitro fill, Brake active, Missile & Jump cooldown sweeps)
    const nitroBtn = h.controls.querySelector<HTMLButtonElement>('[data-action="nitro"]');
    if (nitroBtn) {
      nitroBtn.classList.toggle('active', r.nitroActive);
      nitroBtn.classList.toggle('ready', r.nitro >= 15 && !r.nitroActive);
      nitroBtn.classList.toggle('empty', r.nitro < 4);
      nitroBtn.style.setProperty('--fill', Math.round(r.nitro) + '%');
    }
    const brakeBtn = h.controls.querySelector<HTMLButtonElement>('[data-action="brake"]');
    if (brakeBtn) brakeBtn.classList.toggle('active', r.braking);
    const missileBtn = h.controls.querySelector<HTMLButtonElement>('[data-action="missile"]');
    if (missileBtn) {
      const ready = r.canFireMissiles;
      missileBtn.classList.toggle('ready', ready);
      missileBtn.classList.toggle('cooling', !ready);
      const frac = ready ? 1 : 1 - r.missileCooldown / r.missileMaxCooldown;
      missileBtn.style.setProperty('--cd', Math.round(clamp(frac, 0, 1) * 100) + '%');
      const sub = missileBtn.querySelector('small');
      if (sub) set(sub, ready ? (r.hasRocketBooster ? t('双发+', '×2+') : t('双发', '×2')) : r.missileCooldown.toFixed(1) + 's');
    }
    const jumpBtn = h.controls.querySelector<HTMLButtonElement>('[data-action="jump"]');
    if (jumpBtn) {
      const ready = r.canManualJump;
      jumpBtn.classList.toggle('ready', ready);
      jumpBtn.classList.toggle('cooling', !ready);
      const frac = ready ? 1 : 1 - r.jumpCooldown / r.jumpMaxCooldown;
      jumpBtn.style.setProperty('--cd', Math.round(clamp(frac, 0, 1) * 100) + '%');
      const sub = jumpBtn.querySelector('small');
      if (sub) set(sub, ready ? (r.hasSpringBoost ? t('高跃', 'HIGH') : t('越障', 'VAULT')) : r.jumpCooldown.toFixed(1) + 's');
    }
  }

  private get trickLabel() {
    const r = this.run;
    if (!r.trickName || (!r.trickArmed && r.offset > TRICK.close)) return '';
    const name = isEn() && r.part ? TRICK_NAMES_EN[r.part][r.currentTerrain] : r.trickName;
    return (r.trickArmed ? '✓ ' : r.canTrick ? t('点按', 'Tap ') : t('准备', 'Ready ')) + name;
  }
  private updateControls(key: string, index: number) {
    const r = this.run,
      h = this.hud,
      en = isEn();
    this.controlsKey = key;
    this.timing = this.marker = undefined;
    h.progress.parentElement!.querySelectorAll('em').forEach((el, i) => {
      el.className = r.route[i] || (index === i ? 'next' : '');
    });
    if (index >= 0 && !this.auto && !r.pending) {
      const opt = (side: Side) => {
        const p = lanePart(index, side);
        const zhMod = moduleAt(index, p === 'spring' ? 'S' : 'W', !!r.build);
        const mod = modInfo(index, p === 'spring' ? 'S' : 'W', !!r.build);
        const slot = index * 2 + Number(p === 'wide');
        const recommended = this.stage?.tips[index] === zhMod.name;
        const mName = this.stage ? (en ? MODULE_NAMES_EN[r.chassis][slot] : moduleNames[r.chassis][slot]) : mod.name;
        const mHint = recommended
          ? t('★ 推荐 · 加速', '★ Best · Boost')
          : this.stage
            ? en
              ? MODULE_HINTS_EN[r.chassis][slot]
              : moduleHints[r.chassis][slot]
            : mod.hint;
        return `<button class="rr-part ${p} ${this.stage ? 'rt-part' : ''}${recommended ? ' rec' : ''}" data-do="pick" data-side="${side}" aria-pressed="${side === r.pending}">
          ${icon(mod.icon)}<span>${mName}<small>${mHint}</small></span></button>`;
      };
      const prompt = r.build
        ? `<b class="rr-fit"><span>${this.practice ? t('练车', 'Practice') : index + 1 + '/3'}</span><strong></strong>
          <i style="--from:${fitFraction(FIT.begin) * 100}%;--to:${fitFraction(FIT.end) * 100}%"><em></em></i></b>`
        : `<b>${nameOf(index)} · ${t('选一件装上车', 'Pick a Part')}　${index + 1}/3</b>`;
      h.controls.innerHTML = `<div class="rr-choice">${prompt}<div>${opt(-1)}${opt(1)}</div></div>`;
      if (r.build) {
        this.timing = h.controls.querySelector('strong')!;
        this.marker = h.controls.querySelector('em')!;
      }
    } else if (r.build) {
      const title = this.stage
        ? ''
        : this.auto
          ? t('自动装配', 'Auto-Build')
          : !r.part
            ? t('按住转向 · 氮气撞破路障', 'Hold steer · Nitro smashes barriers')
            : equipmentLocalized(r.route);
      const steerBtn = (side: Side, label: string, arrow: keyof typeof paths, keycap: string) =>
        `<button class="rr-steer-btn" data-steer="${side}" aria-label="${label}">${icon(arrow)}<span>${label}</span><kbd>${keycap}</kbd></button>`;
      const stuntFloat = this.trickLabel
        ? `<button class="rr-trick rr-stunt-float ${r.trickArmed ? 'done' : ''}" data-do="trick" ${r.canTrick ? '' : 'disabled'}>${this.trickLabel}</button>`
        : '';
      h.controls.innerHTML = `<div class="rr-action-wrap">
        <div class="rr-action-deck">
          <div class="rr-steer-cluster">
            <div class="rr-steer-pair">
              ${steerBtn(-1, t('左转', 'Left'), 'back', 'A')}
              ${steerBtn(1, t('右转', 'Right'), 'arrow', 'D')}
            </div>
            <button class="rr-act-btn rr-brake-btn" data-action="brake" aria-label="${t('刹车漂移', 'Brake & Drift')}">${icon('brake')}<span>${t('刹车', 'BRAKE')}</span><kbd>S</kbd></button>
          </div>
          <div class="rr-deck-meta">
            ${stuntFloat}
            <div class="rr-kit"><span ${this.stage && !this.trickLabel ? 'data-objective' : ''}>${this.trickLabel ? (r.trickArmed ? t('特技已启动', 'Stunt Armed!') : t('空格 / 点按 · 特技 +', 'Tap · Stunt +') + r.trickPoints) : title}</span><b>${t('绿门', 'Gates')} ${r.boosts}/${this.practice ? 2 : 6}</b></div>
          </div>
          <div class="rr-combat-cluster">
            <div class="rr-skill-row">
              <button class="rr-act-btn rr-missile-btn" data-action="missile" aria-label="${t('发射双联火箭弹', 'Fire Rocket Missiles')}">${icon('missile')}<span>${t('导弹', 'MISSILE')}<small>${r.hasRocketBooster ? t('双发+', '×2+') : t('双发', '×2')}</small></span><kbd>E</kbd></button>
              <button class="rr-act-btn rr-jump-btn" data-action="jump" aria-label="${t('液压起跳', 'Hydraulic Jump')}">${icon('jump')}<span>${t('跳跃', 'JUMP')}<small>${r.hasSpringBoost ? t('高跃', 'HIGH') : t('越障', 'VAULT')}</small></span><kbd>J</kbd></button>
            </div>
            <button class="rr-act-btn rr-nitro-btn" data-action="nitro" aria-label="${t('按住氮气加速', 'Hold Nitro Overdrive')}">${icon('nitro')}<span>${t('氮气加速', 'NITRO')}</span><kbd>W / SPACE</kbd></button>
          </div>
        </div>
      </div>`;
    } else {
      h.controls.innerHTML = `<div class="rr-drive">
        <button data-steer="-1" aria-label="${t('左转', 'Left')}">${icon('back')}</button>
        <div><b>${r.part ? icon(r.part) + partName(r.part) + ' · ' + nameOf(r.route.length - 1) : t('向左右拖动', 'Drag Left / Right')}</b>
          <small>${!r.part ? t('也可用 ← → 操控', 'Or use ← → keys') : r.lane ? t('沿路线收集金砖', 'Follow gold brick trail') : t('避路障 · 过绿带加速', 'Dodge barriers · Hit green boosts')}</small></div>
        <button data-steer="1" aria-label="${t('右转', 'Right')}">${icon('arrow')}</button>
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
    const en = isEn();
    const help = this.practice
      ? t(
          '练车只跑前两道绿门，不计成绩。金区选零件，点金色键做特技，跟着绿门提前换道。',
          'Practice covers the first 2 gates (unranked). Pick parts in the gold zone, tap gold for stunts, and steer early for green gates.',
        )
      : this.stage
        ? en
          ? 'Follow green arrows to switch lanes. Stunts with recommended parts score 220 pts (100 pts otherwise).'
          : (this.mode === 'tour'
              ? this.stage.title + ' · 必达目标为' + this.stage.goals[0] + '，额外目标为' + this.stage.goals.slice(1).join('、') + '。'
              : '') + '跟着绿门提示变道，使用推荐零件时特技得 220 分，其他零件得 100 分。'
        : this.run.build
          ? en
            ? 'Hold A/D (or drag) for smooth steering, W/Space for NITRO ramming shield, S to Brake/Drift, E for Rocket Missiles, and J to Hydraulic Jump!'
            : '按住 A/D（或拖动）自由转向，按住 W/空格 开启氮气撞盾直接碾碎红障，S 刹车漂移，E 发射双联导弹，J 液压起跳越障！'
          : t(
              '左右拖动或按方向键转向，撞上三次路障就会散架。连续收集 5 块金砖加 50 分。',
              'Drag or press arrows to steer; 3 hits wreck your truck. Every 5-brick streak awards +50 pts.',
            );
    this.view.insertAdjacentHTML(
      'beforeend',
      `<div class="rr-overlay">
      <section class="rr-sheet"><i class="rr-check"></i><h2>${t('休息一下', 'Paused')}</h2>
      <p>${help}</p>
      <button class="rr-button primary" data-do="resume">${t('继续比赛', 'Resume')} ${icon('arrow')}</button>
      <button class="rr-button dark" data-do="retry">${icon('retry')} ${t('重新出发', 'Restart')}</button>
      ${this.stage && !this.practice ? `<button class="rr-link" data-do="tourBack">${t('返回赛事', 'Back to Tour')}</button>` : ''}
      <button class="rr-link" data-do="home">${t('返回首页', 'Home')}</button></section></div>`,
    );
  };
  private resume() {
    this.view.querySelector('.rr-overlay')?.remove();
    this.lastTick = performance.now();
    this.state = 'race';
    bridge.notifyGameplayStart();
  }
  private settle() {
    this.coach.update();
    this.state = 'result';
    this.resetInput();
    bridge.notifyGameplayStop();
    const r = this.run,
      result = r.result,
      en = isEn();
    const demolished = computeDemolishedBricks(r);
    const newlyUnlocked =
      !this.auto && !this.practice && r.finished
        ? this.blueprints.recordDemolition(demolished + r.bricks, this.totalStars)
        : [];
    if (this.mode) {
      this.weeklyTrial?.finish(r);
      this.payout =
        this.season.settle(r, this.mode, this.weeklyTrial?.exportReplay(), this.leg * LENGTH, this.week) ??
        undefined;
      if (!this.payout) {
        this.home();
        return;
      }
      this.metrics.finish(r.finished, !!this.payout.stars);
      if (r.finished) this.scene.effect('finish', r);
      if (this.payout.stars) {
        sound.playFanfare(this.payout.levelUp ? 'levelup' : 'victory');
        bridge.notifyHappytime();
      }
      this.showPayout();
      this.animateResultScore(result.score);
      return;
    }
    if (!this.auto) this.metrics.finish(r.finished, r.finished);
    const win = r.finished;
    const seedRes = this.dailySeedActive
      ? this.blueprints.recordDailySeedRun(this.dailySeedActive, result.score, win)
      : null;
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
        ? en
          ? `Unlocked ${BADGES_EN[this.career.level]} Trim`
          : '解锁' + badges[this.career.level] + '套件'
        : earned
          ? `${t('勋章', 'Medals')} +${earned}`
          : '';
    const delta = rivalTime ? Math.round((rivalTime - result.seconds) * 100) : 0;
    const split = this.duel?.replay
      ? delta === 0
        ? t('与好友同时冲线', 'Dead heat with friend')
        : en
          ? `${delta > 0 ? 'Faster' : 'Slower'} than friend by ${timeText(Math.abs(delta) / 100)}`
          : '比好友' + (delta > 0 ? '快 ' : '慢 ') + timeText(Math.abs(delta) / 100)
      : fastest
        ? delta > 0
          ? en
            ? `Beat record by ${timeText(delta / 100)}`
            : '纪录快了 ' + timeText(delta / 100)
          : t('赛道最快纪录', 'New Track Record!')
        : delta < 0
          ? en
            ? `${timeText(-delta / 100)} off record`
            : '距最快 ' + timeText(-delta / 100)
          : '';
    const bpUnlockNote = newlyUnlocked.length
      ? en
        ? `Blueprint Unlocked: ${newlyUnlocked[0].enName}!`
        : `解锁新蓝图：${newlyUnlocked[0].zhName}！`
      : '';
    const progress = [bpUnlockNote, unlock, split].filter(Boolean).join(' · ');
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
      this.dailySeedActive && win
        ? seedRes?.clearedNow
          ? t('今日种子首通！', 'DAILY SEED CLEARED!')
          : t('种子赛道完赛！', 'DAILY SEED COMPLETE!')
        : this.challenge && win
          ? result.score > this.challenge.score
            ? t('得分超越好友！', 'Beat Friend Score!')
            : `${t('好友目标', 'Friend Goal')} ${this.challenge.score} ${t('分', 'pts')}`
          : best
            ? t('刷新个人最高分！', 'New Personal Best!')
            : win
              ? t('城堡粉碎冲线！', 'Castle Smashed!')
              : t('车身散架了', 'Truck Wrecked');
    const diff = prev ? result.score - prev.score : 0;
    const compare =
      prev && win
        ? en
          ? `${diff >= 0 ? '+' : ''}${diff} pts vs last`
          : '比上局 ' + (diff >= 0 ? '+' : '') + diff + ' 分'
        : '';
    const next = nextRoute(this.records.playedRoutes, result.route);
    const bp = getBlueprintProgress(this.blueprints.destroyedBricks, this.totalStars);
    const tip = r.build
      ? !win
        ? this.auto
          ? t('点赛道左、中、右切换车道，跟着绿色箭头走。', 'Tap Left / Center / Right to follow the green arrows.')
          : ''
        : (seedRes?.clearedNow
            ? `<span>★ ${t('每日种子首通奖励', 'Daily Seed First-Clear')}: +${this.dailySeedActive!.bonusBricksReward} ${t('蓝图积木', 'Blueprint Bricks')}!</span>`
            : daily
              ? `<span>★ ${t('每日挑战完成！', 'Daily Challenge Complete!')}</span>`
              : r.wheels === 1
                ? t('独轮冲线！ ', '1-Wheel Finish! ')
                : '') +
          (en
            ? `Castle +${r.smashed * 150} (${demolished} bricks) · Gates ${r.boosts}/6${this.auto ? '' : ` · Stunts ${r.tricks}/3`}`
            : `城堡 +${r.smashed * 150}（炸飞 ${demolished} 块） · 绿门 ${r.boosts}/6${this.auto ? '' : ` · 特技 ${r.tricks}/3`}`) +
          (progress
            ? '<span class="rr-earned">' + progress + '</span>'
            : next
              ? `<span>${t('再试 ', 'Try next: ')}${equipmentLocalized(next)}</span>`
              : t(' · 图鉴集齐！', ' · All 8 Builds Collected!'))
      : win
        ? next
          ? `${t('下一条试试 ', 'Try next: ')}${routeText(next)}`
          : t('八条路线全部跑通！挑战自己的最高分。', 'All 8 routes mastered! Push for a high score.')
        : t('从红白路障旁绕过，绿色箭头可以加速。', 'Dodge red barriers and hit green boost pads.');
    this.view.innerHTML = `<div class="rr-overlay${this.podium ? ' rr-podium' : ''}"><section class="rr-sheet result">
      <div class="rr-ribbon">${icon(win ? 'trophy' : 'flag')} ${caption}</div>
      <h2><span class="rr-score-num">${result.score}</span><small> ${t('分', 'pts')}</small></h2>
      <div class="rr-summary">
        <div><b>${win ? timeText(result.seconds) : Math.floor(r.d) + ' m'}</b>${win ? t('用时', 'Time') : t('距离', 'Dist')}</div>
        <div><b>${r.bricks}</b>${t('金砖', 'Bricks')}</div>
        ${r.build ? `<div><b>${en ? ['1st', '2nd', '3rd', '4th'][r.raceRank - 1] : `第${r.raceRank}`}</b>${t('名次 /4', 'Rank /4')}</div>` : ''}
        <div><b>${win && demolished ? demolished : '×' + r.maxStreak}</b>${win && demolished ? t('破城积木', 'Smashed') : t('最高连收', 'Streak')}</div>
      </div>
      ${r.takedowns || r.barriersSmashed || r.nearMisses ? `<div class="rr-combat-summary">${r.takedowns ? `<span>${t('击毁对手', 'Takedowns')} <b>${r.takedowns}</b></span>` : ''}${r.barriersSmashed ? `<span>${t('破障', 'Smashed')} <b>${r.barriersSmashed}</b></span>` : ''}${r.nearMisses ? `<span>${t('擦身', 'Near-Miss')} <b>${r.nearMisses}</b></span>` : ''}</div>` : ''}
      <div class="rr-path">${r.build ? (win ? '<b>' + (discovered ? t('新车入册 · ', 'New Build · ') : '') + carTitle(r.route) + '</b>' : '') + equipmentLocalized(r.route) : routeText(result.route) || t('尚未装配', 'Stock Build')}</div>
      ${this.dailySeedActive ? `<div class="rr-seed-pill">${t('种子', 'Seed')} <code>${this.dailySeedActive.seedCode}</code></div>` : ''}
      ${bp.next && !this.auto ? `<div class="rr-bp-mini"><span>${t('下个蓝图', 'Next Blueprint')}: ${en ? bp.next.enName : bp.next.zhName} (${bp.progressPct}%)</span><span class="rr-bp-bar"><i style="width:${bp.progressPct}%"></i></span></div>` : ''}
      <small>${r.perfectCount ? `<span class="rr-stars">${t('完美拼装', 'Perfect')} ${'★'.repeat(r.perfectCount)}${'☆'.repeat(3 - r.perfectCount)}</span>　` : ''}${r.build ? t('收藏', 'Builds') : t('探索路线', 'Routes')} ${this.records.playedRoutes.length}/8${compare ? '　' + compare : ''}</small>
      ${tip ? `<p>${tip}</p>` : ''}
      ${r.build && !this.auto ? debrief(this.coach, win) : ''}
      <button class="rr-button primary" data-do="retry">${icon('retry')} ${t('同图再来', 'Race Again')}</button>
      <div class="rr-row"><button class="rr-link" data-do="home">${t('回首页', 'Home')}</button>
      ${win && r.build ? `<button class="rr-link" data-do="replay">${t('回放', 'Replay')}</button>` : ''}
      ${win && r.build && !this.challenge && !this.dailySeedActive ? `<button class="rr-link" data-do="next">${t('下一赛道', 'Next Track')}</button>` : ''}
      ${win && challengeHash(result) ? `<button class="rr-link" data-do="share">${icon('share')} ${t('挑战好友', 'Share Duel')}</button>` : ''}</div>
      <div class="rr-share" aria-live="polite"></div>
    </section></div>`;
    if (win) this.animateResultScore(result.score);
  }
  private animateResultScore(target: number) {
    if (this.countRaf) {
      cancelAnimationFrame(this.countRaf);
      this.countRaf = 0;
    }
    if (this.reduced?.matches || target <= 0 || typeof requestAnimationFrame !== 'function') return;
    const node = this.view.querySelector?.<HTMLElement>('.rr-score-num');
    if (!node) return;
    const start = performance.now();
    const duration = 420;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      node.textContent = String(Math.round(target * eased));
      if (p < 1) this.countRaf = requestAnimationFrame(step);
    };
    this.countRaf = requestAnimationFrame(step);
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
      this.view.querySelector<HTMLElement>('.rr-share')!.textContent = t('没有识别出挑战码，请检查是否完整。', 'Could not recognize challenge code.');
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
    return this.sendLink(
      challengeHash(result) + (replay ? '~' + replay : ''),
      isEn()
        ? `I scored ${result.score} pts with ${equipmentLocalized(result.route, !!result.build)} in Block Squad!`
        : '我用' + equipment(result.route, !!result.build) + '跑出' + result.score + '分，来挑战我的纪录！',
    );
  }
  private async sendLink(hash: string, message: string) {
    if (!hash) return;
    this.metrics.share();
    const label = this.view.querySelector<HTMLElement>('.rr-share')!;
    const url = new URL(location.href);
    url.search = '';
    url.hash = hash;
    const local = url.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const value = local ? url.hash : url.href;
    if (!local && navigator.share) {
      try {
        await navigator.share({
          title: t('积木小队', 'Block Squad'),
          text: message,
          url: value,
        });
        label.textContent = t('已打开分享', 'Share dialog opened');
        return;
      } catch (error) {
        if ((error as Error).name === 'AbortError') return;
      }
    }
    const reveal = (copied: boolean) => {
      const input = document.createElement('input');
      input.value = value;
      input.readOnly = true;
      input.setAttribute('aria-label', t('复制同图挑战链接', 'Copy duel link'));
      input.addEventListener('click', () => input.select());
      label.replaceChildren(
        (copied ? t('已复制', 'Copied!') : t('点选复制', 'Select & copy')) +
          (hash.startsWith('#cup=')
            ? t(' · 在巡回赛 → 周赛中粘贴', ' · Paste in Tour → Weekly')
            : t(' · 在生涯 → 好友挑战中粘贴', ' · Paste in Career → Duels')),
        input,
      );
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
    if (this.watching) return;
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
      case 'practice':
        if (this.auto || this.challenge) return;
        this.practice = true;
        this.mode = this.weeklyTrial = undefined;
        this.stage = stages[0];
        this.start();
        break;
      case 'showroom':
        if (this.tourTab === 'weekly') return;
        this.sampleChassis = this.season.chassis;
        this.sampleRoute = value
          ? combinations[+value]
          : (this.tourTab === 'endless' ? legStage(0) : stages[this.level]).route;
        this.state = 'showroom';
        this.resetInput();
        this.scene.reset();
        this.fitCar();
        break;
      case 'sampleChassis':
        this.sampleChassis = +value;
        this.fitCar();
        sound.playGarageSnap();
        break;
      case 'samplePart': {
        const i = Math.floor(+value / 2);
        this.sampleRoute =
          this.sampleRoute.slice(0, i) + (+value % 2 ? 'W' : 'S') + this.sampleRoute.slice(i + 1);
        this.fitCar();
        sound.playGarageSnap();
        break;
      }
      case 'card':
        this.openPoster();
        break;
      case 'closePoster':
        this.closePoster();
        break;
      case 'tour':
        this.level = this.season.next;
        this.tour();
        break;
      case 'tourTab':
        this.tour(value as Tab);
        break;
      case 'tourBack':
        this.tour(this.tourTab);
        break;
      case 'level':
        this.level = +value;
        this.tour();
        break;
      case 'world': {
        const first = ((Math.floor(this.level / 8) + 8 + Number(value)) % 8) * 8;
        this.level = clamp(this.season.next, first, first + 7);
        this.tour();
        break;
      }
      case 'chassis':
        this.season.select(+value);
        this.tour(this.tourTab);
        break;
      case 'skin':
        this.skin = +value;
        this.tour('closet');
        break;
      case 'equip':
        if (this.season.purchase(this.skin)) {
          this.workshop.save({ ...this.workshop.build, design: skins[this.skin].design }, true);
          sound.playGarageSnap();
          this.home();
        }
        break;
      case 'launchTour':
        this.launchTour();
        break;
      case 'tourNext':
        if (!this.payout?.stars) return;
        if (this.mode === 'endless') {
          this.damage = this.run.hits;
          this.stage = legStage(++this.leg);
          this.start(true);
        } else if (this.mode === 'tour' && this.season.unlocked(this.level + 1)) {
          this.level++;
          this.tour();
        }
        break;
      case 'replay':
        this.replay();
        break;
      case 'replayStop':
        this.stopReplay();
        break;
      case 'double':
        void this.doubleCoins();
        break;
      case 'trialSkin':
        void this.tryRoof(btn);
        break;
      case 'repair':
        void this.repair(btn);
        break;
      case 'skipRepair':
        if (this.state === 'repair') {
          this.transient = performance.now();
          this.settle();
        }
        break;
      case 'metrics':
        this.showMetrics();
        break;
      case 'exportMetrics': {
        const a = document.createElement('a');
        a.download = 'rally-' + Date.now() + '.json';
        a.href = URL.createObjectURL(new Blob([this.metrics.exportJSON()], { type: 'application/json' }));
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        break;
      }
      case 'shareCup':
        void this.sendLink(this.season.cup, '来和我的周赛幽灵车比一局！');
        break;
      case 'opponent': {
        const code = this.season.board.find((e) => e.owner === +value)?.hash ?? '';
        this.opponent = code === this.opponent ? '' : code;
        this.tour('weekly');
        break;
      }
      case 'acceptCup':
        this.acceptCup(this.view.querySelector<HTMLInputElement>('#rt-code')!.value);
        break;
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
      case 'lang':
        toggleLang();
        if (this.state === 'lobby') this.home();
        else if (this.state === 'garage') this.garage();
        else if (this.state === 'daily') this.daily();
        else if (this.state === 'book') this.tour(this.tourTab);
        else this.home();
        break;
      case 'quickBooster': {
        const nextDesign = attachBoosterToDesign(this.activeHomeDesign);
        this.workshop.save({ ...this.workshop.build, design: nextDesign }, true);
        this.blueprints.markBoosterMounted(true);
        sound.playGarageSnap();
        sound.playRallyImpact('boost');
        this.scene.turn(0.55);
        this.home();
        break;
      }
      case 'attachBooster':
        this.draft = attachBoosterToDesign(this.draft);
        this.blueprints.markBoosterMounted(true);
        sound.playGarageSnap();
        sound.playRallyImpact('boost');
        this.garage();
        break;
      case 'equipBlueprint': {
        const bp = BLUEPRINT_MILESTONES.find((m) => m.id === value);
        if (bp) {
          this.draft = bp.design;
          this.season.select(bp.chassisIndex);
          sound.playGarageSnap();
          this.garage();
        }
        break;
      }
      case 'saveLaunch':
        this.workshop.save({ ...this.workshop.build, design: this.draft }, true);
        this.dailySeedActive = null;
        this.mode = this.stage = undefined;
        this.start();
        break;
      case 'dailySeed': {
        const seed = this.dailySeed;
        this.dailySeedActive = seed;
        this.mode = undefined;
        this.stage = freeRide(seed.stage);
        this.workshop.save({ ...this.workshop.build, course: seed.course });
        this.start();
        break;
      }
      case 'daily':
        this.daily();
        break;
      case 'garage':
        this.draft = this.activeHomeDesign;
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
          <h2>${t('本机试玩记录', 'Local Session Stats')}</h2><p>${t('疯狂造车 · 三张赛道合计 · 仅本机手动模式', 'Block Squad · 3 Tracks · Local Manual Runs')}</p>
          ${this.records.playtest?.lines.map((line) => '<b>' + line + '</b>').join('') ?? ''}
          <p>${t('再开从首次出发计时，包含中途重开。<br>结算时间不含暂停和中途退出。', 'Stats are stored locally on this device only.')}</p>
          <button class="rr-button primary" data-do="${this.challenge || this.auto ? 'book' : 'collection'}">${t('返回图鉴', 'Back to Collection')}</button>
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
          .querySelectorAll('.rr-preview [aria-pressed]')
          .forEach((el) => el.setAttribute('aria-pressed', String(el === btn)));
        break;
    }
  };
  private keyDown = (e: KeyboardEvent) => {
    if (this.watching) return;
    if (this.state === 'poster') {
      if (e.code === 'Escape') this.closePoster();
      return;
    }
    if (this.state === 'repair') {
      if (e.code === 'Escape') this.view.querySelector<HTMLButtonElement>('[data-do="skipRepair"]')?.click();
      return;
    }
    if (this.state === 'replay') {
      if (e.code === 'Escape') this.stopReplay();
      return;
    }
    if (this.state === 'showroom') {
      if (e.code === 'Escape') this.tour(this.tourTab);
      return;
    }
    if (this.state === 'garage' || this.state === 'daily') {
      if (e.code === 'Escape') this.home();
      return;
    }
    if (this.state === 'book') {
      if (e.code === 'Escape') this.home();
      if (e.code === 'Enter' && e.target instanceof HTMLInputElement && e.target.id === 'rr-code')
        this.loadGoal();
      if (e.code === 'Enter' && e.target instanceof HTMLInputElement && e.target.id === 'rt-code')
        this.acceptCup(e.target.value);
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
    if (e.code === 'Space' && this.state === 'race') {
      e.preventDefault();
      if (!e.repeat && this.run.canTrick) this.run.trick();
      this.pressed.add(e.code);
      this.syncActiveInputs();
      return;
    }
    if (e.code === 'Space' || e.code === 'Enter') {
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (e.repeat) return;
      if (this.state === 'paused') this.resume();
      else if (this.state === 'result' && this.mode)
        this.view.querySelector<HTMLButtonElement>('.rt-end .primary')?.click();
      else if (this.state === 'lobby' || this.state === 'result') this.start();
      return;
    }
    if (this.state !== 'race') return;
    if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      e.preventDefault();
      this.pressed.add(e.code);
      this.syncActiveInputs();
      return;
    }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      this.pressed.add(e.code);
      this.syncActiveInputs();
      return;
    }
    if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      e.preventDefault();
      if (!e.repeat) this.run.fireMissiles();
      return;
    }
    if (e.code === 'KeyJ') {
      e.preventDefault();
      if (!e.repeat) this.run.triggerJump();
      return;
    }
    const left = e.code === 'ArrowLeft' || e.code === 'KeyA';
    if (!left && e.code !== 'ArrowRight' && e.code !== 'KeyD') return;
    e.preventDefault();
    const dir: Side = left ? -1 : 1;
    this.pressed.add(e.code);
    if (!e.repeat) {
      if (this.run.waitingGate >= 0) {
        this.run.choose(dir);
      } else {
        this.keySteerDir = dir;
        this.keySteerSince = performance.now();
        this.run.setSteerAxis(dir);
      }
    }
  };
  private keyUp = (e: KeyboardEvent) => {
    const wasSteer =
      e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowRight' || e.code === 'KeyD';
    this.pressed.delete(e.code);
    if (this.state === 'race') {
      if (wasSteer) {
        const nextDir = this.keyboardSteerDir();
        if (nextDir === 0 && this.keySteerDir !== 0 && this.run.waitingGate < 0) {
          const heldMs = performance.now() - this.keySteerSince;
          this.run.setSteerAxis(0);
          // Quick single tap gives a snappy lane-width step; holding stops right where released!
          if (heldMs < 130) {
            if (this.run.build) {
              const curLane = Math.round(clamp(this.run.x / 4, -1, 1));
              const nextLane = clamp(curLane + this.keySteerDir, -1, 1) as Lane;
              this.run.tapLane(nextLane);
            } else {
              this.run.steer(this.run.x + this.keySteerDir * 2.2);
            }
          }
          this.keySteerDir = 0;
        } else if (nextDir !== 0) {
          this.keySteerDir = nextDir;
          this.keySteerSince = performance.now();
          this.run.setSteerAxis(nextDir);
        }
      }
      this.syncActiveInputs();
    }
  };
  private keyboardSteerDir(): -1 | 0 | 1 {
    const r = Number(this.pressed.has('ArrowRight') || this.pressed.has('KeyD'));
    const l = Number(this.pressed.has('ArrowLeft') || this.pressed.has('KeyA'));
    return (r - l) as -1 | 0 | 1;
  }
  private activeSteerSide(): -1 | 0 | 1 {
    let last: -1 | 0 | 1 = 0;
    for (const p of this.steerPointers.values()) last = p.side;
    return last || this.keyboardSteerDir();
  }
  private syncActiveInputs() {
    const nitroKey =
      this.pressed.has('KeyW') || this.pressed.has('ArrowUp') || this.pressed.has('Space');
    const brakeKey = this.pressed.has('KeyS') || this.pressed.has('ArrowDown');
    this.run.setNitro(nitroKey || this.nitroPointers.size > 0);
    this.run.setBrake(brakeKey || this.brakePointers.size > 0);
  }
  private nudge(side: Side) {
    if (this.run.waitingGate >= 0) this.run.choose(side);
    else if (this.run.build) this.run.tapLane(side);
    else this.run.steer(this.run.x + side * 2.2);
  }
  private raceButton(b: HTMLButtonElement) {
    return (
      b.dataset.steer !== undefined ||
      b.dataset.action !== undefined ||
      b.dataset.do === 'pick' ||
      b.dataset.do === 'trick'
    );
  }
  private driveButton(b: HTMLButtonElement) {
    if (b.dataset.do === 'trick') this.run.trick();
    else if (b.dataset.do === 'pick') {
      this.touch.cancel();
      this.run.choose(Number(b.dataset.side) as Side);
      sound.playUiClick();
    } else if (b.dataset.action === 'missile') {
      this.run.fireMissiles();
    } else if (b.dataset.action === 'jump') {
      this.run.triggerJump();
    } else if (b.dataset.action === 'nitro') {
      this.run.setNitro(true);
      setTimeout(() => this.syncActiveInputs(), 220);
    } else if (b.dataset.action === 'brake') {
      this.run.setBrake(true);
      setTimeout(() => this.syncActiveInputs(), 220);
    } else this.run.tapLane(Number(b.dataset.steer) as Lane);
  }
  private down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const b = (e.target as Element).closest('button');
    if (this.state === 'race') {
      if (b && (!this.raceButton(b) || b.disabled)) return;
      if (b && b.dataset.action) {
        e.preventDefault();
        sound.unlock();
        const act = b.dataset.action;
        if (act === 'missile') {
          this.run.fireMissiles();
        } else if (act === 'jump') {
          this.run.triggerJump();
        } else if (act === 'nitro') {
          this.nitroPointers.add(e.pointerId);
          try {
            this.view.setPointerCapture(e.pointerId);
          } catch {}
          this.syncActiveInputs();
        } else if (act === 'brake') {
          this.brakePointers.add(e.pointerId);
          try {
            this.view.setPointerCapture(e.pointerId);
          } catch {}
          this.syncActiveInputs();
        }
        return;
      }
      if (b && b.dataset.steer === undefined) {
        e.preventDefault();
        this.driveButton(b);
        return;
      }
      if (b && b.dataset.steer !== undefined && this.run.build) {
        e.preventDefault();
        sound.unlock();
        const side = Number(b.dataset.steer) as Side;
        if (this.run.waitingGate >= 0) {
          this.run.choose(side);
          return;
        }
        this.steerPointers.set(e.pointerId, { side, startMs: performance.now(), startX: this.run.x });
        try {
          this.view.setPointerCapture(e.pointerId);
        } catch {}
        this.run.setSteerAxis(side);
        return;
      }
      // Canvas drag / tap steering (full continuous smooth steering across -5.85..+5.85)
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
    if (!e.isPrimary || b || (this.state !== 'lobby' && this.state !== 'garage' && this.state !== 'showroom'))
      return;
    if ((e.target as Element).closest('.rr-studio')) return;
    this.view.setPointerCapture(e.pointerId);
    this.rotation = { id: e.pointerId, start: e.clientX, last: e.clientX };
  };
  private move = (e: PointerEvent) => {
    if (this.state === 'race') {
      if (
        this.nitroPointers.has(e.pointerId) ||
        this.brakePointers.has(e.pointerId) ||
        this.steerPointers.has(e.pointerId)
      )
        return;
      this.touch.move(this.run, e.pointerId, e.clientX, innerWidth, e.pointerType === 'touch');
      return;
    }
    const p = this.rotation;
    if (!p || p.id !== e.pointerId || (p.last === p.start && Math.abs(e.clientX - p.start) <= 5)) return;
    this.scene.turn((p.last - e.clientX) * 0.014);
    p.last = e.clientX;
    if (this.state === 'lobby' && !this.draggedHome) {
      this.draggedHome = true;
      this.view.querySelector?.('.rr-drag-hint')?.remove();
    }
  };
  private up = (e: PointerEvent) => {
    if (this.state === 'race') {
      if (this.nitroPointers.delete(e.pointerId) || this.brakePointers.delete(e.pointerId)) {
        this.syncActiveInputs();
        return;
      }
      const sp = this.steerPointers.get(e.pointerId);
      if (sp) {
        this.steerPointers.delete(e.pointerId);
        const next = this.activeSteerSide();
        this.run.setSteerAxis(next);
        if (next === 0 && performance.now() - sp.startMs < 130 && this.run.waitingGate < 0) {
          const curLane = Math.round(clamp(sp.startX / 4, -1, 1));
          const nextLane = clamp(curLane + sp.side, -1, 1) as Lane;
          this.run.tapLane(nextLane);
        }
        return;
      }
      this.touch.end(this.run, e.pointerId, innerWidth);
    }
    this.cancel(e);
  };
  private cancel = (e: PointerEvent) => {
    if (this.nitroPointers.delete(e.pointerId) || this.brakePointers.delete(e.pointerId)) {
      this.syncActiveInputs();
    }
    if (this.steerPointers.delete(e.pointerId)) {
      this.run.setSteerAxis(this.activeSteerSide());
    }
    this.touch.cancel(e.pointerId);
    if (this.rotation?.id === e.pointerId) this.rotation = undefined;
  };
  private resetInput() {
    this.pressed.clear();
    this.nitroPointers.clear();
    this.brakePointers.clear();
    this.steerPointers.clear();
    this.keySteerDir = 0;
    this.run.setNitro(false);
    this.run.setBrake(false);
    this.run.setSteerAxis(0);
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
    if (
      this.state === 'paused' ||
      this.state === 'book' ||
      this.state === 'poster' ||
      this.state === 'repair' ||
      document.hidden
    )
      return;
    let dt = clamp((now - this.lastTick) / 1000, 0, 0.15);
    this.lastTick = now;
    if (this.state === 'replay') {
      const { sample, smash, hit, done } = this.reel.advance(dt);
      if (hit) this.scene.effect('hit', sample);
      if (smash) {
        this.scene.effect('smash', sample);
        sound.playRallyImpact('smash');
      }
      this.scene.render(sample, dt, false);
      if (done) this.stopReplay();
      return;
    }
    if (this.state === 'race' && !this.auto && !this.practice) this.metrics.tick(dt);
    const finale = evaluateSmashFinale(this.run, !!this.reduced?.matches);
    if (finale.active) dt *= finale.timeScale;
    if (this.state === 'race') {
      const steerDir = this.activeSteerSide();
      if (this.run.build) {
        this.run.setSteerAxis(steerDir);
      } else {
        const dir = this.touch.held(this.run) || steerDir;
        if (dir) this.nudge(dir < 0 ? -1 : 1);
      }
      this.syncActiveInputs();
      this.run.advance(dt * this.coach.rate());
      this.coach.update(dt);
      if (this.practice && this.run.boosts + this.run.hits >= 2) {
        this.finishPractice();
        return;
      }
      if (!this.practice) this.reel.capture(this.run);
      this.trial?.record(this.run);
      this.renderHud();
      if (this.run.over) {
        sound.stopDrive();
        this.ending = this.run.build ? (this.run.finished ? (this.run.smashed ? CASTLE_ENDING_DURATION : 0.62) : 1) : 0;
        this.state = 'ending';
        this.resetInput();
      } else sound.updateDrive(this.run.speed, !!(this.run.boost || this.run.nitroActive), this.run.air, this.run.yaw);
    } else if (this.state === 'ending') {
      if (this.run.smashed) this.run.smashAge += dt;
      this.ending -= dt;
      if (this.ending <= 0) {
        this.transient = now;
        if (this.mode === 'tour' && this.run.canRepair && bridge.tourAdAvailable) this.offerRepair();
        else this.settle();
      }
    }
    if (this.state === 'result' && now - this.transient > 1800) return;
    if (this.state === 'result' && now !== this.transient && this.run.smashed) this.run.smashAge += dt;
    this.scene.render(
      this.run,
      dt,
      this.state === 'lobby' ||
        this.state === 'garage' ||
        this.state === 'daily' ||
        this.state === 'showroom',
      this.state === 'garage' || this.state === 'showroom',
      this.podium,
    );
  };
  dispose() {
    this.metrics.abandon();
    sound.stopDrive();
    this.abort.abort();
    cancelAnimationFrame(this.frame);
    if (this.countRaf) cancelAnimationFrame(this.countRaf);
    if (this.smashCountRaf) cancelAnimationFrame(this.smashCountRaf);
    bridge.notifyGameplayStop();
    this.scene.dispose();
    this.view.remove();
  }
}
