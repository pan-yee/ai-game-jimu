import './rally.css';
import { nextRoute, readChallengeInput, routeBook, routeText } from './RallyBook';
import { audioManager as sound } from '../audio/AudioManager';
import { platformBridge as bridge } from '../systems/PlatformBridge';
import { challengeHash, parseChallenge, RallyRecords, RallyResult } from './RallyRecords';
import { clamp, GATES, LENGTH, lanePart, Part, RallyRun, RunEvent, Side } from './RallyRun';
import { RallyScene } from './RallyScene';
import { CanvasScene } from './CanvasScene';

const paths = {
  arrow: 'M5 12h14m-6-6 6 6-6 6',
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
type State = 'lobby' | 'book' | 'race' | 'paused' | 'result';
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
  private pointer?: {
    id: number;
    start: number;
    last: number;
    origin: number;
    side: Side | 0;
    dragged: boolean;
  };
  private challenge = parseChallenge(location.hash);
  private auto = !this.challenge && new URLSearchParams(location.search).get('rally') === 'auto';
  private records = new RallyRecords(this.auto ? 'auto' : 'manual');
  private controlsKey = '';
  private promptUntil = 0;
  private transient = 0;
  private hud!: Record<string, HTMLElement>;

  constructor(
    mount: HTMLElement,
    ui: HTMLElement,
    private options: Options,
  ) {
    try {
      this.scene = new RallyScene(mount);
      mount.querySelector('canvas')?.addEventListener('webglcontextlost', () => {
        // Preserve the current race, book and input bindings when a mobile browser
        // reclaims the GPU. Intentional navigation removes this listener first.
        this.pause();
        this.scene.dispose();
        this.scene = new CanvasScene(mount);
        this.scene.preview(this.preview);
        if (this.state === 'lobby') this.home();
        else this.scene.render(this.run, 0, this.state === 'book');
      }, { once: true, signal: this.abort.signal });
    } catch (error) {
      console.warn('3D 场景不可用，切换至 2D 赛道', error);
      this.scene = new CanvasScene(mount);
    }
    this.view.className = 'rally';
    ui.appendChild(this.view);
    this.home();
    const opts = { signal: this.abort.signal };
    this.view.addEventListener('click', this.click, opts);
    window.addEventListener(
      'hashchange',
      () => {
        const challenge = parseChallenge(location.hash);
        if (this.state === 'lobby' && challenge) {
          this.challenge = challenge;
          if (this.auto) this.records = new RallyRecords('manual');
          this.auto = false;
          this.home();
        }
      },
      opts,
    );
    this.view.addEventListener('pointerdown', this.down, opts);
    this.view.addEventListener('pointermove', this.move, opts);
    this.view.addEventListener('pointerup', this.up, opts);
    this.view.addEventListener('pointercancel', this.cancel, opts);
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
    this.run = new RallyRun();
    this.scene.reset();
    this.scene.preview(this.preview);
    const best = this.records.best;
    this.view.innerHTML = `
      <div class="rr-home">
        <header class="rr-top">
          <span class="rr-brand"><i class="rr-check"></i>积木小队</span>
          <div class="rr-tools"><button class="rr-best" data-do="book" title="路线册与好友挑战" aria-label="路线册与好友挑战">${icon('trophy')} ${best ? '最佳 ' + best.score : '路线 ' + this.records.playedRoutes.length + ' / 8'}</button>
          <button class="rr-circle" data-do="settings" aria-label="音画设置">${icon('settings')}</button></div>
        </header>
        <section class="rr-title">
          <div class="rr-map">${icon('flag')} 海岛环线 <b> / </b> 366 m</div>
          <h1>极速<span>拼装</span></h1>
          <p>${this.challenge ? '好友挑战 · ' + this.challenge.score + ' 分' : this.auto ? '自动装配 · 试驾模式' : '捡到零件，赛车当场变形！'}</p>
        </section>
        <div class="rr-preview" aria-label="试装零件">
          ${(['spring', 'wide'] as Part[]).map((p) => `<button data-do="${p}" aria-pressed="${p === this.preview}">${icon(p)}${partName(p)}</button>`).join('')}
        </div>
        <div class="rr-start">
          <button class="rr-button primary" data-do="start">${this.challenge ? '接受挑战' : '开始飞驰'}${icon('arrow')}</button>
          ${this.scene instanceof CanvasScene
            ? '<small class="rr-compat">2D 模式 · 经典战役和车库需要 WebGL 2</small>'
            : `<button class="rr-button dark" data-do="campaign">${icon('brick')} 经典战役 · 车库</button>`}
        </div>
      </div>`;
  }

  private start() {
    this.resetInput();
    this.state = 'race';
    this.scene.reset();
    this.run = new RallyRun(this.onEvent, this.auto);
    this.records.start();
    this.lastTick = performance.now();
    this.view.innerHTML = `
      <div class="rr-race">
        <header class="rr-top">
          <div class="rr-panel rr-tally"><span>${icon('brick')}<b data-stat="bricks">0</b></span><span class="rr-hearts" data-stat="hp">${icon('heart').repeat(3)}</span></div>
          <div class="rr-tools"><b class="rr-panel rr-time" data-stat="time">0.0 s</b><button class="rr-circle" data-do="pause" aria-label="暂停">${icon('pause')}</button></div>
        </header>
        <div class="rr-progress"><div><i data-stat="progress"></i>${GATES.map((g) => `<em style="left:${(g / LENGTH) * 100}%"></em>`).join('')}</div>${icon('flag')}</div>
        <div class="rr-notice" data-stat="notice" aria-live="polite"></div>
        <div class="rr-combo" data-stat="combo"></div>
        <div class="rr-controls" data-stat="controls"></div>
      </div>`;
    this.hud = {};
    this.view
      .querySelectorAll<HTMLElement>('[data-stat]')
      .forEach((el) => (this.hud[el.dataset.stat!] = el));
    this.controlsKey = '';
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

  private onEvent = (event: RunEvent) => {
    const r = this.run;
    this.scene.effect(event, r);
    switch (event) {
      case 'spring':
      case 'wide':
        this.records.choose(event, r.route.length - 1);
        sound.playGarageSnap();
        bridge.vibrate('light');
        this.say(event === 'spring' ? '弹簧就位 · 准备起跳' : '宽胎就位 · 沙地寻宝', 1.4);
        break;
      case 'jump':
        sound.playSpringBoing();
        this.say('飞越断桥！');
        break;
      case 'land':
        sound.playGarageSnap();
        break;
      case 'sand':
        this.say('沿金砖路线开，连续收集加分', 1.7);
        break;
      case 'brick':
      case 'bank':
        sound.playBrickPickup(event === 'bank');
        break;
      case 'boost':
        sound.playTeleportWarp();
        this.say('加速带 +80');
        break;
      case 'hit':
        sound.playBrickExplosion('small');
        bridge.vibrate('medium');
        this.say('撞上路障，避开红白条纹！', 1.45);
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
    h.progress.style.transform = 'scaleX(' + r.d / LENGTH + ')';
    const index = r.waitingGate;
    if (r.time >= this.promptUntil) {
      const warn = (r.offset > 44 && r.offset < 58) || (r.offset > 70 && r.offset < 80);
      set(h.notice, warn ? '躲开红白路障' : r.d > LENGTH - 25 ? '冲向终点！' : '');
    }
    set(h.combo, r.streak >= 3 ? (r.streak % 5 === 0 ? '连收 +50' : '连收 ×' + r.streak) : '');
    const key = index + '|' + r.pending + '|' + r.route + '|' + (r.offset >= 54);
    if (this.controlsKey === key) return;
    this.controlsKey = key;
    h.progress.parentElement!.querySelectorAll('em').forEach((el, i) => {
      el.className = r.route[i] || (index === i ? 'next' : '');
    });
    if (index >= 0 && !this.auto) {
      const opt = (side: Side) => {
        const p = lanePart(index, side);
        return `<button class="rr-part ${p}" data-do="pick" data-side="${side}" aria-pressed="${side === r.pending}">
          ${icon(p)}<span>${partName(p)}<small>${p === 'spring' ? '断桥 · 快速飞跃' : '沙地 · 更多金砖'}</small></span></button>`;
      };
      h.controls.innerHTML = `<div class="rr-choice"><b>${nameOf(index)} · ${index === 0 ? '选一件装上车' : '再选一次零件'}　${index + 1}/3</b><div>${opt(-1)}${opt(1)}</div></div>`;
    } else {
      h.controls.innerHTML = `<div class="rr-drive">
        <button data-steer="-1" aria-label="左转">${icon('back')}</button>
        <div><b>${r.part ? icon(r.part) + partName(r.part) + ' · ' + nameOf(r.route.length - 1) : '向左右拖动'}</b>
          <small>${this.auto ? '自动装配' : !r.part ? '也可用 ← → 操控' : r.lane ? '沿路线收集金砖' : '避路障 · 过绿带加速'}</small></div>
        <button data-steer="1" aria-label="右转">${icon('arrow')}</button>
      </div>`;
    }
  }

  private pause = () => {
    if (this.state !== 'race') return;
    this.state = 'paused';
    this.resetInput();
    bridge.notifyGameplayStop();
    this.view.insertAdjacentHTML(
      'beforeend',
      `<div class="rr-overlay">
      <section class="rr-sheet"><i class="rr-check"></i><h2>休息一下</h2>
      <p>左右拖动或按方向键转向，撞上三次路障就会散架。连续收集 5 块金砖加 50 分。</p>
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
    const changed = win && this.records.finish(result);
    const best = changed && changed.newBest;
    if (win) {
      this.scene.effect('finish', r);
      sound.playFanfare('victory');
      bridge.notifyHappytime();
    }
    const caption =
      this.challenge && win
        ? result.score > this.challenge.score
          ? '超越好友！'
          : '好友目标 ' + this.challenge.score + ' 分'
        : best
          ? '刷新个人最佳！'
          : win
            ? '顺利冲线！'
            : '车身散架了';
    const diff = prev ? result.score - prev.score : 0;
    const compare = prev && win ? '比上局 ' + (diff >= 0 ? '+' : '') + diff + ' 分' : '';
    const next = nextRoute(this.records.playedRoutes, result.route);
    const tip = win
      ? next
        ? '下一条试试 ' + routeText(next)
        : '八条路线全部跑通！挑战自己的最高分。'
      : '从红白路障旁绕过，绿色箭头可以加速。';
    this.view.innerHTML = `<div class="rr-overlay"><section class="rr-sheet result">
      <div class="rr-ribbon">${icon(win ? 'trophy' : 'flag')} ${caption}</div>
      <h2>${result.score}<small> 分</small></h2>
      <div class="rr-summary">
        <div><b>${win ? timeText(result.seconds) : Math.floor(r.d) + ' m'}</b>${win ? '用时' : '距离'}</div>
        <div><b>${r.bricks}</b>金砖</div><div><b>×${r.maxStreak}</b>最高连收</div>
      </div>
      <div class="rr-path">${routeText(result.route) || '尚未装配'}</div>
      <small>探索路线 ${this.records.playedRoutes.length}/8　${compare}</small>
      <p>${tip}</p>
      <button class="rr-button primary" data-do="retry">${icon('retry')} 同图再来</button>
      <div class="rr-row"><button class="rr-link" data-do="home">回首页</button>
      ${win && challengeHash(result) ? `<button class="rr-link" data-do="share">${icon('share')} 挑战好友</button>` : ''}</div>
      <div class="rr-share" aria-live="polite"></div>
    </section></div>`;
  }
  private loadGoal(clear = false) {
    const input = this.view.querySelector<HTMLInputElement>('#rr-code')!;
    const goal = clear ? null : readChallengeInput(input.value);
    if (!clear && !goal) {
      this.view.querySelector<HTMLElement>('.rr-share')!.textContent =
        '没有识别出挑战码，请检查是否完整。';
      return;
    }
    this.challenge = goal;
    if (this.auto) this.records = new RallyRecords('manual');
    this.auto = false;
    try {
      const url = new URL(location.href);
      url.searchParams.delete('rally');
      url.hash = goal ? challengeHash(goal) : '';
      history.replaceState(null, '', url);
    } catch {
      /* Sandboxed preview frames may not permit URL changes. */
    }
    this.home();
  }
  private async share(result: RallyResult) {
    const label = this.view.querySelector<HTMLElement>('.rr-share')!;
    const url = new URL(location.href);
    url.search = '';
    url.hash = challengeHash(result);
    const local = url.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const value = local ? url.hash : url.href;
    try {
      await navigator.clipboard.writeText(value);
      label.textContent = local ? '挑战码已复制，好友可在首页奖杯里粘贴' : '同图挑战链接已复制';
    } catch {
      const input = document.createElement('input');
      input.value = value;
      input.readOnly = true;
      input.setAttribute('aria-label', '复制同图挑战链接');
      label.replaceChildren('复制后，在首页奖杯中粘贴', input);
      input.select();
    }
  }

  private click = (e: MouseEvent) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>('button[data-do]');
    if (!btn) return;
    sound.unlock();
    sound.playUiClick();
    switch (btn.dataset.do) {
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
      case 'pick':
        this.run.choose(Number(btn.dataset.side) as Side);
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
    if (this.state === 'book') {
      if (e.code === 'Escape') this.home();
      if (e.code === 'Enter' && e.target instanceof HTMLInputElement) this.loadGoal();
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
    if (e.code === 'Space' || e.code === 'Enter') {
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (e.repeat) return;
      if (this.state === 'paused') this.resume();
      else if (this.state === 'lobby' || this.state === 'result') this.start();
      return;
    }
    if (this.state !== 'race') return;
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
    else this.run.steer(this.run.x + side * 2.2);
  }
  private down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0 || (this.state !== 'lobby' && this.state !== 'race')) return;
    const b = (e.target as Element).closest('button');
    if (b && !b.dataset.steer) return;
    const side = Number(b?.dataset.steer ?? 0) as Side | 0;
    this.view.setPointerCapture(e.pointerId);
    this.pointer = {
      id: e.pointerId,
      start: e.clientX,
      last: e.clientX,
      origin: this.run.x,
      side,
      dragged: false,
    };
    if (side) this.nudge(side);
  };
  private move = (e: PointerEvent) => {
    const p = this.pointer;
    if (!p || p.id !== e.pointerId || p.side) return;
    const delta = e.clientX - p.start;
    if (Math.abs(delta) > 5) p.dragged = true;
    if (!p.dragged) return;
    if (this.state === 'lobby') this.scene.turn((p.last - e.clientX) * 0.014);
    else this.run.steer(p.origin + (delta * 16) / Math.min(700, innerWidth));
    p.last = e.clientX;
  };
  private up = (e: PointerEvent) => {
    const p = this.pointer;
    if (!p || p.id !== e.pointerId) return;
    if (this.state === 'race' && !p.side && !p.dragged) {
      const side = e.clientX < innerWidth / 2 ? -1 : 1;
      if (this.run.waitingGate >= 0) this.run.choose(side);
      else this.run.steer(side * 3.5);
    }
    this.pointer = undefined;
  };
  private cancel = () => {
    this.pointer = undefined;
  };
  private resetInput() {
    this.pressed.clear();
    this.pointer = undefined;
  }
  private resize = () => {
    this.scene.resize();
    if (this.state === 'paused' || this.state === 'book' || this.state === 'result') {
      this.scene.render(this.run, 0, this.state === 'book');
    }
  };
  private hidden = () => {
    if (document.hidden) this.pause();
  };
  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    if (this.state === 'paused' || this.state === 'book' || document.hidden) return;
    const dt = clamp((now - this.lastTick) / 1000, 0, 0.15);
    this.lastTick = now;
    if (this.state === 'race') {
      const dir =
        this.pointer?.side ||
        Number(this.pressed.has('ArrowRight') || this.pressed.has('KeyD')) -
          Number(this.pressed.has('ArrowLeft') || this.pressed.has('KeyA'));
      if (dir) this.nudge(dir < 0 ? -1 : 1);
      this.run.advance(dt);
      this.renderHud();
      if (this.run.over) {
        this.transient = now;
        this.settle();
      }
    }
    if (this.state === 'result' && now - this.transient > 1800) return;
    this.scene.render(this.run, dt, this.state === 'lobby');
  };
  dispose() {
    this.abort.abort();
    cancelAnimationFrame(this.frame);
    bridge.notifyGameplayStop();
    this.scene.dispose();
    this.view.remove();
  }
}
