import {
  ALL_STAGES,
  BATTLE_PASS_TIERS,
  CHAPTERS,
  CHESTS,
  FEATURED_UGC_MAPS,
  GARAGE_MODULES,
  GARAGE_PRESETS,
  getStageById,
  SKINS,
} from '../data/catalog';
import {
  BattleHudSnapshot,
  BattleResult,
  BossBlueprint,
  ChestTier,
  RogueOffer,
  SkinId,
  StageDef,
  UGCMapData,
  UGCTileID,
} from '../data/types';
import {
  canPlaceGarageModule,
  evaluateGarageBuild,
  GARAGE_GRID_SIZE,
  saveManager,
} from '../systems/SaveManager';
import { UGC_THEMES, UGCWorkshopSerializer } from '../systems/UGCSerializer';
import { platformBridge, VoluntaryAdPlacement } from '../systems/PlatformBridge';
import { audioManager } from '../audio/AudioManager';
import { GarageTurntable } from '../engine/GarageTurntable';
import { RallyGame } from '../rally/RallyGame';
import { t as tr } from '../rally/i18n';
import { BattleEngine } from '../engine/BattleEngine';

type ScreenId =
  | 'rally'
  | 'home'
  | 'campaign'
  | 'garage'
  | 'skins'
  | 'chests'
  | 'ugc'
  | 'codex'
  | 'battle';

const UI_ICONS = {
  brick: '<rect x="3" y="8" width="18" height="11" rx="2"/><path d="M6 8V5h4v3m4 0V5h4v3"/>',
  gem: '<path d="M6 3h12l4 6-10 12L2 9zM2 9h20M12 21 8 9l4-6 4 6z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9l2.1 2.1m10 10 2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>',
  fire: '<path d="M12 2c1 4 6 6 6 12a6 6 0 1 1-12 0c0-3 2-5 3-7 0 2 1 3 2 3-1-3 0-6 1-8z"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2-2z"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18h1a2.5 2.5 0 0 0 0-5h-1a2 2 0 0 1 0-4h5a4 4 0 0 0 0-8z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="9.5" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/>',
  chest: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M3 12h18M8 8V6a4 4 0 0 1 8 0v2m-4 4v3"/>',
  puzzle: '<path d="M19 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5a2 2 0 1 0 0-4V6a2 2 0 0 1 2-2h3a2 2 0 1 1 4 0h3a2 2 0 0 1 2 2v3a2 2 0 1 0 0 4z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h6v18H6a2 2 0 0 0-2 2zm16 0a2 2 0 0 0-2-2h-6v18h6a2 2 0 0 1 2 2z"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15"/>',
  boss: '<path d="M12 3 4 7v6c0 5 3.5 7.5 8 8 4.5-.5 8-3 8-8V7zm-3 8h.01M15 11h.01M9 15h6"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  shield: '<path d="M12 2 4 5v6c0 5 3.4 9.5 8 11 4.6-1.5 8-6 8-11V5z"/>',
  car: '<path d="M5 17H3v-5l2-5h14l2 5v5h-2m-9 0h6"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/>',
  mouse: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v4"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  volume: '<path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  spark: '<path d="m12 3 2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 11v6m4-6v6"/>',
  alert: '<path d="M12 3 2 20h20zM12 9v5m0 3h.01"/>',
  trophy: '<path d="M6 4h12v5a6 6 0 0 1-12 0zM6 6H3v2a3 3 0 0 0 3 3m12-5h3v2a3 3 0 0 1-3 3m-6 4v4m-4 0h8"/>',
  save: '<path d="M5 3h11l4 4v14H5zM9 3v6h6V3M8 21v-7h8v7"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 19h16"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8m0-5v5h-5"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  magnet: '<path d="M5 4v9a7 7 0 0 0 14 0V4h-4v9a3 3 0 0 1-6 0V4zM5 8h4m6 0h4"/>',
} as const;

function uiIcon(name: keyof typeof UI_ICONS): string {
  return `<svg class="ui-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI_ICONS[name]}</svg>`;
}

const UGC_BRUSHES: Array<{ id: UGCTileID; icon: string; name: string; color: string }> = [
  { id: UGCTileID.EMPTY, icon: '·', name: '空地', color: '#1e293b' },
  { id: UGCTileID.LOW_BRICK_WALL, icon: '墙', name: '可毁矮墙', color: '#dc2626' },
  { id: UGCTileID.INDESTRUCT_ARMOR, icon: '甲', name: '黑铁装甲', color: '#475569' },
  { id: UGCTileID.WATCHTOWER, icon: '塔', name: '能量瞭望塔', color: '#2563eb' },
  { id: UGCTileID.SPRING_PAD, icon: '弹', name: '弹簧跳板', color: '#eab308' },
  { id: UGCTileID.EXPLOSIVE_BARREL, icon: '桶', name: '连锁红油桶', color: '#f97316' },
  { id: UGCTileID.LAVA_OR_TELEPORT, icon: '电', name: '岩浆/传送垫', color: '#9333ea' },
  { id: UGCTileID.BASE_CORE, icon: '核', name: '基地核心', color: '#06b6d4' },
  { id: UGCTileID.HERO_SPAWN, icon: '我', name: '主角出生点', color: '#16a34a' },
  { id: UGCTileID.ENEMY_SPAWN, icon: '敌', name: '敌军刷怪点', color: '#991b1b' },
];

export class GameApp {
  private _viewportRoot: HTMLElement;
  private _damageLayer: HTMLElement;
  private _vignetteEl: HTMLElement;
  private _uiRoot: HTMLElement;
  private _toastStack: HTMLElement;

  private _screen: ScreenId = 'home';
  private _selectedChapter = 0;
  private _selectedGarageModuleId = 'armor_plate_h';
  private _previewSkinId: SkinId = saveManager.profile.equippedSkin;
  private _ugcMap: UGCMapData = UGCWorkshopSerializer.createBlankMap(0, 4);
  private _ugcBrush: UGCTileID = UGCTileID.LOW_BRICK_WALL;
  private _ugcName = '我的积木要塞';

  private _rally: RallyGame | null = null;
  private _turntable: GarageTurntable | null = null;
  private _battle: BattleEngine | null = null;
  private _currentStage: StageDef | null = null;
  private _currentStageIsUgc = false;
  private _isPracticeRun = false;

  // Battle overlay dynamic refs
  private _hudRoot: HTMLElement | null = null;
  private _modalRoot: HTMLElement | null = null;
  private _bossCutinRoot: HTMLElement | null = null;
  private _lastBattleResult: BattleResult | null = null;
  private _doubledClaimed = false;
  private _runSessionToken = 0;
  private _creditedTotals: { coins: number; kills: number; parries: number; bricks: number; passXp: number } | null = null;
  private _adBusy = false;
  private _rerollUsedThisLevel = false;
  private _settingsOpen = false;
  private _bannerToken = 0;
  private _lastWeaponsSig = '';
  private _lastBossSig = '';
  private _lastStarsSig = '';
  private _lastMiniSig = '';
  private _ugcPointerUpHandler: (() => void) | null = null;

  constructor() {
    this._viewportRoot = document.getElementById('viewport-root')!;
    this._damageLayer = document.getElementById('damage-layer')!;
    this._vignetteEl = document.getElementById('vignette-overlay')!;
    this._uiRoot = document.getElementById('ui-root')!;

    this._toastStack = document.createElement('div');
    this._toastStack.className = 'toast-stack';
    document.body.appendChild(this._toastStack);

    // Sync audio volumes from save
    audioManager.setVolumes(
      saveManager.profile.settings.bgmVolume,
      saveManager.profile.settings.sfxVolume
    );

    // Unlock audio on first user gesture
    const unlockOnce = () => {
      audioManager.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    this._installMenuPlaytestHook();
    this.navigate('rally');
  }

  public showToast(msg: string, tone: 'gold' | 'cyan' | 'red' | 'green' = 'cyan'): void {
    const el = document.createElement('div');
    el.className = `toast-item ${tone}`;
    el.textContent = msg;
    this._toastStack.appendChild(el);
    setTimeout(() => el.remove(), 2900);
  }

  public navigate(screen: ScreenId): void {
    this._cleanupViews();
    this._screen = screen;

    if (screen !== 'battle') {
      platformBridge.notifyGameplayStop();
      audioManager.playBgm('lobby');
    }

    switch (screen) {
      case 'rally':
        this._rally = new RallyGame(this._viewportRoot, this._uiRoot, {
          campaign: () => this.navigate('home'),
          settings: () => this._openSettingsModal(),
        });
        break;
      case 'home':
        this._renderHome();
        break;
      case 'campaign':
        this._renderCampaign();
        break;
      case 'garage':
        this._renderGarage();
        break;
      case 'skins':
        this._renderSkins();
        break;
      case 'chests':
        this._renderChestsAndPass();
        break;
      case 'ugc':
        this._renderUgcWorkshop();
        break;
      case 'codex':
        this._renderCodex();
        break;
      case 'battle':
        break;
    }
  }

  private _cleanupViews(): void {
    this._rally?.dispose();
    this._rally = null;
    this._runSessionToken++;
    if (this._ugcPointerUpHandler) {
      window.removeEventListener('pointerup', this._ugcPointerUpHandler);
      window.removeEventListener('pointercancel', this._ugcPointerUpHandler);
      this._ugcPointerUpHandler = null;
    }
    if (this._turntable) {
      this._turntable.dispose();
      this._turntable = null;
    }
    if (this._battle) {
      this._battle.dispose();
      this._battle = null;
    }
    this._hudRoot = null;
    this._modalRoot = null;
    this._bossCutinRoot = null;
    this._lastWeaponsSig = '';
    this._lastBossSig = '';
    this._lastStarsSig = '';
    this._lastMiniSig = '';
    this._viewportRoot.innerHTML = '';
    this._uiRoot.innerHTML = '';
  }

  private _renderTopBar(showBack = false, pageTitle = ''): string {
    const p = saveManager.profile;
    const totalStars = saveManager.getTotalStars();
    const maxStars = ALL_STAGES.length * 3;
    return `
      <header class="top-nav">
        <div style="display:flex;align-items:center;gap:12px;">
          ${
            showBack
              ? `<button class="brick-btn slate sm" data-action="go-home">← 返回大厅</button>`
              : ''
          }
          <div class="brand-pill" data-action="go-home">
            <img src="./assets/ui/app_icon_1.webp" alt="积木小队" />
            <div>
              <div class="brand-title">${pageTitle || '积木小队'}</div>
              <div class="brand-sub">BLOCK SQUAD · 经典战役</div>
            </div>
          </div>
        </div>
        <button class="brick-btn yellow sm" data-action="go-rally">疯狂造车</button>
        <div class="currency-bar">
          <div class="curr-chip star">★ ${totalStars} / ${maxStars}</div>
          <div class="curr-chip gold">${uiIcon('brick')} ${p.coins.toLocaleString()}</div>
          <div class="curr-chip cyan">${uiIcon('gem')} ${p.crystals.toLocaleString()}</div>
          <button class="brick-btn slate sm" data-action="toggle-settings">${uiIcon('gear')} 设置</button>
        </div>
      </header>
    `;
  }

  // =========================================================================
  // 1. HOME LOBBY
  // =========================================================================
  private _renderHome(): void {
    this._turntable?.dispose();
    this._turntable = null;
    const p = saveManager.profile;
    const stats = evaluateGarageBuild(p.garageLayout);
    const skin = SKINS[p.equippedSkin];
    const totalChests = Object.values(p.chestInventory).reduce((a, b) => a + b, 0);
    const claimablePass = BATTLE_PASS_TIERS.filter(
      (t) => p.battlePassXP >= t.xpRequired && !p.claimedPassLevels.includes(t.level)
    ).length;

    // Pick next recommended stage to jump right into!
    const nextStage =
      ALL_STAGES.find((s) => saveManager.isStageUnlocked(s.id) && !(p.stageRecords[s.id]?.clears > 0)) ||
      ALL_STAGES[0];

    this._uiRoot.innerHTML = `
      <div class="shell-screen">
        <div class="shell-backdrop" style="background-image:url('./assets/ui/garage_backdrop.webp')"></div>
        ${this._renderTopBar(false)}
        <div class="screen-body">
          <div class="home-grid">
            <!-- Left: Official Cover & Combat Telemetry -->
            <div class="glass-panel" style="padding:16px;display:flex;flex-direction:column;justify-content:space-between;">
              <div>
                <div class="home-hero-banner">
                  <img src="./assets/cover_hero.jpg" alt="积木小队实机" />
                  <div class="home-hero-badge">${uiIcon('fire')} 6大章节 · 18关多部位Boss战</div>
                </div>
                <div class="feature-pills">
                  <span class="feature-pill">5×5 自由拼装</span>
                  <span class="feature-pill">0.25s 黄金弹反</span>
                  <span class="feature-pill">300 颗粒磁吸</span>
                  <span class="feature-pill">双人磁吸合体</span>
                  <span class="feature-pill">零逼氪公平口碑</span>
                </div>
                <div style="font-size:12px;color:#cbd5e1;line-height:1.6;margin-bottom:10px;">
                  <div>当前战车涂装：<strong style="color:#fde047;">${skin.name}</strong></div>
                  <div>车库核载：<strong style="color:#67e8f9;">${stats.totalEP} / ${stats.maxEP} EP</strong> · 移速 <strong>${stats.moveSpeed.toFixed(1)} m/s</strong></div>
                  <div>累计战绩：击毁 <strong>${p.totalKills}</strong> 辆 · 完美弹反 <strong>${p.totalParries}</strong> 次</div>
                </div>
              </div>
              <div>
                <div style="font-size:12px;font-weight:800;color:#93c5fd;margin-bottom:4px;">作战编队模式</div>
                <div class="mode-switch">
                  <button class="mode-chip ${p.coopMode === 'solo' ? 'active' : ''}" data-coop="solo">单人突击</button>
                  <button class="mode-chip ${p.coopMode === 'ai_wingman' ? 'active' : ''}" data-coop="ai_wingman">AI合体僚机</button>
                  <button class="mode-chip ${p.coopMode === 'local_2p' ? 'active' : ''}" data-coop="local_2p">双人同屏</button>
                </div>
                <button class="brick-btn yellow lg" style="width:100%;" data-action="quick-play" data-stage="${nextStage.id}">
                  ▶ 立即出击 · ${nextStage.name}
                </button>
              </div>
            </div>

            <!-- Center: Live 3D Rotating Tank Turntable -->
            <div class="glass-panel home-center">
              <div style="display:flex;justify-content:space-between;width:100%;align-items:center;">
                <span class="rarity-tag" style="background:rgba(250,204,21,0.2);color:#fde047;">3D 实时全息战车展台</span>
                <button class="brick-btn sm" data-action="go-garage">${uiIcon('wrench')} 改装 5×5 底盘</button>
              </div>
              <div class="turntable-mount" id="home-turntable"></div>
              <div class="turntable-hint">${uiIcon('mouse')} 左右拖拽 360° 欣赏当前 5×5 拼装与 PBR 材质涂装</div>
            </div>

            <!-- Right: Commercial System Navigation Deck -->
            <div class="glass-panel" style="padding:16px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
              <div>
                <button class="brick-btn lg" style="width:100%;margin-bottom:12px;" data-action="go-campaign">
                  ${uiIcon('map')} 六大章节闯关战役
                </button>
                <div class="nav-deck">
                  <button class="nav-tile" data-action="go-garage">
                    <span class="nt-title">${uiIcon('wrench')} 积木车库</span>
                    <span class="nt-sub">5×5网格 · 100EP</span>
                  </button>
                  <button class="nav-tile" data-action="go-skins">
                    <span class="nt-title">${uiIcon('palette')} 涂装商店</span>
                    <span class="nt-sub">零数值PBR材质</span>
                  </button>
                  <button class="nav-tile" data-action="go-chests">
                    <span class="nt-title">${uiIcon('chest')} 宝箱与通行证</span>
                    <span class="nt-sub">4阶积木箱 · 奖励</span>
                    ${totalChests + claimablePass > 0 ? `<span class="red-dot">${totalChests + claimablePass}</span>` : ''}
                  </button>
                  <button class="nav-tile" data-action="go-ugc">
                    <span class="nt-title">${uiIcon('puzzle')} 积木工坊</span>
                    <span class="nt-sub">16×16地图分享码</span>
                  </button>
                  <button class="nav-tile" style="grid-column:span 2;" data-action="go-codex">
                    <span class="nt-title">${uiIcon('book')} 视觉图鉴与合体画廊</span>
                    <span class="nt-sub">浏览 T1-T4 进化树、3D绑骨蓝图、PV 分镜与资料片原画</span>
                  </button>
                </div>
              </div>
              <div style="border-radius:12px;overflow:hidden;border:1.5px solid rgba(250,204,21,0.35);">
                <img src="./assets/ui/coop_banner.webp" alt="双人合体" style="width:100%;height:110px;object-fit:cover;display:block;" />
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const mount = document.getElementById('home-turntable');
    if (mount) {
      this._turntable = new GarageTurntable(mount);
      this._turntable.updateTank(skin, p.garageLayout, false);
    }

    this._bindCommonNav();
    this._uiRoot.querySelectorAll<HTMLElement>('[data-coop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audioManager.playUiClick();
        const mode = btn.dataset.coop as 'solo' | 'ai_wingman' | 'local_2p';
        saveManager.profile.coopMode = mode;
        saveManager.save();
        this.showToast(
          mode === 'solo'
            ? '已切换：单人突击模式'
            : mode === 'ai_wingman'
            ? '已切换：AI 智能僚机（攒满协同自动/按E磁吸合体！）'
            : '已切换：双人同屏（1P WASD+空格，2P 方向键）',
          'gold'
        );
        this._renderHome();
      });
    });
    this._uiRoot.querySelector('[data-action="quick-play"]')?.addEventListener('click', (e) => {
      const id = (e.currentTarget as HTMLElement).dataset.stage!;
      const st = getStageById(id);
      if (st) this.launchStage(st, false);
    });
  }

  // =========================================================================
  // 2. CAMPAIGN 6 CHAPTERS × 18 STAGES
  // =========================================================================
  private _renderCampaign(): void {
    const ch = CHAPTERS[this._selectedChapter] || CHAPTERS[0];
    const chUnlocked = saveManager.isChapterUnlocked(ch.index);
    const totalStars = saveManager.getTotalStars();

    this._uiRoot.innerHTML = `
      <div class="shell-screen">
        <div class="shell-backdrop" style="background-image:url('${ch.banner}')"></div>
        ${this._renderTopBar(true, '六大章节 · 闯关战役')}
        <div class="screen-body">
          <div class="campaign-layout">
            <div class="chapter-list">
              ${CHAPTERS.map((c) => {
                const unlocked = saveManager.isChapterUnlocked(c.index);
                const cStars = c.stages.reduce(
                  (sum, s) => sum + (saveManager.profile.stageRecords[s.id]?.stars || 0),
                  0
                );
                return `
                  <div class="chapter-card ${c.index === ch.index ? 'selected' : ''} ${!unlocked ? 'locked' : ''}" data-ch="${c.index}" tabindex="0" role="button">
                    <img src="${c.banner}" alt="${c.name}" />
                    <div>
                      <div style="display:flex;align-items:center;gap:6px;">
                        <span class="rarity-tag" style="background:${c.accentColor}33;color:#fff;">${c.code}</span>
                        <strong style="font-size:15px;">${c.name}</strong>
                      </div>
                      <div style="font-size:11px;color:#94a3b8;margin-top:3px;">${c.modeLabel}</div>
                      <div style="font-size:12px;margin-top:4px;font-weight:800;color:${unlocked ? '#fde047' : '#94a3b8'};">
                        ${unlocked ? `★ ${cStars} / 9` : `${uiIcon('lock')} 需累计 ${c.unlockStarsRequired}★ (当前 ${totalStars}★)`}
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <div class="glass-panel stage-detail-pane">
              <div class="chapter-hero-header">
                <img class="ch-diorama" src="${ch.banner}" alt="${ch.name}" />
                <div>
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                    <span class="rarity-tag" style="background:${ch.accentColor};color:#fff;">${ch.code} · ${ch.modeLabel}</span>
                    ${!chUnlocked ? `<span class="rarity-tag" style="background:#ef4444;color:#fff;">需 ${ch.unlockStarsRequired}★ 解锁</span>` : ''}
                  </div>
                  <h2 style="font-size:24px;font-weight:900;margin-bottom:6px;">${ch.name}</h2>
                  <p style="font-size:13px;color:#cbd5e1;margin-bottom:8px;">${ch.subtitle}</p>
                  <div style="font-size:12px;color:#7dd3fc;">${uiIcon('gear')} 场景机关：${ch.hazardSummary}</div>
                  <div style="font-size:12px;color:#fca5a5;margin-top:4px;">${uiIcon('boss')} 关底巨型 Boss：${ch.bossName}</div>
                </div>
                <div style="text-align:center;">
                  <img class="ch-boss-thumb" src="${ch.bossPortrait}" alt="${ch.bossName}" />
                  <div style="font-size:11px;font-weight:800;color:#fca5a5;margin-top:4px;">多部位可拆解</div>
                </div>
              </div>

              <div class="stages-grid">
                ${ch.stages
                  .map((st, idx) => {
                    const rec = saveManager.profile.stageRecords[st.id];
                    const stars = rec?.stars || 0;
                    const unlocked = saveManager.isStageUnlocked(st.id);
                    const isBoss = !!st.boss;
                    return `
                      <div class="stage-card ${isBoss ? 'boss-stage' : ''}">
                        <div>
                          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                            <span class="rarity-tag" style="background:${isBoss ? '#ef4444' : '#2563eb'};color:#fff;">
                              ${isBoss ? `${uiIcon('boss')} 关底 BOSS` : `第 ${idx + 1} 关`}
                            </span>
                            <div class="star-row">
                              ${[1, 2, 3]
                                .map((n) => `<span class="${stars >= n ? 'star-on' : 'star-off'}">★</span>`)
                                .join('')}
                            </div>
                          </div>
                          <h3 style="font-size:16px;font-weight:900;margin-bottom:4px;">${st.name}</h3>
                          <p style="font-size:12px;color:#cbd5e1;line-height:1.45;margin-bottom:8px;">${st.subtitle}</p>
                          <div style="font-size:11px;font-weight:800;color:#fde047;margin-bottom:4px;">三星高分条件：</div>
                          <ul class="cond-list">
                            ${st.starConditions.map((c) => `<li>✦ ${c.label}</li>`).join('')}
                          </ul>
                        </div>
                        <div style="border-top:1px solid rgba(148,163,184,0.2);padding-top:10px;display:flex;flex-direction:column;gap:8px;">
                          <div style="display:flex;justify-content:space-between;font-size:12px;color:#93c5fd;">
                            <span>首通奖励：${uiIcon('brick')}${st.rewardCoins} ${uiIcon('gem')}${st.rewardCrystals}</span>
                            ${rec?.bestTimeSec ? `<span>最快 ${rec.bestTimeSec}s</span>` : ''}
                          </div>
                          <button
                            class="brick-btn ${isBoss ? 'yellow' : ''}"
                            style="width:100%;"
                            data-launch-stage="${st.id}"
                            ${!unlocked ? 'disabled' : ''}
                          >
                            ${unlocked ? (isBoss ? `${uiIcon('boss')} 挑战巨型 Boss` : '▶ 开始闯关') : `${uiIcon('lock')} 通关前置解锁`}
                          </button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>

              ${
                !chUnlocked
                  ? `<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-radius:12px;background:rgba(250,204,21,0.12);border:1px solid rgba(250,204,21,0.4);">
                      <span style="font-size:13px;color:#fef08a;">提示：通关前一章节或累计获得 ${ch.unlockStarsRequired}★ 即可解锁本章！想先体验本章机关？</span>
                      <button class="brick-btn yellow sm" data-preview-stage="${ch.stages[0].id}">${uiIcon('bolt')} 抢先体验本章第 1 关</button>
                    </div>`
                  : ''
              }
            </div>
          </div>
        </div>
      </div>
    `;

    this._bindCommonNav();
    this._uiRoot.querySelectorAll<HTMLElement>('[data-ch]').forEach((el) => {
      const selectCh = () => {
        audioManager.playUiClick();
        this._selectedChapter = Number(el.dataset.ch);
        this._renderCampaign();
      };
      el.addEventListener('click', selectCh);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectCh();
        }
      });
    });
    this._uiRoot.querySelectorAll<HTMLElement>('[data-launch-stage], [data-preview-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.launchStage || btn.dataset.previewStage;
        const isPreview = Boolean(btn.dataset.previewStage);
        const st = id ? getStageById(id) : undefined;
        if (st) this.launchStage(st, isPreview, isPreview);
      });
    });
  }

  // =========================================================================
  // 3. 5×5 INTERACTIVE BRICK GARAGE
  // =========================================================================
  private _mountTurntable(mount: HTMLElement): GarageTurntable {
    if (this._turntable) this._turntable.remount(mount);
    else this._turntable = new GarageTurntable(mount);
    return this._turntable;
  }

  private _renderGarage(snap = false): void {
    const p = saveManager.profile;
    const stats = evaluateGarageBuild(p.garageLayout);
    const skin = SKINS[p.equippedSkin];

    // Map 5x5 cells -> placed module index
    const cellOwner: Array<Array<number>> = Array.from({ length: GARAGE_GRID_SIZE }, () =>
      Array(GARAGE_GRID_SIZE).fill(-1)
    );
    p.garageLayout.forEach((m, idx) => {
      const def = GARAGE_MODULES[m.moduleId];
      if (!def) return;
      for (let x = m.gx; x < m.gx + def.gridW; x++) {
        for (let z = m.gz; z < m.gz + def.gridH; z++) {
          if (x >= 0 && x < GARAGE_GRID_SIZE && z >= 0 && z < GARAGE_GRID_SIZE) {
            cellOwner[x][z] = idx;
          }
        }
      }
    });

    this._uiRoot.innerHTML = `
      <div class="shell-screen">
        <div class="shell-backdrop" style="background-image:url('./assets/ui/garage_backdrop.webp')"></div>
        ${this._renderTopBar(true, '5×5 自由拼装积木车库')}
        <div class="screen-body">
          <div class="garage-layout">
            <!-- Left: Live 3D Turntable + Real-time Weight/Speed Physics Telemetry -->
            <div class="glass-panel" style="padding:14px;display:flex;flex-direction:column;justify-content:space-between;">
              <div class="turntable-mount" id="garage-turntable" style="min-height:230px;"></div>
              <div style="margin-top:10px;">
                <div class="stat-meter">
                  <div class="stat-meter-head">
                    <span>${uiIcon('bolt')} 能量核载 (EP)</span>
                    <span style="color:${stats.totalEP > stats.maxEP ? '#ef4444' : '#fde047'};">${stats.totalEP} / ${stats.maxEP}</span>
                  </div>
                  <div class="stat-meter-track">
                    <div class="stat-meter-fill" style="width:${Math.min(100, stats.totalEP)}%;background:linear-gradient(90deg,#facc15,#f97316);"></div>
                  </div>
                </div>
                <div class="stat-meter">
                  <div class="stat-meter-head">
                    <span>${uiIcon('car')} 推重比移速 (重 ${stats.totalWeight}t)</span>
                    <span style="color:#4ade80;">${stats.moveSpeed.toFixed(2)} m/s</span>
                  </div>
                  <div class="stat-meter-track">
                    <div class="stat-meter-fill" style="width:${((stats.moveSpeed - 4.5) / 5.5) * 100}%;"></div>
                  </div>
                </div>
                <div class="stat-meter">
                  <div class="stat-meter-head">
                    <span>${uiIcon('shield')} 四向反应装甲 (前/左/右/后)</span>
                    <span style="color:#38bdf8;">${stats.frontArmor}/${stats.leftArmor}/${stats.rightArmor}/${stats.rearArmor}</span>
                  </div>
                  <div class="stat-meter-track">
                    <div class="stat-meter-fill" style="width:${Math.min(100, (stats.totalArmorHP / 320) * 100)}%;background:#38bdf8;"></div>
                  </div>
                </div>
                <div style="font-size:12px;color:#cbd5e1;margin-bottom:10px;">
                  攻击加成 <strong>+${stats.atkBonus}</strong> · 攻速 <strong>+${Math.round(stats.fireRateBonus * 100)}%</strong> · 磁吸 <strong>+${stats.magnetBonus.toFixed(1)}m</strong>
                </div>
                ${
                  !stats.isValid
                    ? `<div style="font-size:12px;color:#fca5a5;margin-bottom:8px;font-weight:800;">${uiIcon('alert')} 必须至少装配 1 个核心舱与 1 个主炮塔才能出击！</div>`
                    : ''
                }
                <button class="brick-btn yellow" style="width:100%;" data-action="go-campaign" ${!stats.isValid ? 'disabled' : ''}>
                  保存蓝图 · 前往闯关 ▶
                </button>
              </div>
            </div>

            <!-- Center: 5x5 Clickable Stud Grid -->
            <div class="glass-panel garage-grid-wrap">
              <div style="text-align:center;">
                <h3 style="font-size:18px;font-weight:900;">5×5 积木凸点底盘网格</h3>
                <p style="font-size:12px;color:#93c5fd;margin-top:2px;">点击空格磁吸安装选中零件 · 点击已有零件可拆卸</p>
              </div>
              <div style="font-size:11px;font-weight:900;color:#fde047;letter-spacing:3px;">▲ 车头正向 (前装甲承伤面) ▲</div>
              <div class="stud-grid-5x5">
                ${Array.from({ length: GARAGE_GRID_SIZE * GARAGE_GRID_SIZE }, (_, i) => {
                  const gz = Math.floor(i / GARAGE_GRID_SIZE);
                  const gx = i % GARAGE_GRID_SIZE;
                  const ownerIdx = cellOwner[gx][gz];
                  if (ownerIdx >= 0) {
                    const placed = p.garageLayout[ownerIdx];
                    const def = GARAGE_MODULES[placed.moduleId];
                    const hex = '#' + def.color.toString(16).padStart(6, '0');
                    const isOrigin = placed.gx === gx && placed.gz === gz;
                    return `<div class="stud-cell occupied" data-gx="${gx}" data-gz="${gz}" data-owner="${ownerIdx}" style="background:${hex};" title="点击拆除 ${def.name}">${isOrigin ? def.name.slice(0, 4) : ''}</div>`;
                  }
                  return `<div class="stud-cell" data-gx="${gx}" data-gz="${gz}" data-owner="-1"></div>`;
                }).join('')}
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
                ${GARAGE_PRESETS.map(
                  (pr, idx) =>
                    `<button class="brick-btn slate sm" data-preset="${idx}">${uiIcon('bolt')} 预设：${pr.name}</button>`
                ).join('')}
                <button class="brick-btn red sm" data-action="clear-garage">${uiIcon('trash')} 清空底盘</button>
              </div>
            </div>

            <!-- Right: Module Palette -->
            <div class="glass-panel module-palette">
              <div style="font-size:15px;font-weight:900;margin-bottom:4px;">积木模块零件库</div>
              ${Object.values(GARAGE_MODULES)
                .map((m) => {
                  const hex = '#' + m.color.toString(16).padStart(6, '0');
                  return `
                    <div class="mod-item ${this._selectedGarageModuleId === m.id ? 'selected' : ''}" data-mod="${m.id}">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-size:13px;display:flex;align-items:center;gap:6px;">
                          <span style="width:12px;height:12px;border-radius:3px;background:${hex};display:inline-block;"></span>
                          ${m.name}
                        </strong>
                        <span class="rarity-tag">${m.gridW}×${m.gridH} · ${m.epCost} EP</span>
                      </div>
                      <div style="font-size:11px;color:#94a3b8;">${m.desc}</div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    const mount = document.getElementById('garage-turntable');
    if (mount) {
      this._mountTurntable(mount).updateTank(skin, p.garageLayout, snap);
    }

    this._bindCommonNav();
    this._uiRoot.querySelectorAll<HTMLElement>('[data-mod]').forEach((el) => {
      el.addEventListener('click', () => {
        audioManager.playUiClick();
        this._selectedGarageModuleId = el.dataset.mod!;
        this._renderGarage();
      });
    });
    this._uiRoot.querySelectorAll<HTMLElement>('[data-preset]').forEach((el) => {
      el.addEventListener('click', () => {
        const pr = GARAGE_PRESETS[Number(el.dataset.preset)];
        if (!pr) return;
        saveManager.profile.garageLayout = pr.layout.map((m) => ({ ...m }));
        saveManager.save();
        audioManager.playGarageSnap(false);
        this.showToast(`已一键套用蓝图：${pr.name}`, 'gold');
        this._renderGarage();
      });
    });
    this._uiRoot.querySelector('[data-action="clear-garage"]')?.addEventListener('click', () => {
      saveManager.profile.garageLayout = [];
      saveManager.save();
      audioManager.playGarageSnap(true);
      this._renderGarage();
    });
    this._uiRoot.querySelectorAll<HTMLElement>('.stud-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        const owner = Number(cell.dataset.owner);
        const gx = Number(cell.dataset.gx);
        const gz = Number(cell.dataset.gz);
        if (owner >= 0) {
          saveManager.profile.garageLayout.splice(owner, 1);
          saveManager.save();
          audioManager.playGarageSnap(true);
          this._renderGarage();
          return;
        }
        const check = canPlaceGarageModule(
          saveManager.profile.garageLayout,
          this._selectedGarageModuleId,
          gx,
          gz
        );
        if (!check.ok) {
          this.showToast(check.reason || '无法安装', 'red');
          return;
        }
        saveManager.profile.garageLayout.push({
          moduleId: this._selectedGarageModuleId,
          gx,
          gz,
        });
        saveManager.save();
        audioManager.playGarageSnap(false);
        this._renderGarage(true);
      });
    });
  }

  // =========================================================================
  // 4. NON-P2W LEGENDARY PBR SKIN BOUTIQUE
  // =========================================================================
  private _renderSkins(): void {
    const p = saveManager.profile;
    const previewSkin = SKINS[this._previewSkinId] || SKINS.classic;

    this._uiRoot.innerHTML = `
      <div class="shell-screen">
        <div class="shell-backdrop" style="background-image:url('./assets/ui/garage_backdrop.webp')"></div>
        ${this._renderTopBar(true, '传说 PBR 材质涂装商店')}
        <div class="screen-body">
          <div style="display:grid;grid-template-columns:360px 1fr;gap:18px;height:100%;">
            <div class="glass-panel" style="padding:16px;display:flex;flex-direction:column;justify-content:space-between;">
              <div>
                <div class="rarity-tag" style="background:rgba(34,197,94,0.22);color:#86efac;margin-bottom:8px;">✓ 零数值公平承诺 · 纯材质与击败特效外观</div>
                <h2 style="font-size:22px;font-weight:900;">${previewSkin.name}</h2>
                <p style="font-size:13px;color:#cbd5e1;margin-top:4px;">${previewSkin.tagline}</p>
              </div>
              <div class="turntable-mount" id="skin-turntable" style="min-height:260px;"></div>
              <button class="brick-btn yellow lg" style="width:100%;" data-buy-skin="${previewSkin.id}">
                ${
                  p.equippedSkin === previewSkin.id
                    ? '✓ 当前已装备'
                    : p.unlockedSkins.includes(previewSkin.id)
                    ? '立即装备此涂装'
                    : `${uiIcon('brick')} ${previewSkin.priceCoins} 解锁并装备`
                }
              </button>
            </div>

            <div class="glass-panel" style="padding:16px;overflow-y:auto;">
              <div class="cards-grid-3">
                ${Object.values(SKINS)
                  .map((s) => {
                    const owned = p.unlockedSkins.includes(s.id);
                    const eq = p.equippedSkin === s.id;
                    return `
                      <div class="skin-card ${eq ? 'equipped' : ''}" data-preview-skin="${s.id}" style="cursor:pointer;">
                        <img src="${s.preview}" alt="${s.name}" />
                        <div style="display:flex;justify-content:space-between;align-items:center;">
                          <strong style="font-size:15px;">${s.name}</strong>
                          <span class="rarity-tag">${s.rarity}</span>
                        </div>
                        <div style="font-size:12px;color:#94a3b8;min-height:32px;">${s.tagline}</div>
                        <button class="brick-btn sm ${eq ? 'green' : owned ? '' : 'yellow'}" data-buy-skin="${s.id}">
                          ${eq ? '✓ 已装备' : owned ? '点击装备' : `${uiIcon('brick')} ${s.priceCoins} 解锁`}
                        </button>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const mount = document.getElementById('skin-turntable');
    if (mount) {
      this._mountTurntable(mount).updateTank(previewSkin, p.garageLayout, true);
    }

    this._bindCommonNav();
    this._uiRoot.querySelectorAll<HTMLElement>('[data-preview-skin]').forEach((el) => {
      el.addEventListener('click', () => {
        audioManager.playUiClick();
        this._previewSkinId = el.dataset.previewSkin as SkinId;
        this._renderSkins();
      });
    });
    this._uiRoot.querySelectorAll<HTMLElement>('[data-buy-skin]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.buySkin as SkinId;
        const res = saveManager.buyOrEquipSkin(id);
        this.showToast(res.msg, res.ok ? 'gold' : 'red');
        if (res.ok) audioManager.playFanfare('levelup');
        this._previewSkinId = id;
        this._renderSkins();
      });
    });
  }

  // =========================================================================
  // 5. 4-TIER TREASURE CHESTS & SEASON BATTLE PASS
  // =========================================================================
  private _renderChestsAndPass(): void {
    const p = saveManager.profile;
    const boosts = p.crystalBoosts || { atkLv: 0, armorLv: 0, greedLv: 0 };
    const boostDefs: Array<{ key: 'atkLv' | 'armorLv' | 'greedLv'; name: string; desc: string; icon: string }> = [
      { key: 'atkLv', name: '晶体火控增幅', desc: '每级永久 +3 基础攻击力', icon: uiIcon('fire') },
      { key: 'armorLv', name: '纳米护甲镀层', desc: '每级永久 +15 装甲耐久', icon: uiIcon('shield') },
      { key: 'greedLv', name: '积木磁吸萃取', desc: '每级永久 +5% 经验转化效率', icon: uiIcon('magnet') },
    ];
    this._uiRoot.innerHTML = `
      <div class="shell-screen">
        <div class="shell-backdrop" style="background-image:url('./assets/ui/garage_backdrop.webp')"></div>
        ${this._renderTopBar(true, '四阶积木宝箱 · 晶体工坊与通行证')}
        <div class="screen-body" style="display:flex;flex-direction:column;gap:18px;">
          <div class="glass-panel" style="padding:18px;">
            <h2 style="font-size:20px;font-weight:900;margin-bottom:12px;">${uiIcon('chest')} 四阶积木补给宝箱（可开出传说涂装与海量积木币）</h2>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;">
              ${(Object.keys(CHESTS) as ChestTier[])
                .map((tier) => {
                  const c = CHESTS[tier];
                  const owned = p.chestInventory[tier] || 0;
                  return `
                    <div class="chest-card" style="border-color:${c.color}88;">
                      <img src="${c.image}" alt="${c.name}" />
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-size:15px;">${c.name}</strong>
                        <span class="rarity-tag" style="background:${c.color}33;color:#fff;">背包 ×${owned}</span>
                      </div>
                      <div style="font-size:12px;color:#cbd5e1;">
                        ${uiIcon('brick')} ${c.minCoins}~${c.maxCoins} · ${uiIcon('gem')} ${c.minCrystals}~${c.maxCrystals} · 涂装概率 ${Math.round(c.skinDropChance * 100)}%
                      </div>
                      <button class="brick-btn ${owned > 0 ? 'yellow' : ''}" data-open-chest="${tier}">
                        ${owned > 0 ? `${uiIcon('spark')} 免费开启背包宝箱` : `${uiIcon('brick')} ${c.priceCoins} 兑换开启`}
                      </button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>

          <div class="glass-panel" style="padding:18px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
              <h2 style="font-size:20px;font-weight:900;">${uiIcon('gem')} 能量水晶核心强化（永久战车科技）</h2>
              <span style="font-size:12px;color:#67e8f9;font-weight:800;">当前持有：${uiIcon('gem')} ${p.crystals} 水晶</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
              ${boostDefs
                .map((b) => {
                  const lv = boosts[b.key] || 0;
                  const cost = 15 + lv * 10;
                  const maxed = lv >= 10;
                  return `
                    <div style="padding:14px;border-radius:14px;background:rgba(15,23,42,0.85);border:1.5px solid rgba(34,211,238,0.35);display:flex;flex-direction:column;gap:8px;justify-content:space-between;">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-size:15px;">${b.icon} ${b.name}</strong>
                        <span class="rarity-tag">Lv.${lv}/10</span>
                      </div>
                      <div style="font-size:12px;color:#cbd5e1;">${b.desc}</div>
                      <button class="brick-btn sm ${maxed ? 'slate' : 'yellow'}" data-crystal-boost="${b.key}" ${maxed ? 'disabled' : ''}>
                        ${maxed ? '✓ 已满级' : `${uiIcon('gem')} ${cost} 强化升级`}
                      </button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>

          <div class="glass-panel" style="padding:18px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
              <h2 style="font-size:20px;font-weight:900;">${uiIcon('trophy')} 赛季积木通行证（当前经验：${p.battlePassXP} XP）</h2>
              <span style="font-size:12px;color:#86efac;">闯关、拿三星、开宝箱均可自动累积通行证经验</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;">
              ${BATTLE_PASS_TIERS.map((t) => {
                const reached = p.battlePassXP >= t.xpRequired;
                const claimed = p.claimedPassLevels.includes(t.level);
                return `
                  <div style="padding:12px;border-radius:14px;background:rgba(15,23,42,0.85);border:1.5px solid ${claimed ? '#22c55e' : reached ? '#facc15' : 'rgba(148,163,184,0.22)'};display:flex;flex-direction:column;gap:6px;justify-content:space-between;">
                    <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:900;">
                      <span style="color:#fde047;">Lv.${t.level}</span>
                      <span style="color:#94a3b8;">${t.xpRequired} XP</span>
                    </div>
                    <div style="font-size:13px;font-weight:800;">${t.freeLabel}</div>
                    <button class="brick-btn sm ${claimed ? 'slate' : reached ? 'yellow' : 'slate'}" data-claim-bp="${t.level}" ${!reached || claimed ? 'disabled' : ''}>
                      ${claimed ? '✓ 已领取' : reached ? '领取奖励' : '未解锁'}
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    this._bindCommonNav();
    this._uiRoot.querySelectorAll<HTMLElement>('[data-open-chest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tier = btn.dataset.openChest as ChestTier;
        const owned = saveManager.profile.chestInventory[tier] || 0;
        const res = saveManager.openChest(tier, owned <= 0);
        if (!res.ok) {
          this.showToast(res.msg || '无法开启', 'red');
          return;
        }
        audioManager.playFanfare('chest');
        this._showChestRewardPopup(tier, res.coins, res.crystals, res.skinUnlocked);
      });
    });
    this._uiRoot.querySelectorAll<HTMLElement>('[data-claim-bp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lv = Number(btn.dataset.claimBp);
        const res = saveManager.claimBattlePassTier(lv);
        this.showToast(res.msg, res.ok ? 'gold' : 'red');
        if (res.ok) audioManager.playFanfare('chest');
        this._renderChestsAndPass();
      });
    });
    this._uiRoot.querySelectorAll<HTMLElement>('[data-crystal-boost]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.crystalBoost as 'atkLv' | 'armorLv' | 'greedLv';
        const res = saveManager.buyCrystalBoost(kind);
        this.showToast(res.msg, res.ok ? 'gold' : 'red');
        if (res.ok) audioManager.playFanfare('levelup');
        this._renderChestsAndPass();
      });
    });
  }

  private _showChestRewardPopup(
    tier: ChestTier,
    coins: number,
    crystals: number,
    skinUnlocked: SkinId | null
  ): void {
    const c = CHESTS[tier];
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="glass-panel" style="padding:28px;max-width:440px;width:92%;text-align:center;border-color:${c.color};">
        <div class="rarity-tag" style="background:${c.color};color:#fff;margin-bottom:10px;">${uiIcon('spark')} 宝箱彩虹爆发 ${uiIcon('spark')}</div>
        <img src="${c.image}" alt="${c.name}" style="width:190px;height:160px;object-fit:contain;margin:6px auto;display:block;filter:drop-shadow(0 0 24px ${c.color});" />
        <h2 style="font-size:24px;font-weight:900;margin:8px 0;">${c.name} 开启成功！</h2>
        <div style="display:flex;justify-content:center;gap:14px;margin:14px 0;font-size:18px;font-weight:900;">
          <span style="color:#fde047;">${uiIcon('brick')} +${coins} 积木币</span>
          <span style="color:#67e8f9;">${uiIcon('gem')} +${crystals} 水晶</span>
        </div>
        ${
          skinUnlocked
            ? `<div style="padding:10px;border-radius:12px;background:rgba(250,204,21,0.18);border:1.5px solid #facc15;margin-bottom:14px;">
                <div style="font-size:12px;color:#fde047;font-weight:900;">${uiIcon('trophy')} 欧皇降临！额外开出限定涂装：</div>
                <strong style="font-size:16px;">${SKINS[skinUnlocked].name}</strong>
              </div>`
            : ''
        }
        <button class="brick-btn yellow lg" style="width:100%;" id="chest-ok-btn">收下奖励</button>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('#chest-ok-btn')?.addEventListener('click', () => {
      modal.remove();
      this._renderChestsAndPass();
    });
  }

  // =========================================================================
  // 6. UGC BRICK WORKSHOP (16×16 MAP EDITOR + RLE/CRC-8 BSQ1- SHARE CODES)
  // =========================================================================
  private _renderUgcWorkshop(): void {
    const shareCode = UGCWorkshopSerializer.encodeShareCode(this._ugcMap);
    const themeLabels = ['玩具房', '荒漠峡谷', '熔岩熔炉', '星际甲板', '深海亚特兰蒂斯', '恐龙机甲'];

    this._uiRoot.innerHTML = `
      <div class="shell-screen">
        <div class="shell-backdrop" style="background-image:url('./assets/chapters/ch1_toyroom.webp')"></div>
        ${this._renderTopBar(true, '积木工坊 · UGC 关卡编辑器')}
        <div class="screen-body">
          <div class="ugc-layout">
            <div class="glass-panel" style="padding:16px;display:flex;flex-direction:column;align-items:center;gap:12px;">
              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
                ${UGC_BRUSHES.map(
                  (b) => `
                    <button class="brick-btn sm ${this._ugcBrush === b.id ? 'yellow' : 'slate'}" data-brush="${b.id}">
                      ${b.icon} ${b.name}
                    </button>
                  `
                ).join('')}
              </div>
              <div class="ugc-grid-16" id="ugc-grid">
                ${Array.from({ length: 256 }, (_, idx) => {
                  const tile = this._ugcMap.tiles[idx] as UGCTileID;
                  const br = UGC_BRUSHES.find((b) => b.id === tile) || UGC_BRUSHES[0];
                  return `<div class="ugc-cell" data-idx="${idx}" tabindex="0" role="button" aria-label="地图格 ${idx + 1}" style="background:${br.color};">${tile === 0 ? '' : br.icon}</div>`;
                }).join('')}
              </div>
              <div style="font-size:12px;color:#93c5fd;">点击或拖动网格像搭积木一样布置 16×16 关卡，支持 0 后端成本 RLE+CRC8 分享码！</div>
            </div>

            <div class="glass-panel" style="padding:16px;display:flex;flex-direction:column;gap:12px;">
              <div>
                <div style="font-size:12px;font-weight:800;color:#93c5fd;margin-bottom:6px;">选择地图主题</div>
                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
                  ${themeLabels
                    .map(
                      (lb, idx) =>
                        `<button class="mode-chip ${this._ugcMap.themeIndex === idx ? 'active' : ''}" data-ugc-theme="${idx}">${lb}</button>`
                    )
                    .join('')}
                </div>
              </div>
              <div>
                <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;margin-bottom:4px;">
                  <span>敌军波次数量</span>
                  <span style="color:#fde047;">${this._ugcMap.waveCount} 波</span>
                </div>
                <input type="range" min="1" max="15" value="${this._ugcMap.waveCount}" id="ugc-waves-slider" style="width:100%;" />
              </div>
              <div style="display:grid;grid-template-columns:1fr auto;gap:8px;">
                <button class="brick-btn yellow lg" id="ugc-play-btn">▶ 立即 3D 试玩此地图</button>
                <button class="brick-btn green" id="ugc-save-draft-btn">${uiIcon('save')} 保存草稿</button>
              </div>

              <div style="border-top:1px solid rgba(148,163,184,0.2);padding-top:10px;">
                <div style="font-size:12px;font-weight:800;color:#fde047;margin-bottom:6px;">分享码 (BSQ1- RLE+CRC8)</div>
                <input class="code-input" id="ugc-code-box" value="${shareCode}" />
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">
                  <button class="brick-btn sm" id="ugc-copy-btn">${uiIcon('copy')} 复制分享码</button>
                  <button class="brick-btn purple sm" id="ugc-import-btn">${uiIcon('download')} 导入解析码</button>
                </div>
              </div>

              ${
                saveManager.profile.savedUgcCodes.length > 0
                  ? `<div style="border-top:1px solid rgba(148,163,184,0.2);padding-top:10px;">
                      <div style="font-size:12px;font-weight:800;color:#7dd3fc;margin-bottom:6px;">${uiIcon('folder')} 我的本地草稿库 (${saveManager.profile.savedUgcCodes.length})</div>
                      <div style="display:flex;flex-direction:column;gap:6px;max-height:130px;overflow-y:auto;">
                        ${saveManager.profile.savedUgcCodes
                          .map(
                            (d, idx) => `
                              <div style="padding:7px 9px;border-radius:9px;background:rgba(15,23,42,0.8);border:1px solid rgba(148,163,184,0.25);display:flex;justify-content:space-between;align-items:center;gap:6px;">
                                <span style="font-size:12px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${d.name}</span>
                                <div style="display:flex;gap:4px;flex-shrink:0;">
                                  <button class="brick-btn sm" data-load-draft="${idx}">载入</button>
                                  <button class="brick-btn red sm" data-del-draft="${idx}">删</button>
                                </div>
                              </div>
                            `
                          )
                          .join('')}
                      </div>
                    </div>`
                  : ''
              }

              <div style="border-top:1px solid rgba(148,163,184,0.2);padding-top:10px;">
                <div style="font-size:12px;font-weight:800;color:#86efac;margin-bottom:8px;">${uiIcon('star')} 官方每周精选神图</div>
                <div style="display:flex;flex-direction:column;gap:8px;">
                  ${FEATURED_UGC_MAPS.map(
                    (fm, idx) => `
                      <div style="padding:9px 10px;border-radius:10px;background:rgba(15,23,42,0.8);border:1px solid rgba(148,163,184,0.25);display:flex;justify-content:space-between;align-items:center;">
                        <div>
                          <div style="font-size:13px;font-weight:800;">${fm.name}</div>
                          <div style="font-size:11px;color:#94a3b8;">${fm.author} · ${fm.tag}</div>
                        </div>
                        <button class="brick-btn green sm" data-featured-ugc="${idx}">载入</button>
                      </div>
                    `
                  ).join('')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this._bindCommonNav();
    this._uiRoot.querySelectorAll<HTMLElement>('[data-brush]').forEach((b) => {
      b.addEventListener('click', () => {
        audioManager.playUiClick();
        this._ugcBrush = Number(b.dataset.brush) as UGCTileID;
        this._renderUgcWorkshop();
      });
    });
    this._uiRoot.querySelectorAll<HTMLElement>('[data-ugc-theme]').forEach((b) => {
      b.addEventListener('click', () => {
        this._ugcMap.themeIndex = Number(b.dataset.ugcTheme) % UGC_THEMES.length;
        this._renderUgcWorkshop();
      });
    });
    const slider = document.getElementById('ugc-waves-slider') as HTMLInputElement | null;
    slider?.addEventListener('input', () => {
      this._ugcMap.waveCount = Number(slider.value);
      this._renderUgcWorkshop();
    });

    // Paint drag on 16x16 grid (supports mouse, touch elementFromPoint, and keyboard Enter/Space)
    if (this._ugcPointerUpHandler) {
      window.removeEventListener('pointerup', this._ugcPointerUpHandler);
      window.removeEventListener('pointercancel', this._ugcPointerUpHandler);
    }
    let painting = false;
    const gridEl = document.getElementById('ugc-grid');
    const paintCell = (cell: HTMLElement) => {
      const idx = Number(cell.dataset.idx);
      if (Number.isNaN(idx)) return;
      this._ugcMap.tiles[idx] = this._ugcBrush;
      const br = UGC_BRUSHES.find((b) => b.id === this._ugcBrush) || UGC_BRUSHES[0];
      cell.style.background = br.color;
      cell.textContent = this._ugcBrush === 0 ? '' : br.icon;
      const codeBox = document.getElementById('ugc-code-box') as HTMLInputElement | null;
      if (codeBox) codeBox.value = UGCWorkshopSerializer.encodeShareCode(this._ugcMap);
    };
    gridEl?.addEventListener('pointerdown', (e) => {
      const cell = (e.target as HTMLElement).closest('.ugc-cell') as HTMLElement | null;
      if (!cell) return;
      painting = true;
      audioManager.playGarageSnap(this._ugcBrush === 0);
      paintCell(cell);
    });
    gridEl?.addEventListener('pointermove', (e) => {
      if (!painting) return;
      const hit = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const cell = hit?.closest('.ugc-cell') as HTMLElement | null;
      if (cell) paintCell(cell);
    });
    gridEl?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const cell = (e.target as HTMLElement).closest('.ugc-cell') as HTMLElement | null;
      if (!cell) return;
      e.preventDefault();
      audioManager.playGarageSnap(this._ugcBrush === 0);
      paintCell(cell);
    });
    this._ugcPointerUpHandler = () => {
      painting = false;
    };
    window.addEventListener('pointerup', this._ugcPointerUpHandler);
    window.addEventListener('pointercancel', this._ugcPointerUpHandler);

    document.getElementById('ugc-save-draft-btn')?.addEventListener('click', () => {
      const code = UGCWorkshopSerializer.encodeShareCode(this._ugcMap);
      saveManager.saveUgcDraft(`${this._ugcName} (${this._ugcMap.waveCount}波)`, code);
      audioManager.playGarageSnap(false);
      this.showToast('地图草稿已保存到本地草稿库！', 'green');
      this._renderUgcWorkshop();
    });
    this._uiRoot.querySelectorAll<HTMLElement>('[data-load-draft]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const draft = saveManager.profile.savedUgcCodes[Number(btn.dataset.loadDraft)];
        const decoded = draft ? UGCWorkshopSerializer.decodeShareCode(draft.code) : null;
        if (decoded) {
          this._ugcMap = decoded;
          this._ugcName = draft.name;
          this.showToast(`已载入草稿「${draft.name}」`, 'gold');
          this._renderUgcWorkshop();
        }
      });
    });
    this._uiRoot.querySelectorAll<HTMLElement>('[data-del-draft]').forEach((btn) => {
      btn.addEventListener('click', () => {
        saveManager.deleteUgcDraft(Number(btn.dataset.delDraft));
        this._renderUgcWorkshop();
      });
    });

    document.getElementById('ugc-copy-btn')?.addEventListener('click', async () => {
      const code = UGCWorkshopSerializer.encodeShareCode(this._ugcMap);
      await platformBridge.copyText(code);
      this.showToast('分享码已复制到剪贴板！可直接发给好友挑战', 'gold');
    });
    document.getElementById('ugc-import-btn')?.addEventListener('click', () => {
      const box = document.getElementById('ugc-code-box') as HTMLInputElement | null;
      const decoded = box ? UGCWorkshopSerializer.decodeShareCode(box.value) : null;
      if (!decoded) {
        this.showToast('分享码格式错误或 CRC-8 校验失败', 'red');
        return;
      }
      this._ugcMap = decoded;
      audioManager.playFanfare('levelup');
      this.showToast('地图分享码导入成功！', 'green');
      this._renderUgcWorkshop();
    });
    this._uiRoot.querySelectorAll<HTMLElement>('[data-featured-ugc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fm = FEATURED_UGC_MAPS[Number(btn.dataset.featuredUgc)];
        const decoded = fm ? UGCWorkshopSerializer.decodeShareCode(fm.code) : null;
        if (decoded) {
          this._ugcMap = decoded;
          this._ugcName = fm.name;
          audioManager.playGarageSnap(false);
          this.showToast(`已载入精选地图「${fm.name}」`, 'gold');
          this._renderUgcWorkshop();
        }
      });
    });
    document.getElementById('ugc-play-btn')?.addEventListener('click', () => {
      const stage = UGCWorkshopSerializer.ugcMapToStageDef(this._ugcMap, this._ugcName);
      this.launchStage(stage, true);
    });
  }

  // =========================================================================
  // 7. STUDIO ART CODEX & REUSED CONTEXT SHOWCASE
  // =========================================================================
  private _renderCodex(): void {
    const gallery = [
      { title: '主角战车 T1→T4 四阶进化图鉴', img: './assets/skins/evolution_tree.webp', desc: '局内随等级与觉醒超武自动显现重装肩炮与黄金王冠形态。' },
      { title: '双人同屏 · 磁吸合体巨坦', img: './assets/ui/coop_banner.webp', desc: '支持单人、AI 智能僚机与本地双人同屏：攒满协同能量后 1P 蓝黄车与 2P 红白车金色电弧合体，18秒双炮齐射清屏。' },
      { title: '3D 刚性绑骨与骨骼挂点蓝图', img: './assets/codex/rig_blueprint.webp', desc: '100% 刚性权重规范，完整覆盖双管主角车、指挥官小人与六足蜘蛛 Boss 骨架。' },
      { title: '商业 VFX 物理崩解序列帧图集', img: './assets/vfx/vfx_atlas.webp', desc: '包含 4 阶段积木爆裂、六边盾黄金弹反冲击波、棱镜激光与磁吸龙卷风。' },
      { title: '15 秒电影级宣传 PV 四格关键帧', img: './assets/codex/pv_storyboard.webp', desc: '磁吸秒拼 → 漂移开盾弹反 → 0.2× 子弹时间轰碎Boss → 登顶胜利。' },
      { title: 'S1/S2《深海与机甲觉醒》6 镜 CG 分镜', img: './assets/codex/season_cg.webp', desc: '涵盖亚特兰蒂斯鱼雷战车与霸王龙机甲 Boss 终极对决关键帧。' },
    ];

    this._uiRoot.innerHTML = `
      <div class="shell-screen">
        <div class="shell-backdrop" style="background-image:url('./assets/cover_hero.jpg')"></div>
        ${this._renderTopBar(true, '商业设计图鉴 · 原画档案馆')}
        <div class="screen-body">
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:16px;">
            ${gallery
              .map(
                (g) => `
                  <div class="glass-panel" style="padding:14px;display:flex;flex-direction:column;gap:8px;">
                    <img src="${g.img}" alt="${g.title}" style="width:100%;height:200px;object-fit:cover;border-radius:12px;" />
                    <strong style="font-size:16px;color:#fde047;">${g.title}</strong>
                    <p style="font-size:12px;color:#cbd5e1;line-height:1.5;">${g.desc}</p>
                  </div>
                `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
    this._bindCommonNav();
  }

  // =========================================================================
  // 8. LAUNCH 3D BATTLE & COMMERCIAL HUD
  // =========================================================================
  public launchStage(stage: StageDef, isUgc: boolean, isPractice = false): void {
    const p = saveManager.profile;
    const stats = evaluateGarageBuild(p.garageLayout);
    if (!stats.isValid) {
      this.showToast('请先在积木车库装配至少 1 个核心舱和 1 个主炮塔！', 'red');
      this.navigate('garage');
      return;
    }

    audioManager.unlock();
    this._cleanupViews();
    this._screen = 'battle';
    this._currentStage = stage;
    this._currentStageIsUgc = isUgc;
    this._isPracticeRun = isPractice;
    this._lastBattleResult = null;
    this._doubledClaimed = false;
    this._creditedTotals = null;
    this._adBusy = false;

    const skin = SKINS[p.equippedSkin];
    const isFirstClear = !isUgc && !(p.stageRecords[stage.id]?.clears > 0);

    // Build Battle HUD container
    this._hudRoot = document.createElement('div');
    this._hudRoot.className = 'battle-hud';
    this._uiRoot.appendChild(this._hudRoot);

    this._modalRoot = document.createElement('div');
    this._uiRoot.appendChild(this._modalRoot);

    this._bossCutinRoot = document.createElement('div');
    this._uiRoot.appendChild(this._bossCutinRoot);

    this._renderBattleHudSkeleton(stage);

    this._battle = new BattleEngine({
      container: this._viewportRoot,
      damageLayer: this._damageLayer,
      vignetteEl: this._vignetteEl,
      stage,
      skin,
      buildStats: stats,
      garageLayout: p.garageLayout,
      coopMode: p.coopMode,
      autoFire: p.settings.autoFire,
      highGraphics: p.settings.highGraphics,
      screenShake: p.settings.screenShake,
      isFirstClear,
      isUgc,
      crystalBoosts: p.crystalBoosts,
      callbacks: {
        onHudUpdate: (snap) => this._updateBattleHud(snap),
        onLevelUpOffer: (offers, lv) => {
          platformBridge.notifyGameplayStop();
          this._showRogueLevelUpModal(offers, lv);
        },
        onBossIntro: (boss) => this._showBossCutIn(boss),
        onEvolutionAwakened: (title, desc, icon) => {
          platformBridge.notifyHappytime();
          this._showEvolutionBanner(title, desc, icon);
        },
        onToast: (msg, tone) => this.showToast(msg, tone),
        onPauseToggle: (paused) => {
          if (!this._battle || this._battle.levelUpPending) return;
          if (paused) {
            this._battle.togglePause(true);
            this._showPauseModal();
          } else {
            if (this._modalRoot) this._modalRoot.innerHTML = '';
            this._battle.togglePause(false);
            document.getElementById('hud-pause-btn')?.focus();
          }
        },
        onBattleEnd: (res) => {
          platformBridge.notifyGameplayStop();
          if (res.victory) platformBridge.notifyHappytime();
          this._showBattleSettlement(res);
        },
      },
    });
    platformBridge.notifyGameplayStart();
  }

  private _renderBattleHudSkeleton(stage: StageDef): void {
    if (!this._hudRoot) return;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this._hudRoot.innerHTML = `
      <div class="hud-top">
        <!-- Left: Hero HP / Armor / XP / Weapons -->
        <div class="hud-card">
          <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:900;margin-bottom:4px;">
            <span id="hud-lv" style="color:#fde047;">Lv.1 积木战车</span>
            <span id="hud-hp-txt">220 / 220</span>
          </div>
          <div class="seg-bar"><div class="seg-bar-fill hp" id="hud-hp-bar" style="width:100%"></div></div>
          <div style="display:flex;align-items:center;gap:6px;margin-top:5px;" id="hud-armor-row">
            <span style="font-size:10px;color:#7dd3fc;font-weight:800;">装甲</span>
            <div class="seg-bar" style="flex:1;height:8px;"><div class="seg-bar-fill armor" id="hud-armor-bar" style="width:100%"></div></div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;margin-top:5px;">
            <span style="font-size:10px;color:#fde047;font-weight:800;">经验</span>
            <div class="seg-bar" style="flex:1;height:8px;"><div class="seg-bar-fill xp" id="hud-xp-bar" style="width:0%"></div></div>
          </div>
          <div class="weapon-dock" id="hud-weapons"></div>
        </div>

        <!-- Center: Wave, Base Core, Boss Multi-Part Bar -->
        <div class="hud-center-col">
          <div class="wave-pill">
            <span style="color:#7dd3fc;">${stage.name}</span>
            <span id="hud-wave">波次 1/${stage.waves.length}</span>
            <span id="hud-time">00:00</span>
            <span id="hud-combo" style="color:#fde047;">0 连击</span>
          </div>
          <div id="hud-base-wrap" class="hud-card" style="width:min(320px,100%);display:${stage.hasBaseCore ? 'block' : 'none'};padding:7px 12px;">
            <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:900;margin-bottom:3px;">
              <span style="color:#67e8f9;">${uiIcon('gem')} 基地核心耐久</span>
              <span id="hud-base-txt">500 / 500</span>
            </div>
            <div class="seg-bar" style="height:10px;"><div class="seg-bar-fill base" id="hud-base-bar" style="width:100%"></div></div>
          </div>
          <div id="hud-boss-wrap" class="boss-bar-wrap" style="display:none;"></div>
        </div>

        <!-- Right: 3-Star Live Tracker & Controls -->
        <div class="hud-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span style="font-size:12px;font-weight:900;color:#fde047;">★ 三星实时进度</span>
            <div style="display:flex;gap:5px;">
              <button class="brick-btn slate sm" style="padding:4px 8px;font-size:11px;" id="hud-autofire-btn">
                ${saveManager.profile.settings.autoFire ? '自动开火:开' : '自动开火:关'}
              </button>
              <button class="brick-btn slate sm" style="padding:4px 9px;font-size:11px;" id="hud-pause-btn">⏸</button>
            </div>
          </div>
          <div id="hud-stars-live" style="display:flex;flex-direction:column;gap:3px;font-size:11px;"></div>
          <div id="hud-stats-mini" style="margin-top:6px;padding-top:5px;border-top:1px solid rgba(148,163,184,0.2);font-size:11px;color:#93c5fd;display:flex;justify-content:space-between;"></div>
        </div>
      </div>

      <div class="hud-bottom">
        <div style="display:flex;align-items:flex-end;gap:12px;">
          ${
            isTouch
              ? `<div class="vstick-zone hud-interactive" id="vstick-move"><div class="vstick-knob" id="vstick-move-knob"></div></div>`
              : `<div class="hud-card" style="font-size:11px;color:#cbd5e1;line-height:1.5;">
                  <div><strong>WASD</strong> 移动漂移 · <strong>鼠标</strong> 12°智能辅瞄</div>
                  <div><strong>空格 / 右键</strong> 黄金0.25s六边盾弹反 · <strong>E</strong> 双人合体 · <strong>ESC</strong> 暂停</div>
                </div>`
          }
        </div>
        <div class="action-pad">
          ${
            isTouch
              ? `<button class="fire-btn" id="hud-fire-btn" style="display:${saveManager.profile.settings.autoFire ? 'none' : 'flex'};">
                  <span style="font-size:18px;">${uiIcon('fire')}</span>
                  <span>开火</span>
                </button>`
              : ''
          }
          <button class="combine-btn" id="hud-combine-btn" style="display:${saveManager.profile.coopMode === 'solo' ? 'none' : 'flex'};">
            <span style="font-size:16px;">${uiIcon('bolt')}</span>
            <span id="hud-combine-txt">0%</span>
          </button>
          <button class="parry-btn" id="hud-parry-btn">
            <span style="font-size:20px;">${uiIcon('shield')}</span>
            <span id="hud-parry-txt">弹反盾</span>
          </button>
        </div>
      </div>
    `;

    const parryBtnEl = document.getElementById('hud-parry-btn');
    parryBtnEl?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this._battle?.triggerHexShield();
    });
    document.getElementById('hud-combine-btn')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this._battle?.triggerCoopCombine();
    });
    document.getElementById('hud-pause-btn')?.addEventListener('click', () => {
      if (!this._battle || this._battle.levelUpPending) return;
      this._battle.togglePause();
      if (this._battle.paused) this._showPauseModal();
    });
    document.getElementById('hud-autofire-btn')?.addEventListener('click', (e) => {
      const next = !saveManager.profile.settings.autoFire;
      saveManager.profile.settings.autoFire = next;
      saveManager.save();
      this._battle?.setAutoFire(next);
      (e.currentTarget as HTMLElement).textContent = next ? '自动开火:开' : '自动开火:关';
      const fireBtn = document.getElementById('hud-fire-btn');
      if (fireBtn) fireBtn.style.display = next ? 'none' : 'flex';
    });

    // Touch virtual joystick & manual fire button bindings
    if (isTouch) {
      const zone = document.getElementById('vstick-move');
      const knob = document.getElementById('vstick-move-knob');
      let moveX = 0;
      let moveY = 0;
      let manualFiring = false;
      const pushTouch = () => {
        const aimX = manualFiring ? (Math.hypot(moveX, moveY) > 0.12 ? moveX : 0.01) : 0;
        const aimY = manualFiring ? (Math.hypot(moveX, moveY) > 0.12 ? moveY : -1) : 0;
        this._battle?.setTouchInput(moveX, moveY, aimX, aimY);
      };

      const fireBtn = document.getElementById('hud-fire-btn');
      if (fireBtn) {
        let firePid: number | null = null;
        fireBtn.addEventListener('pointerdown', (e) => {
          if (firePid !== null) return;
          e.preventDefault();
          firePid = e.pointerId;
          fireBtn.setPointerCapture(e.pointerId);
          manualFiring = true;
          pushTouch();
        });
        const stopFire = (e: PointerEvent) => {
          if (firePid !== e.pointerId) return;
          firePid = null;
          manualFiring = false;
          pushTouch();
        };
        fireBtn.addEventListener('pointerup', stopFire);
        fireBtn.addEventListener('pointercancel', stopFire);
        fireBtn.addEventListener('lostpointercapture', stopFire);
      }

      if (zone && knob) {
        let activeId: number | null = null;
        const maxR = 38;
        const updateStick = (clientX: number, clientY: number) => {
          const rect = zone.getBoundingClientRect();
          const dx = clientX - (rect.left + rect.width / 2);
          const dy = clientY - (rect.top + rect.height / 2);
          const d = Math.hypot(dx, dy);
          const cl = Math.min(maxR, d);
          const nx = d > 1 ? (dx / d) * cl : 0;
          const ny = d > 1 ? (dy / d) * cl : 0;
          knob.style.transform = `translate(${nx}px, ${ny}px)`;
          moveX = nx / maxR;
          moveY = ny / maxR;
          pushTouch();
        };
        zone.addEventListener('pointerdown', (e) => {
          if (activeId !== null) return; // Ignore second finger
          activeId = e.pointerId;
          zone.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        });
        zone.addEventListener('pointermove', (e) => {
          if (activeId !== e.pointerId) return;
          updateStick(e.clientX, e.clientY);
        });
        const release = (e: PointerEvent) => {
          if (activeId !== e.pointerId) return;
          activeId = null;
          knob.style.transform = 'translate(0,0)';
          moveX = 0;
          moveY = 0;
          pushTouch();
        };
        zone.addEventListener('pointerup', release);
        zone.addEventListener('pointercancel', release);
        zone.addEventListener('lostpointercapture', release);
      }
    }
  }

  private _updateBattleHud(snap: BattleHudSnapshot): void {
    const byId = (id: string) => document.getElementById(id);
    const lvEl = byId('hud-lv');
    if (lvEl) lvEl.textContent = `Lv.${snap.level} 积木战车`;
    const hpTxt = byId('hud-hp-txt');
    if (hpTxt) hpTxt.textContent = `${snap.heroHp} / ${snap.heroMaxHp}`;
    const hpBar = byId('hud-hp-bar');
    if (hpBar) {
      const pct = Math.max(0, Math.min(100, (snap.heroHp / snap.heroMaxHp) * 100));
      hpBar.style.width = `${pct}%`;
      hpBar.className = `seg-bar-fill ${pct < 28 ? 'hp-low' : 'hp'}`;
    }

    const armorRow = byId('hud-armor-row');
    const armorBar = byId('hud-armor-bar');
    if (armorRow && armorBar) {
      armorRow.style.display = snap.heroArmorMax > 0 ? 'flex' : 'none';
      armorBar.style.width = `${snap.heroArmorMax > 0 ? (snap.heroArmorTotal / snap.heroArmorMax) * 100 : 0}%`;
    }

    const xpBar = byId('hud-xp-bar');
    if (xpBar) xpBar.style.width = `${Math.min(100, (snap.xp / Math.max(1, snap.xpNeeded)) * 100)}%`;

    const wDock = byId('hud-weapons');
    const weaponsSig = snap.weapons.map((w) => `${w.id}:${w.level}:${w.evolved}`).join(',');
    if (wDock && weaponsSig !== this._lastWeaponsSig) {
      this._lastWeaponsSig = weaponsSig;
      wDock.innerHTML = snap.weapons
        .map(
          (w) => `
            <div class="weapon-slot ${w.evolved ? 'evolved' : ''}" title="${w.name} Lv.${w.level}">
              <img src="${w.icon}" alt="${w.name}" />
              <span>${w.evolved ? '★' : `L${w.level}`}</span>
            </div>
          `
        )
        .join('');
    }

    const waveEl = byId('hud-wave');
    if (waveEl) waveEl.textContent = `波次 ${snap.wave}/${snap.maxWaves} · 敌 ${snap.enemiesRemaining}`;
    const timeEl = byId('hud-time');
    if (timeEl) {
      const mm = String(Math.floor(snap.elapsedSec / 60)).padStart(2, '0');
      const ss = String(snap.elapsedSec % 60).padStart(2, '0');
      timeEl.textContent = `${mm}:${ss}`;
    }
    const comboEl = byId('hud-combo');
    if (comboEl) comboEl.textContent = `${snap.combo} 连击 (+${Math.min(75, Math.round(snap.combo * 1.5))}%)`;

    if (snap.hasBaseCore) {
      const bt = byId('hud-base-txt');
      const bb = byId('hud-base-bar');
      if (bt) bt.textContent = `${snap.baseHp} / ${snap.baseMaxHp} (${Math.round((snap.baseHp / snap.baseMaxHp) * 100)}%)`;
      if (bb) bb.style.width = `${Math.max(0, (snap.baseHp / snap.baseMaxHp) * 100)}%`;
    }

    // Multi-part Boss HUD (diffed so DOM is only rebuilt when values change)
    const bossWrap = byId('hud-boss-wrap');
    if (bossWrap) {
      if (snap.boss) {
        const b = snap.boss;
        const bossSig = `${b.name}|${b.hp}|${b.paralyzed}|${b.shielded}|${b.phase}|${b.parts.map((p) => `${p.destroyed}:${p.hp}`).join(',')}`;
        if (bossSig !== this._lastBossSig) {
          this._lastBossSig = bossSig;
          bossWrap.style.display = 'block';
          bossWrap.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <strong style="font-size:14px;color:#fca5a5;">
                ${uiIcon('boss')} ${b.name} ${b.paralyzed ? `${uiIcon('bolt')} 瘫痪(2.5×暴击!)` : b.shielded ? `${uiIcon('shield')} 护盾中(打炮塔!)` : b.phase === 2 ? `${uiIcon('fire')} 狂暴P2` : ''}
              </strong>
              <span style="font-size:12px;font-weight:900;">${b.hp} / ${b.maxHp}</span>
            </div>
            <div class="seg-bar" style="height:12px;">
              <div class="seg-bar-fill boss" style="width:${Math.max(0, (b.hp / b.maxHp) * 100)}%"></div>
            </div>
            <div class="boss-parts-row">
              ${b.parts
                .map(
                  (pt) =>
                    `<span class="boss-part-chip ${pt.destroyed ? 'broken' : ''}">${pt.name} ${pt.destroyed ? '已碎' : `${Math.ceil((pt.hp / pt.maxHp) * 100)}%`}</span>`
                )
                .join('')}
            </div>
          `;
        }
      } else if (this._lastBossSig !== '') {
        this._lastBossSig = '';
        bossWrap.style.display = 'none';
      }
    }

    // 3-Star Live Checklist
    const starsLive = byId('hud-stars-live');
    const starsSig = snap.starLive.map((s) => (s.met ? '1' : '0')).join('');
    if (starsLive && starsSig !== this._lastStarsSig) {
      this._lastStarsSig = starsSig;
      starsLive.innerHTML = snap.starLive
        .map(
          (s) =>
            `<div style="color:${s.met ? '#86efac' : '#94a3b8'};">${s.met ? '★' : '☆'} ${s.label}</div>`
        )
        .join('');
    }
    const statsMini = byId('hud-stats-mini');
    const miniSig = `${snap.kills}:${snap.parries}:${snap.bricksCollected}`;
    if (statsMini && miniSig !== this._lastMiniSig) {
      this._lastMiniSig = miniSig;
      statsMini.innerHTML = `<span>${uiIcon('spark')} 击毁 ${snap.kills}</span><span>${uiIcon('bolt')} 弹反 ${snap.parries}</span><span>${uiIcon('brick')} ${snap.bricksCollected}</span>`;
    }

    // Parry Button & Co-op Combine Button
    const parryBtn = byId('hud-parry-btn');
    const parryTxt = byId('hud-parry-txt');
    if (parryBtn && parryTxt) {
      parryBtn.classList.toggle('parry-gold', snap.shieldParryWindow);
      parryTxt.textContent = snap.shieldParryWindow
        ? '黄金弹反!'
        : snap.shieldActive
        ? '护盾展开'
        : snap.shieldCooldownSec > 0
        ? `${snap.shieldCooldownSec}s`
        : '弹反盾';
      (parryBtn as HTMLButtonElement).style.opacity =
        snap.shieldCooldownSec > 0 && !snap.shieldActive ? '0.6' : '1';
    }

    const combBtn = byId('hud-combine-btn');
    const combTxt = byId('hud-combine-txt');
    if (combBtn && combTxt && snap.combinerState !== 'none') {
      const ready = snap.synergyEnergy >= 100 && snap.combinerState === 'separated';
      combBtn.classList.toggle('ready', ready);
      combTxt.textContent =
        snap.combinerState === 'combined'
          ? `合体 ${snap.combinerRemainSec}s`
          : ready
          ? '按E合体!'
          : `${snap.synergyEnergy}%`;
    }
  }

  private _showBossCutIn(boss: BossBlueprint): void {
    if (!this._bossCutinRoot) return;
    const tok = ++this._bannerToken;
    this._bossCutinRoot.innerHTML = `
      <div class="boss-cutin">
        <img src="${boss.portrait}" alt="${boss.name}" />
        <div>
          <div style="font-size:12px;font-weight:900;color:#fde047;letter-spacing:1.5px;">${uiIcon('alert')} WARNING · 巨型可破坏积木 BOSS 降临</div>
          <div style="font-size:22px;font-weight:900;color:#fff;margin:2px 0;">${boss.name}</div>
          <div style="font-size:12px;color:#fecaca;">战术提示：${boss.tacticHint}</div>
        </div>
      </div>
    `;
    setTimeout(() => {
      if (this._bossCutinRoot && this._bannerToken === tok) this._bossCutinRoot.innerHTML = '';
    }, 3600);
  }

  private _showEvolutionBanner(title: string, desc: string, icon: string): void {
    if (!this._bossCutinRoot) return;
    const tok = ++this._bannerToken;
    this._bossCutinRoot.innerHTML = `
      <div class="boss-cutin" style="background:linear-gradient(90deg, rgba(120,53,15,0.96), rgba(30,41,59,0.96));border-color:#fde047;">
        <img src="${icon}" alt="${title}" style="object-fit:contain;background:#0f172a;" />
        <div>
          <div style="font-size:12px;font-weight:900;color:#fde047;letter-spacing:1.5px;">★ 觉醒超武合成成功 ★</div>
          <div style="font-size:22px;font-weight:900;color:#fff;margin:2px 0;">${title}</div>
          <div style="font-size:12px;color:#fef08a;">${desc}</div>
        </div>
      </div>
    `;
    setTimeout(() => {
      if (this._bossCutinRoot && this._bannerToken === tok) this._bossCutinRoot.innerHTML = '';
    }, 3400);
  }

  private _showRogueLevelUpModal(offers: RogueOffer[], level: number): void {
    if (!this._modalRoot) return;
    this._rerollUsedThisLevel = false;
    const renderCards = (curOffers: RogueOffer[]) => {
      if (!this._modalRoot || this._screen !== 'battle') return;
      this._modalRoot.innerHTML = `
        <div class="modal-backdrop" role="dialog" aria-modal="true">
          <div class="glass-panel rogue-modal">
            <div class="rarity-tag" style="background:rgba(250,204,21,0.22);color:#fde047;font-size:13px;">⬆️ 战车升级 · Lv.${level}</div>
            <h2 style="font-size:24px;font-weight:900;margin-top:6px;">选择一项 3D 积木肉鸽强化</h2>
            <div class="rogue-cards">
              ${curOffers
                .map(
                  (o, idx) => `
                    <div class="rogue-card ${o.kind === 'evolution' ? 'evo' : ''}" data-pick-offer="${idx}" tabindex="0" role="button">
                      ${o.tag ? `<span class="rarity-tag" style="background:${o.accent}33;color:#fff;">${o.tag}</span>` : ''}
                      <img src="${o.icon}" alt="${o.name}" />
                      <strong style="font-size:16px;color:${o.kind === 'evolution' ? '#fde047' : '#fff'};">${o.name}</strong>
                      <div style="font-size:12px;color:#7dd3fc;font-weight:800;">${o.subtitle}</div>
                      <p style="font-size:12px;color:#cbd5e1;line-height:1.45;">${o.desc}</p>
                    </div>
                  `
                )
                .join('')}
            </div>
            <div style="display:flex;justify-content:center;gap:12px;">
              <button class="brick-btn purple sm" id="rogue-reroll-btn" ${this._rerollUsedThisLevel ? 'disabled' : ''}>
                ${uiIcon('refresh')} 自愿刷新神技（免费 1 次）
              </button>
            </div>
          </div>
        </div>
      `;
      const pickCard = (idx: number) => {
        const chosen = curOffers[idx];
        if (!chosen) return;
        if (this._modalRoot) this._modalRoot.innerHTML = '';
        platformBridge.notifyGameplayStart();
        this._battle?.applyRogueOffer(chosen);
      };
      const cards = this._modalRoot.querySelectorAll<HTMLElement>('[data-pick-offer]');
      cards.forEach((el) => {
        el.addEventListener('click', () => pickCard(Number(el.dataset.pickOffer)));
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            pickCard(Number(el.dataset.pickOffer));
          }
        });
      });
      cards[0]?.focus();
      this._modalRoot.querySelector('#rogue-reroll-btn')?.addEventListener('click', async () => {
        if (this._rerollUsedThisLevel || this._adBusy || !this._battle) return;
        const tok = this._runSessionToken;
        this._adBusy = true;
        const ok = await platformBridge.showVoluntaryReward(VoluntaryAdPlacement.REROLL_ROGUE_SKILL);
        if (tok !== this._runSessionToken) return;
        this._adBusy = false;
        if (ok && this._battle && this._screen === 'battle') {
          this._rerollUsedThisLevel = true;
          audioManager.playGarageSnap(false);
          renderCards(this._battle.generateRogueOffers());
        }
      });
    };
    renderCards(offers);
  }

  private _showPauseModal(): void {
    if (!this._modalRoot || !this._battle) return;
    this._modalRoot.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-modal="true">
        <div class="glass-panel" style="padding:26px;width:min(380px,92vw);text-align:center;display:flex;flex-direction:column;gap:12px;">
          <h2 style="font-size:22px;font-weight:900;">⏸ 战斗已暂停</h2>
          <p style="font-size:13px;color:#cbd5e1;">当前关卡：${this._currentStage?.name || ''}</p>
          <button class="brick-btn yellow lg" id="pause-resume">▶ 继续战斗</button>
          <button class="brick-btn" id="pause-restart">${uiIcon('refresh')} 重新挑战本关</button>
          <button class="brick-btn slate" id="pause-exit">${uiIcon('map')} 返回章节地图</button>
        </div>
      </div>
    `;
    const resumeBtn = this._modalRoot.querySelector<HTMLButtonElement>('#pause-resume');
    resumeBtn?.focus();
    resumeBtn?.addEventListener('click', () => {
      if (this._modalRoot) this._modalRoot.innerHTML = '';
      this._battle?.togglePause(false);
      document.getElementById('hud-pause-btn')?.focus();
    });
    this._modalRoot.querySelector('#pause-restart')?.addEventListener('click', () => {
      if (this._currentStage) this.launchStage(this._currentStage, this._currentStageIsUgc, this._isPracticeRun);
    });
    this._modalRoot.querySelector('#pause-exit')?.addEventListener('click', () => {
      this.navigate('campaign');
    });
  }

  private _showBattleSettlement(res: BattleResult): void {
    const effectiveRes: BattleResult = this._isPracticeRun
      ? { ...res, coinsReward: 0, crystalsReward: 0, chestEarned: null }
      : res;
    this._lastBattleResult = effectiveRes;
    const passXpForRun = effectiveRes.victory ? 120 + effectiveRes.starsEarned * 40 : 45;
    if (this._isPracticeRun) {
      // Practice preview of locked chapter: never credits profile economy or clears
    } else if (!this._creditedTotals) {
      this._creditedTotals = {
        coins: effectiveRes.coinsReward,
        kills: effectiveRes.kills,
        parries: effectiveRes.parries,
        bricks: effectiveRes.bricksCollected,
        passXp: passXpForRun,
      };
      saveManager.recordBattleResult(effectiveRes, false);
    } else {
      // Incremental delta accounting after revive (prevents double payout while preserving post-revive progress!)
      const prev = this._creditedTotals;
      const deltaCoins = Math.max(0, effectiveRes.coinsReward - prev.coins);
      const deltaKills = Math.max(0, effectiveRes.kills - prev.kills);
      const deltaParries = Math.max(0, effectiveRes.parries - prev.parries);
      const deltaBricks = Math.max(0, effectiveRes.bricksCollected - prev.bricks);
      const deltaPassXp = Math.max(0, passXpForRun - prev.passXp);
      prev.coins += deltaCoins;
      prev.kills += deltaKills;
      prev.parries += deltaParries;
      prev.bricks += deltaBricks;
      prev.passXp += deltaPassXp;
      saveManager.profile.coins += deltaCoins;
      saveManager.profile.crystals += effectiveRes.crystalsReward;
      saveManager.profile.totalKills += deltaKills;
      saveManager.profile.totalParries += deltaParries;
      saveManager.profile.totalBricksCollected += deltaBricks;
      saveManager.profile.battlePassXP += deltaPassXp;
      if (effectiveRes.victory && effectiveRes.chestEarned) {
        saveManager.profile.chestInventory[effectiveRes.chestEarned] =
          (saveManager.profile.chestInventory[effectiveRes.chestEarned] || 0) + 1;
      }
      if (effectiveRes.victory && !effectiveRes.isUgc) {
        const rec = saveManager.profile.stageRecords[effectiveRes.stageId];
        saveManager.profile.stageRecords[effectiveRes.stageId] = {
          stars: Math.max(rec?.stars ?? 0, effectiveRes.starsEarned),
          bestTimeSec: rec ? Math.min(rec.bestTimeSec, effectiveRes.elapsedSec) : effectiveRes.elapsedSec,
          bestCombo: Math.max(rec?.bestCombo ?? 0, effectiveRes.maxCombo),
          clears: (rec?.clears ?? 0) + 1,
        };
      }
      saveManager.save();
    }
    if (!this._isPracticeRun && res.victory && res.seed !== undefined) {
      const score = res.kills * 100 + res.parries * 350 + res.maxCombo * 25 + res.starsEarned * 1000;
      saveManager.recordSeedBest(`seed_${res.seed}`, score, res.elapsedSec, res.starsEarned);
    }
    if (!this._modalRoot) return;

    const currentIdx = ALL_STAGES.findIndex((s) => s.id === res.stageId);
    const nextStage =
      !res.isUgc && currentIdx >= 0 && currentIdx + 1 < ALL_STAGES.length
        ? ALL_STAGES[currentIdx + 1]
        : null;
    const canRevive = !res.victory && this._battle?.getSnapshot().reviveAvailable;

    this._modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="glass-panel" style="padding:26px;width:min(540px,94vw);text-align:center;">
          <div style="font-size:13px;font-weight:900;color:${res.victory ? '#fde047' : '#fca5a5'};letter-spacing:2px;">
            ${res.victory ? `${uiIcon('trophy')} STAGE CLEAR · 闯关大捷` : `${uiIcon('alert')} 战车受损 · 可磁吸重组`}
          </div>
          <h2 style="font-size:28px;font-weight:900;margin:4px 0 8px;">${res.stageName}</h2>

          ${
            res.victory
              ? `<div class="star-row" style="justify-content:center;font-size:34px;margin-bottom:10px;">
                  ${[1, 2, 3].map((n) => `<span class="${res.starsEarned >= n ? 'star-on' : 'star-off'}">★</span>`).join('')}
                </div>`
              : ''
          }

          <div style="background:rgba(8,15,32,0.72);border-radius:14px;padding:12px;margin-bottom:14px;text-align:left;">
            ${res.starResults
              .map(
                (sr) =>
                  `<div style="font-size:13px;margin:4px 0;color:${sr.achieved ? '#86efac' : '#94a3b8'};">
                    ${sr.achieved ? '★ [达成]' : '☆ [未达]'} ${sr.label}
                  </div>`
              )
              .join('')}
          </div>

          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px;font-size:12px;">
            <div style="background:rgba(15,23,42,0.85);padding:8px;border-radius:10px;"><div>用时</div><strong style="font-size:15px;">${res.elapsedSec}s</strong></div>
            <div style="background:rgba(15,23,42,0.85);padding:8px;border-radius:10px;"><div>击毁</div><strong style="font-size:15px;">${res.kills}</strong></div>
            <div style="background:rgba(15,23,42,0.85);padding:8px;border-radius:10px;"><div>完美弹反</div><strong style="font-size:15px;color:#fde047;">${res.parries}</strong></div>
            <div style="background:rgba(15,23,42,0.85);padding:8px;border-radius:10px;"><div>最高连击</div><strong style="font-size:15px;color:#67e8f9;">${res.maxCombo}</strong></div>
          </div>

          <div style="display:flex;align-items:center;justify-content:center;gap:16px;padding:10px;border-radius:12px;background:rgba(250,204,21,0.12);border:1px solid rgba(250,204,21,0.35);margin-bottom:16px;font-weight:900;">
            ${this._isPracticeRun
              ? '<span style="color:#fde047;">抢先体验 · 本局不发放奖励，不计入通关进度</span>'
              : `<span style="color:#fde047;" id="settle-coins">${uiIcon('brick')} +${effectiveRes.coinsReward} 积木币</span>`}
            ${effectiveRes.crystalsReward > 0 ? `<span style="color:#67e8f9;">${uiIcon('gem')} +${effectiveRes.crystalsReward} 水晶</span>` : ''}
            ${effectiveRes.chestEarned ? `<span style="color:#86efac;">${uiIcon('chest')} +1 ${CHESTS[effectiveRes.chestEarned].name}</span>` : ''}
          </div>

          <div style="display:flex;flex-direction:column;gap:10px;">
            ${
              canRevive
                ? `<button class="brick-btn green lg" id="settle-revive-btn">${uiIcon('bolt')} 原地磁吸满血重组复活（自愿福利·1次）</button>`
                : ''
            }
            ${
              effectiveRes.victory && effectiveRes.coinsReward > 0 && !this._doubledClaimed
                ? `<button class="brick-btn purple" id="settle-double-btn">${uiIcon('spark')} 自愿双倍领取积木币 (+${effectiveRes.coinsReward})</button>`
                : ''
            }
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              <button class="brick-btn slate" id="settle-retry-btn">${uiIcon('refresh')} 再玩一局</button>
              ${
                res.victory && nextStage && saveManager.isStageUnlocked(nextStage.id)
                  ? `<button class="brick-btn yellow" id="settle-next-btn">▶ 下一关 ${nextStage.name}</button>`
                  : `<button class="brick-btn" id="settle-map-btn">${uiIcon('map')} 返回章节地图</button>`
              }
            </div>
              <button class="brick-btn slate sm" id="settle-share-btn">${uiIcon('copy')} 复制战报炫耀卡片${res.seed !== undefined ? ' · 挑战种子' : ''}</button>
              <button class="brick-btn slate sm" id="settle-home-btn">${uiIcon('home')} 返回积木大厅 / 开启宝箱</button>
            </div>
          </div>
        </div>
      `;

    this._modalRoot.querySelector('#settle-revive-btn')?.addEventListener('click', async () => {
      if (this._adBusy || !this._battle) return;
      const tok = this._runSessionToken;
      this._adBusy = true;
      const ok = await platformBridge.showVoluntaryReward(VoluntaryAdPlacement.REVIVE_REBUILD);
      if (tok !== this._runSessionToken) return;
      this._adBusy = false;
      if (ok && this._battle && this._screen === 'battle') {
        if (this._modalRoot) this._modalRoot.innerHTML = '';
        this._battle.reviveHeroRebuild();
      }
    });

    this._modalRoot.querySelector('#settle-double-btn')?.addEventListener('click', async (e) => {
      const btnEl = e.currentTarget as HTMLButtonElement | null;
      const snapshot = this._lastBattleResult;
      const tok = this._runSessionToken;
      if (this._doubledClaimed || this._adBusy || !snapshot || this._isPracticeRun) return;
      this._adBusy = true;
      const ok = await platformBridge.showVoluntaryReward(VoluntaryAdPlacement.DOUBLE_BRICK_LOOT);
      if (tok !== this._runSessionToken) return;
      this._adBusy = false;
      if (ok) {
        this._doubledClaimed = true;
        saveManager.grantDoubleBonus(snapshot.coinsReward);
        audioManager.playFanfare('chest');
        const cEl = document.getElementById('settle-coins');
        if (cEl) cEl.innerHTML = `${uiIcon('brick')} +${snapshot.coinsReward * 2} 积木币 (已翻倍!)`;
        if (btnEl) {
          btnEl.disabled = true;
          btnEl.textContent = '✓ 已领取双倍奖励';
        }
      }
    });

    this._modalRoot.querySelector('#settle-share-btn')?.addEventListener('click', async () => {
      const evos = res.evolutionsAwakened.length > 0 ? ` · 超武[${res.evolutionsAwakened.join('/')}]` : '';
      const seedTxt = res.seed !== undefined ? ` · 种子#${res.seed.toString(36).toUpperCase()}` : '';
      const report = `【积木小队 Block Squad 战报】${res.stageName} ${res.victory ? `★${res.starsEarned}通关` : '惜败'}｜用时 ${res.elapsedSec}s｜击毁 ${res.kills}｜完美弹反 ${res.parries}｜最高连击 ${res.maxCombo}${evos}${seedTxt}`;
      await platformBridge.copyText(report);
      this.showToast('战报炫耀卡片已复制到剪贴板！', 'gold');
    });

    this._modalRoot.querySelector('#settle-retry-btn')?.addEventListener('click', () => {
      if (this._currentStage) this.launchStage(this._currentStage, this._currentStageIsUgc, this._isPracticeRun);
    });
    this._modalRoot.querySelector('#settle-next-btn')?.addEventListener('click', () => {
      if (nextStage) this.launchStage(nextStage, false);
    });
    this._modalRoot.querySelector('#settle-map-btn')?.addEventListener('click', () => {
      this.navigate('campaign');
    });
    this._modalRoot.querySelector('#settle-home-btn')?.addEventListener('click', () => {
      this.navigate('home');
    });
  }

  private _openSettingsModal(): void {
    if (this._settingsOpen) return;
    this._settingsOpen = true;
    const s = saveManager.profile.settings;
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="glass-panel" style="padding:24px;width:min(420px,92vw);display:flex;flex-direction:column;gap:14px;">
        <h2 style="font-size:20px;font-weight:900;">${uiIcon('gear')} ${tr('游戏与音画设置', 'Audio & Display Settings')}</h2>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;"><span>${uiIcon('music')} ${tr('背景音乐 (Lyria 3.5 BGM)', 'Background Music (BGM)')}</span><span id="set-bgm-v">${Math.round(s.bgmVolume * 100)}%</span></div>
          <input type="range" min="0" max="100" value="${Math.round(s.bgmVolume * 100)}" id="set-bgm" style="width:100%;" />
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;"><span>${uiIcon('volume')} ${tr('ASMR 积木音效', 'ASMR Brick SFX')}</span><span id="set-sfx-v">${Math.round(s.sfxVolume * 100)}%</span></div>
          <input type="range" min="0" max="100" value="${Math.round(s.sfxVolume * 100)}" id="set-sfx" style="width:100%;" />
        </div>
        <label style="display:flex;justify-content:space-between;align-items:center;font-size:14px;cursor:pointer;">
          <span>${uiIcon('target')} ${tr('默认开启自动开火', 'Auto-Fire Enabled')}</span>
          <input type="checkbox" id="set-auto" ${s.autoFire ? 'checked' : ''} />
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center;font-size:14px;cursor:pointer;">
          <span>${uiIcon('bolt')} ${tr('打击震屏与顿帧反馈', 'Impact Screen Shake')}</span>
          <input type="checkbox" id="set-shake" ${s.screenShake ? 'checked' : ''} />
        </label>
        <label style="display:flex;justify-content:space-between;align-items:center;font-size:14px;cursor:pointer;">
          <span>${uiIcon('spark')} ${tr('高清抗锯齿渲染', 'High Graphics & Shadows')}</span>
          <input type="checkbox" id="set-hq" ${s.highGraphics ? 'checked' : ''} />
        </label>
        <button class="brick-btn yellow" id="set-close">${tr('保存并关闭', 'Save & Close')}</button>
      </div>
    `;
    document.body.appendChild(modal);

    const bgmIn = modal.querySelector('#set-bgm') as HTMLInputElement;
    const sfxIn = modal.querySelector('#set-sfx') as HTMLInputElement;
    bgmIn.addEventListener('input', () => {
      s.bgmVolume = Number(bgmIn.value) / 100;
      modal.querySelector('#set-bgm-v')!.textContent = `${bgmIn.value}%`;
      audioManager.setVolumes(s.bgmVolume, s.sfxVolume);
    });
    sfxIn.addEventListener('input', () => {
      s.sfxVolume = Number(sfxIn.value) / 100;
      modal.querySelector('#set-sfx-v')!.textContent = `${sfxIn.value}%`;
      audioManager.setVolumes(s.bgmVolume, s.sfxVolume);
    });
    modal.querySelector('#set-close')?.addEventListener('click', () => {
      s.autoFire = (modal.querySelector('#set-auto') as HTMLInputElement).checked;
      s.screenShake = (modal.querySelector('#set-shake') as HTMLInputElement).checked;
      s.highGraphics = (modal.querySelector('#set-hq') as HTMLInputElement).checked;
      saveManager.save();
      this._settingsOpen = false;
      modal.remove();
      this.showToast(tr('设置已保存', 'Settings Saved'), 'green');
    });
  }

  private _bindCommonNav(): void {
    const bind = (action: string, fn: () => void) => {
      this._uiRoot.querySelectorAll(`[data-action="${action}"]`).forEach((el) => {
        el.addEventListener('click', () => {
          audioManager.unlock();
          audioManager.playUiClick();
          fn();
        });
      });
    };
    bind('go-rally', () => this.navigate('rally'));
    bind('go-home', () => this.navigate('home'));
    bind('go-campaign', () => this.navigate('campaign'));
    bind('go-garage', () => this.navigate('garage'));
    bind('go-skins', () => this.navigate('skins'));
    bind('go-chests', () => this.navigate('chests'));
    bind('go-ugc', () => this.navigate('ugc'));
    bind('go-codex', () => this.navigate('codex'));
    bind('toggle-settings', () => this._openSettingsModal());
  }

  private _installMenuPlaytestHook(): void {
    (window as unknown as Record<string, unknown>).__OHMYGAME_APP__ = {
      navigate: (s: ScreenId) => this.navigate(s),
      launchStageById: (id: string) => {
        const st = getStageById(id);
        if (st) this.launchStage(st, false);
      },
      getScreen: () => this._screen,
    };
  }
}
