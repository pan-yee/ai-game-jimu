import * as T from 'three';
import { CHAPTERS, GARAGE_PRESETS, SKINS } from '../data/catalog';
import type { BattleHudSnapshot, BattleResult, RogueOffer, StageDef } from '../data/types';
import { BattleEngine } from '../engine/BattleEngine';
import {
  buildHeroTankRig,
  createHexShieldTexture,
  createBaseplateTexture,
  disposeObject3D,
} from '../engine/BrickFactory';
import { evaluateGarageBuild, SaveManager } from '../systems/SaveManager';
import type { NativeSurface } from '../rally/RallyScene';
import type { RallyHud } from './RallyHud';
import { ink, sun, aqua } from './RallyPaint';

type FloatText = { x: number; y: number; label: string; color: string; big: boolean; age: number };
type Finger = { x: number; y: number; id?: number; dx: number; dy: number };

// A canvas front-end for the original campaign. The native host owns touches,
// scheduling and the single WebGL2 context. The simulation, rigs, effects,
// progression rules, upgrades and results all belong to the web engine.
export class MiniCampaign {
  private chapter = 0;
  private preset = 0;
  private preview = new T.Scene();
  private camera = new T.PerspectiveCamera(37, 1, 0.1, 75);
  private rig!: ReturnType<typeof buildHeroTankRig>;
  private turn = 0;
  private elapsed = 0;
  private modalAge = 0;
  private feedback = '';
  private feedbackTime = 0;
  private game?: BattleEngine;
  private snapshot?: BattleHudSnapshot;
  private stage?: StageDef;
  private offers?: RogueOffer[];
  private result?: BattleResult;
  private floats: FloatText[] = [];
  private toast = '';
  private toastAge = 0;
  private finger?: Finger;
  private readonly savedRenderer;

  constructor(
    private hud: RallyHud,
    private save: SaveManager,
    private renderer: T.WebGLRenderer,
    private surface: NativeSurface,
    private back: () => void,
    private music: () => void,
  ) {
    this.savedRenderer = {
      shadows: renderer.shadowMap.enabled,
      shadowType: renderer.shadowMap.type,
      tone: renderer.toneMapping,
      exposure: renderer.toneMappingExposure,
    };
    this.preset = GARAGE_PRESETS.findIndex(
      (p) => JSON.stringify(p.layout) === JSON.stringify(save.profile.garageLayout),
    );
    this.chapter = Math.max(0, CHAPTERS.filter((ch) => save.isChapterUnlocked(ch.index)).length - 1);
    createHexShieldTexture(surface.createCanvas);
    const key = new T.DirectionalLight(0xfff4db, 2.4);
    key.position.set(4, 10, 5);
    const rim = new T.DirectionalLight(0x38bdf8, 2);
    rim.position.set(-4, 3, -6);
    this.preview.background = new T.Color(0x153868);
    this.preview.fog = new T.Fog(0x153868, 14, 34);
    const grid = new T.GridHelper(60, 60, 0x2775a7, 0x23537d);
    grid.position.y = -0.43;
    this.preview.add(grid);
    this.preview.add(new T.HemisphereLight(0xffffff, 0xbce6ff, 1.47), key, rim);
    for (const [radius, y, color] of [
      [2.95, -0.34, 0x071d3b],
      [2.9, -0.24, 0x00bdfa],
      [2.87, -0.18, 0x2b5786],
    ]) {
      const pad = new T.Mesh(
        new T.CylinderGeometry(radius, radius + 0.04, 0.16, 48),
        new T.MeshLambertMaterial({ color }),
      );
      pad.position.y = y;
      this.preview.add(pad);
    }
    for (let j = 0; j < 32; j++) {
      const tile = new T.Mesh(
        new T.BoxGeometry(0.22, 0.035, 0.37),
        new T.MeshBasicMaterial({ color: j % 2 ? 0x10244b : 0xffcd18 }),
      );
      const a = (j * Math.PI) / 16;
      tile.rotation.y = a;
      tile.position.set(2.58 * Math.sin(a), -0.09, 2.58 * Math.cos(a));
      this.preview.add(tile);
    }
    this.buildRig();
    this.resize();
  }

  get track() {
    return !this.game ? 'lobby' : this.snapshot?.boss ? 'boss' : 'battle';
  }
  get silent() {
    return this.game?.paused || !!this.result;
  }
  private buildRig() {
    if (this.rig) {
      this.preview.remove(this.rig.root);
      disposeObject3D(this.rig.root);
    }
    const profile = this.save.profile;
    this.rig = buildHeroTankRig(SKINS[profile.equippedSkin], profile.garageLayout);
    this.preview.add(this.rig.root);
  }
  private switchPreset(next: number) {
    this.preset = (next + GARAGE_PRESETS.length) % GARAGE_PRESETS.length;
    this.save.profile.garageLayout = GARAGE_PRESETS[this.preset].layout.map((el) => ({ ...el }));
    this.save.save();
    this.buildRig();
  }
  resize() {
    const { w, h } = this.hud.view;
    const ratio = (this.camera.aspect = w / h);
    this.camera.clearViewOffset();
    this.camera.position.set(4.9, 6.25, 8.6);
    this.camera.lookAt(0, 0.72, 0);
    if (ratio >= 1.13) this.camera.setViewOffset(ratio, 1, -ratio * 0.205, 0, ratio, 1);
    else {
      this.camera.setViewOffset(ratio, 1, 0, 0.19, ratio, 1);
      this.camera.position.multiplyScalar(Math.max(1.4, 1 / ratio));
    }
    this.camera.updateProjectionMatrix();
  }
  private say(text: string) {
    this.toast = text.replace(/^[^\u4e00-\u9fff\w]+/, '');
    this.toastAge = 2.3;
  }
  private begin(stage: StageDef) {
    if (!this.save.isStageUnlocked(stage.id)) {
      this.say('先完成上一关');
      return;
    }
    this.stop();
    try {
      this.startEngine(stage);
    } catch (err) {
      console.warn('Could not start the campaign stage', err);
      this.stop();
      this.say('暂时无法加载关卡');
      this.music();
    }
  }
  private startEngine(stage: StageDef) {
    this.stage = stage;
    const p = this.save.profile;
    createBaseplateTexture(stage.theme, this.surface.createCanvas);
    this.game = new BattleEngine({
      native: {
        renderer: this.renderer,
        size: () => ({ width: this.hud.view.w, height: this.hud.view.h }),
        float: (x, y, label, color, big) => {
          if (this.floats.length < 24) this.floats.push({ x, y, label, color, big, age: 0 });
        },
      },
      stage,
      skin: SKINS[p.equippedSkin],
      buildStats: evaluateGarageBuild(p.garageLayout),
      garageLayout: p.garageLayout,
      coopMode: p.coopMode === 'solo' ? 'solo' : 'ai_wingman',
      autoFire: true,
      screenShake: p.settings.screenShake,
      highGraphics: p.settings.highGraphics,
      isUgc: false,
      isFirstClear: !p.stageRecords[stage.id]?.clears,
      crystalBoosts: p.crystalBoosts,
      callbacks: {
        onHudUpdate: (s) => {
          this.snapshot = s;
        },
        onLevelUpOffer: (offers) => {
          this.offers = offers;
          this.modalAge = 0;
          this.release();
          this.music();
        },
        onBossIntro: (boss) => {
          this.say(boss.name);
        },
        onToast: (msg) => this.say(msg),
        onEvolutionAwakened: (title) => this.say(title),
        onBattleEnd: (result) => {
          this.result = result;
          this.save.recordBattleResult(result);
          this.modalAge = 0;
          this.release();
          this.music();
        },
      },
    });
    this.snapshot = this.game.getSnapshot();
    this.music();
  }
  private stop() {
    this.release();
    this.game?.dispose();
    this.game = undefined;
    this.offers = this.snapshot = this.result = undefined;
    this.floats.length = 0;
    this.toastAge = 0;
    const old = this.savedRenderer;
    this.renderer.shadowMap.enabled = old.shadows;
    this.renderer.shadowMap.type = old.shadowType;
    this.renderer.toneMapping = old.tone;
    this.renderer.toneMappingExposure = old.exposure;
  }
  dispose() {
    this.stop();
    disposeObject3D(this.preview);
  }
  pause() {
    if (!this.game || this.offers || this.result) return;
    this.game.togglePause(true);
    this.modalAge = 0;
    this.release();
    this.music();
  }
  down(x: number, y: number, id?: number) {
    if (this.finger || this.silent) return;
    this.finger = { x, y, id, dx: 0, dy: 0 };
  }
  move(x: number, y: number, id?: number) {
    const f = this.finger;
    if (!f || f.id !== id) return;
    if (!this.game) {
      this.turn += (x - f.x) * 0.016;
      f.x = x;
      return;
    }
    const dx = x - f.x,
      dy = y - f.y,
      len = Math.max(Math.hypot(dx, dy), 32 * this.hud.u);
    f.dx = dx / len;
    f.dy = dy / len;
    this.game.setTouchInput(f.dx, f.dy, 0, 0);
  }
  release(id?: number) {
    if (id != null && this.finger?.id !== id) return;
    this.game?.setTouchInput(0, 0, 0, 0);
    this.finger = undefined;
  }
  render(dt: number) {
    this.elapsed += dt;
    this.modalAge += dt;
    this.toastAge -= dt;
    if (this.game) {
      const track = this.track;
      if (!this.silent) for (const f of this.floats) f.age += dt;
      this.game.renderNative(dt);
      if (this.track !== track) this.music();
      return;
    }
    this.rig.root.rotation.y = this.turn + 0.35 * Math.sin(this.elapsed * 0.83);
    this.rig.turretPivot.rotation.y = Math.sin(this.elapsed * 1.3) * 0.26;
    this.rig.chassisTilt.position.y = 0.074 + 0.037 * Math.sin(this.elapsed * 3.5);
    this.renderer.render(this.preview, this.camera);
  }

  overlay() {
    if (!this.game || !this.snapshot) this.garage();
    else if (this.offers) this.upgrade(this.offers);
    else if (this.result || this.game.paused) this.modal();
    else this.battle(this.snapshot);
    if (this.toastAge > 0 && !this.silent && this.game) {
      const ui = this.hud,
        { w, top, right, left } = ui.view,
        u = ui.u;
      const width = Math.min(this.toast.length * 13 * u + 26 * u, right - left);
      const y = top + (this.snapshot?.boss || w < 515 * u ? 114 : 84) * u;
      ui.rect(w / 2, y, width, 28 * u, ink);
      ui.text(this.toast, w / 2, y, 13, sun, 0, width - 12 * u);
    }
  }
  private garage() {
    const ui = this.hud,
      u = ui.u,
      { w, h, top, left, bottom, right, toolsRight } = ui.view;
    const wide = w >= h * 1.13,
      cx = wide ? left + (right - left) * 0.225 : (left + right) / 2;
    const size = Math.min(365 * u, (right - left) * (wide ? 0.45 : 0.98));
    const y = wide ? (top + bottom) / 2 + 15 * u : bottom - 105 * u;
    const px = wide ? w * 0.705 : cx,
      py = wide ? bottom - 25 * u : Math.max(top + 66 * u, y - 143 * u);
    ui.button('返回首页', left + 47 * u, top + 17 * u, 94 * u, 34 * u, this.back, 'dark', 14);
    ui.text('经典战役', left + 150 * u, top + 17 * u, 18, '#fff');
    if (toolsRight > left + 315 * u)
      ui.text('星章 ' + this.save.getTotalStars(), toolsRight - 42 * u, top + 17 * u, 15, sun);
    ui.badge(cx, y, size, 222 * u, '#fdf6db', ink, 20);
    const ch = CHAPTERS[this.chapter];
    ui.text(ch.code + '  ' + ch.name, cx, y - 84 * u, 17, ink, 0, size - 86 * u);
    for (const side of [-1, 1]) {
      const x = cx + side * (size / 2 - 23 * u);
      ui.icon(side < 0 ? 'back' : 'arrow', x, y - 84 * u, 19 * u, ink);
      ui.hit(x, y - 84 * u, 42 * u, 37 * u, () => {
        this.chapter = (this.chapter + side + CHAPTERS.length) % CHAPTERS.length;
      });
    }
    const unlocked = this.save.isChapterUnlocked(ch.index);
    ui.text(
      unlocked ? ch.modeLabel : '需 ' + ch.unlockStarsRequired + ' 星章或通关上一章',
      cx,
      y - 56 * u,
      12,
      '#476185',
      0,
      size - 14 * u,
    );
    ch.stages.forEach((stage, i) => {
      const open = this.save.isStageUnlocked(stage.id),
        sy = y + (-22 + 48 * i) * u;
      const record = this.save.profile.stageRecords[stage.id];
      ui.button(
        stage.name + (open ? (record ? ' · ' + record.stars + ' 星' : '') : ' · 未开放'),
        cx,
        sy,
        size - 26 * u,
        39 * u,
        () => {
          if (open) this.begin(stage);
          else {
            this.feedback = unlocked ? '先通过上一关' : '先通过上一章或收集星章';
            this.feedbackTime = this.elapsed + 1.6;
          }
        },
        open ? 'gold' : 'dark',
        14,
      );
    });
    const build = evaluateGarageBuild(this.save.profile.garageLayout);
    const label = GARAGE_PRESETS[this.preset]?.name || '自定义';
    const pw = Math.min(241 * u, wide ? (right - left) * 0.45 : right - left);
    ui.badge(px, py, pw, 54 * u);
    ui.text('车库 · ' + label, px, py - 10 * u, 16, sun);
    ui.text(
      this.feedbackTime > this.elapsed
        ? this.feedback
        : '装甲 ' + build.totalArmorHP + '   速度 ' + build.moveSpeed.toFixed(1),
      px,
      py + 11 * u,
      12,
      '#fff',
      0,
      pw - 73 * u,
    );
    for (const side of [-1, 1]) {
      const x = px + side * (pw / 2 - 22 * u);
      ui.icon(side < 0 ? 'back' : 'arrow', x, py, 20 * u);
      ui.hit(x, py, 46 * u, 50 * u, () => this.switchPreset(this.preset + side));
    }
  }
  private battle(s: BattleHudSnapshot) {
    const ui = this.hud,
      u = ui.u,
      { w, top, left, right, bottom, toolsRight } = ui.view;
    const bars = (x: number, y: number, value: number, max: number, color: string, width = 126 * u) => {
      ui.rect(x + width / 2, y, width, 7 * u, '#455a7e');
      const n = width * Math.min(1, Math.max(0, value) / Math.max(1, max));
      ui.rect(x + n / 2, y, n, 7 * u, color);
    };
    ui.badge(left + 75 * u, top + 31 * u, 150 * u, 63 * u);
    ui.text('护甲 ' + s.heroArmorTotal + '   生命 ' + Math.round(s.heroHp), left + 75 * u, top + 13 * u, 12);
    bars(left + 12 * u, top + 28 * u, s.heroHp, s.heroMaxHp, '#50e494');
    bars(left + 12 * u, top + 39 * u, s.heroArmorTotal, s.heroArmorMax, aqua);
    bars(left + 12 * u, top + 50 * u, s.xp, s.xpNeeded, sun);
    const x = toolsRight - 21 * u,
      y = top + 19 * u;
    ui.badge(x, y, 41 * u, 38 * u);
    ui.text('暂停', x, y, 13);
    ui.hit(x, y, 44 * u, 44 * u, () => this.pause());
    const narrow = toolsRight - left < 389 * u;
    const cx = narrow ? w / 2 : (left + toolsRight + 107 * u) / 2,
      cy = top + (narrow ? 84 : 21) * u;
    ui.badge(cx, cy, 160 * u, 34 * u);
    ui.text('第 ' + s.wave + '/' + s.maxWaves + ' 波   Lv.' + s.level + '   击退 ' + s.kills, cx, cy, 12);
    if (s.boss) {
      const by = cy + 33 * u;
      ui.rect(cx, by, 184 * u, 29 * u, ink);
      ui.text(s.boss.name, cx, by - 4 * u, 11);
      bars(cx - 84 * u, by + 7 * u, s.boss.hp, s.boss.maxHp, '#fc4767', 168 * u);
    } else if (s.hasBaseCore) {
      ui.text(
        '基地 ' + Math.ceil((100 * s.baseHp) / s.baseMaxHp) + '%',
        left + 47 * u,
        top + 79 * u,
        13,
        '#fff',
        2,
      );
    }
    const f = this.finger,
      fx = f?.x ?? left + 55 * u,
      fy = f?.y ?? bottom - 54 * u;
    ui.rect(fx, fy, 88 * u, 88 * u, 'rgba(12,39,75,.46)', 46);
    ui.rect(fx + (f?.dx || 0) * 26 * u, fy + (f?.dy || 0) * 26 * u, 35 * u, 35 * u, '#7eefff', 23);
    ui.button(
      s.shieldActive ? '护盾中' : s.shieldReadyRatio >= 1 ? '弹反' : s.shieldCooldownSec.toFixed(1) + ' s',
      right - 43 * u,
      bottom - 40 * u,
      79 * u,
      62 * u,
      () => this.game?.triggerHexShield(),
      'gold',
      17,
    );
    if (s.combinerState !== 'none')
      ui.button(
        s.combinerState === 'combined' ? '已合体' : '合体 ' + s.synergyEnergy + '%',
        right - 53 * u,
        bottom - 105 * u,
        103 * u,
        39 * u,
        () => this.game?.triggerCoopCombine(),
        'blue',
        13,
      );
    if (s.elapsedSec < 5) ui.text('拖动移动 · 自动攻击', w / 2, bottom - 19 * u, 13, '#fff', 3);
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      if (f.age > 0.76) {
        this.floats.splice(i, 1);
        continue;
      }
      ui.text(f.label, f.x, f.y - 48 * u * f.age, f.big ? 17 : 13, f.color, 2.6);
    }
  }
  private upgrade(offers: RogueOffer[]) {
    const ui = this.hud,
      { u, mx, my, sw } = ui.sheet(this.modalAge, 281, 487);
    ui.text('升级 · 选择一件强化', mx, my - 107 * u, 21, ink);
    offers.forEach((offer, i) => {
      const y = my + (-50 + i * 69) * u;
      ui.face(mx, y, sw - 42 * u, 57 * u, offer.kind === 'evolution' ? 'gold' : 'dark');
      ui.text(
        offer.name + '   ' + offer.subtitle,
        mx,
        y - 12 * u,
        15,
        offer.kind === 'evolution' ? ink : sun,
        0,
        sw - 63 * u,
      );
      ui.text(offer.desc, mx, y + 10 * u, 12, offer.kind === 'evolution' ? ink : '#fff', 0, sw - 63 * u);
      ui.hit(mx, y, sw - 42 * u, 59 * u, () => {
        this.offers = undefined;
        this.game?.applyRogueOffer(offer);
        this.music();
      });
    });
  }
  private modal() {
    const ui = this.hud,
      { u, mx, my, sw } = ui.sheet(this.modalAge, 254);
    const res = this.result;
    ui.text(res ? (res.victory ? '任务完成！' : '整备再战') : '战役暂停', mx, my - 91 * u, 24, ink);
    ui.text(this.stage!.name, mx, my - 53 * u, 16, ink);
    ui.text(
      res
        ? '星章 ' + res.starsEarned + '  ·  击退 ' + res.kills + '  ·  金币 +' + res.coinsReward
        : '拖动移动，敌弹接近时点弹反',
      mx,
      my - 25 * u,
      14,
      ink,
    );
    ui.button(res ? '重新挑战' : '继续战役', mx, my + 22 * u, sw - 60 * u, 43 * u, () => {
      if (res) this.begin(this.stage!);
      else {
        this.game?.togglePause(false);
        this.music();
      }
    });
    ui.button(
      '返回车库',
      mx,
      my + 77 * u,
      sw - 60 * u,
      40 * u,
      () => {
        this.stop();
        this.music();
      },
      'dark',
    );
  }
}
