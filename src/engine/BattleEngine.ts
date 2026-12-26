import * as THREE from 'three';
import {
  BattleHudSnapshot,
  BattleResult,
  BossBlueprint,
  EnemyArchetype,
  EvolutionId,
  HazardKind,
  PassiveId,
  PlacedGarageModule,
  RogueOffer,
  SkinDef,
  StageDef,
  StarCondition,
  TankBuildStats,
  WeaponId,
} from '../data/types';
import { PASSIVES, WEAPONS } from '../data/catalog';
import {
  BiomeVisualRefs,
  BossRig,
  buildBaseCoreMesh,
  buildBiomeArena,
  buildBossRig,
  buildEnemyTankRig,
  buildHeroTankRig,
  createPlasticMaterial,
  createStuddedBrick,
  disposeObject3D,
  EnemyMeshRig,
  HeroTankRig,
} from './BrickFactory';
import { BrickParticlePool } from './BrickParticlePool';
import { audioManager } from '../audio/AudioManager';
import { createStudioEnv, type StudioEnv } from '../rally/StudioEnv';
import { platformBridge } from '../systems/PlatformBridge';

interface Projectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fromHero: boolean;
  damage: number;
  armorPen: number;
  pierce: number;
  radius: number;
  age: number;
  maxAge: number;
  isCluster?: boolean;
  isMiniMine?: boolean;
  isParryCounter?: boolean;
  isRail?: boolean;
  ownerEnemyId?: number;
  hitIds: Set<number>;
  hitHazards: Set<number>;
}

interface LaserBeamFx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
}

interface EnemyEntity {
  id: number;
  archetype: EnemyArchetype;
  rig: EnemyMeshRig;
  pos: THREE.Vector3;
  hp: number;
  maxHp: number;
  armor: number;
  speed: number;
  fireCd: number;
  fireInterval: number;
  bulletDamage: number;
  radius: number;
  flashTimer: number;
  stunTimer: number;
  isElite: boolean;
}

interface BossPartState {
  id: string;
  name: string;
  role: 'armor_plow' | 'track_or_leg' | 'sub_weapon' | 'shield_turret' | 'core_weakpoint';
  hp: number;
  maxHp: number;
  armor: number;
  destroyed: boolean;
  flashTimer: number;
  localOffset: THREE.Vector3;
  hitRadius: number;
  halfW: number;
  halfD: number;
}

interface BossEntity {
  id: number;
  bp: BossBlueprint;
  rig: BossRig;
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  introTimer: number;
  attackTimer: number;
  spiralAngle: number;
  brokenLegs: number;
  paralyzedTimer: number;
  flashTimer: number;
  parts: BossPartState[];
}

interface ArenaHazardEntity {
  id: number;
  kind: HazardKind;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  radius: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  dirX: number;
  dirZ: number;
  pairId?: string;
  phaseOffset: number;
  activeVisual?: THREE.Object3D;
  stateFlag?: boolean;
  flashTimer: number;
}

interface PickupEntity {
  id: number;
  kind: 'airdrop' | 'medkit' | 'magnet' | 'blueprint' | 'nitro';
  mesh: THREE.Group;
  pos: THREE.Vector3;
  fallY: number;
  age: number;
}

interface MeteorStrike {
  pos: THREE.Vector3;
  warnMesh: THREE.Mesh;
  timer: number;
  duration: number;
}

export interface BattleCallbacks {
  onHudUpdate: (snap: BattleHudSnapshot) => void;
  onLevelUpOffer: (offers: RogueOffer[], level: number) => void;
  onBossIntro: (boss: BossBlueprint) => void;
  onEvolutionAwakened: (title: string, desc: string, icon: string) => void;
  onToast: (msg: string, tone?: 'gold' | 'cyan' | 'red' | 'green') => void;
  onPauseToggle?: (paused: boolean) => void;
  onBattleEnd: (result: BattleResult) => void;
}

interface NativeBattleView {
  renderer: THREE.WebGLRenderer;
  size(): { width:number; height:number };
  float(x:number,y:number,text:string,color:string,big:boolean):void;
}

export class BattleEngine {
  private _native?: NativeBattleView;
  private _damageLayer?: HTMLElement;
  private _vignetteEl?: HTMLElement;
  private _stage: StageDef;
  private _skin: SkinDef;
  private _buildStats: TankBuildStats;
  private _garageLayout: PlacedGarageModule[];
  private _coopMode: 'solo' | 'ai_wingman' | 'local_2p';
  private _autoFire: boolean;
  private _screenShakeEnabled: boolean;
  private _isFirstClear: boolean;
  private _isUgc: boolean;
  private _callbacks: BattleCallbacks;

  private _renderer: THREE.WebGLRenderer;
  private _scene: THREE.Scene;
  private _camera: THREE.PerspectiveCamera;
  private _particles: BrickParticlePool;
  private _studioEnv: StudioEnv | null = null;
  private _biome!: BiomeVisualRefs;

  private _heroRig!: HeroTankRig;
  private _heroPos = new THREE.Vector3(0, 0, 7.5);
  private _heroYaw = Math.PI;
  private _turretYaw = Math.PI;
  private _heroHp = 220;
  private _heroMaxHp = 220;
  private _dirArmor = { front: 0, left: 0, right: 0, rear: 0 };
  private _dirArmorMax = 0;
  private _heroFlashTimer = 0;
  private _heroInvulnTimer = 0;
  private _barrelRecoil = 0;
  private _chassisKick = 0;
  private _springJump: {
    active: boolean;
    t: number;
    start: THREE.Vector3;
    end: THREE.Vector3;
  } = { active: false, t: 0, start: new THREE.Vector3(), end: new THREE.Vector3() };

  // P2 Wingman / Co-op Magnetic Combiner
  private _p2Rig: HeroTankRig | null = null;
  private _p2Pos = new THREE.Vector3(3.2, 0, 8.2);
  private _p2Yaw = Math.PI;
  private _p2TurretYaw = Math.PI;
  private _p2FireCd = 0;
  private _synergyEnergy = 0;
  private _combinerState: 'none' | 'separated' | 'docking' | 'combined' = 'none';
  private _combinerTimer = 0;
  private _lightningArc: THREE.Mesh | null = null;
  private _combinerSalvoCd = 0;

  // Base Core (for defense stages)
  private _baseCoreMesh: { group: THREE.Group; beacon: THREE.Mesh; ring: THREE.Mesh } | null = null;
  private _corePos = new THREE.Vector3(0, 0, 0);
  private _baseHp = 500;
  private _baseMaxHp = 500;

  // Shield & Golden 0.25s Perfect Parry
  private _shieldActive = false;
  private _shieldElapsed = 0;
  private _shieldCooldown = 0;
  private _shieldDuration = 1.6;
  private _shieldMaxCd = 5.5;
  private readonly _parryWindow = 0.25;
  private _parriedThisShield = false;

  // Roguelike progression
  private _level = 1;
  private _xp = 0;
  private _pendingXpQueue = 0;
  private _levelUpPending = false;
  private _weapons = new Map<WeaponId, number>();
  private _passives = new Map<PassiveId, number>();
  private _evolutions = new Set<EvolutionId>();
  private _evolutionTitles: string[] = [];
  private _weaponCds: Record<WeaponId, number> = {
    twin_cannon: 0,
    prism_laser: 0,
    cluster_bomb: 0,
    attack_drone: 0,
    hex_shield: 0,
    railgun: 0,
  };
  private _cannonShotCounter = 0;
  private _droneAngle = 0;
  private _nitroTimer = 0;

  // Wave & Entities
  private _waveIndex = 0;
  private _enemies: EnemyEntity[] = [];
  private _boss: BossEntity | null = null;
  private _projectiles: Projectile[] = [];
  private _lasers: LaserBeamFx[] = [];
  private _hazards: ArenaHazardEntity[] = [];
  private _pickups: PickupEntity[] = [];
  private _meteors: MeteorStrike[] = [];
  private _nextEntityId = 1;
  private _teleporterCd = new Map<string, number>();

  // Toy Train state
  private _trainX = -26;
  private _trainHitHeroCount = 0;
  private _meteorSpawnTimer = 4.5;

  // Combat stats & 3-star tracking
  private _elapsedSec = 0;
  private _realElapsedSec = 0;
  private _kills = 0;
  private _parries = 0;
  private _combo = 0;
  private _maxCombo = 0;
  private _bricksCollected = 0;
  private _barrelKills = 0;
  private _lavaHits = 0;
  private _usedRevive = false;
  private _reviveAvailable = true;
  private _pendingBarrelChain: Array<{ hazard: ArenaHazardEntity; delay: number }> = [];
  private _rngState = 0;
  private _useSeededRng = false;
  private _crystalAtkBonus = 0;
  private _crystalArmorBonus = 0;
  private _crystalGreedMult = 1;

  // Juice: Hitstop, Camera Trauma, Dynamic Zoom, Tread timer
  private _hitstopTimer = 0;
  private _trauma = 0;
  private _shakePhase = 0;
  private _camZoom = 1.0;
  private _treadTimer = 0;
  private _hudEmitTimer = 0;

  // Input state
  private _keys = new Set<string>();
  private _mouseDown = false;
  private _mouseNdc = new THREE.Vector2(0, 0);
  private _mouseMoved = false;
  private _touchMove = new THREE.Vector2(0, 0);
  private _touchAim = new THREE.Vector2(0, 0);
  private _raycaster = new THREE.Raycaster();
  private _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private _aimWorldPt = new THREE.Vector3();

  // Loop lifecycle
  private _rafId = 0;
  private _lastTimeMs = 0;
  private _paused = false;
  private _ended = false;
  private _disposed = false;
  private _needsStaticRender = true;
  private _sharedBulletGeo = new THREE.SphereGeometry(0.26, 8, 8);
  private _sharedEnemyOrbGeo = new THREE.OctahedronGeometry(0.3, 0);
  private _sharedRailGeo = new THREE.BoxGeometry(0.28, 0.24, 1.45);
  private _waveClearDelay = 0;
  private _pendingNextWave = false;
  private _pendingVictory = false;
  private _victoryDelay = 0;

  constructor(opts: ({
    container: HTMLElement;
    damageLayer: HTMLElement;
    vignetteEl: HTMLElement;
    native?: undefined;
  } | { native: NativeBattleView }) & {
    stage: StageDef;
    skin: SkinDef;
    buildStats: TankBuildStats;
    garageLayout: PlacedGarageModule[];
    coopMode: 'solo' | 'ai_wingman' | 'local_2p';
    autoFire: boolean;
    highGraphics: boolean;
    screenShake: boolean;
    isFirstClear: boolean;
    isUgc: boolean;
    crystalBoosts?: { atkLv: number; armorLv: number; greedLv: number };
    callbacks: BattleCallbacks;
  }) {
    this._native = opts.native;
    if (!opts.native) {
      this._damageLayer = opts.damageLayer;
      this._vignetteEl = opts.vignetteEl;
    }
    this._stage = opts.stage;
    this._skin = opts.skin;
    this._buildStats = opts.buildStats;
    this._garageLayout = opts.garageLayout;
    this._coopMode = opts.coopMode;
    this._autoFire = opts.autoFire;
    this._screenShakeEnabled = opts.screenShake;
    this._isFirstClear = opts.isFirstClear;
    this._isUgc = opts.isUgc;
    this._callbacks = opts.callbacks;
    if (opts.stage.seed !== undefined) {
      this._rngState = opts.stage.seed >>> 0;
      this._useSeededRng = true;
    }
    if (opts.crystalBoosts) {
      this._crystalAtkBonus = (opts.crystalBoosts.atkLv || 0) * 3;
      this._crystalArmorBonus = (opts.crystalBoosts.armorLv || 0) * 15;
      this._crystalGreedMult = 1 + (opts.crystalBoosts.greedLv || 0) * 0.05;
    }

    this._scene = new THREE.Scene();
    const w = this._native?.size().width ?? window.innerWidth;
    const h = this._native?.size().height ?? window.innerHeight;
    this._camera = new THREE.PerspectiveCamera(38, w / h, 0.5, 160);

    this._renderer = this._native?.renderer ?? new THREE.WebGLRenderer({
      antialias: opts.highGraphics,
      powerPreference: 'high-performance',
    });
    if (!opts.native) {
      this._renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.highGraphics ? 2 : 1.25));
      this._renderer.setSize(w, h);
      opts.container.innerHTML = '';
      opts.container.appendChild(this._renderer.domElement);
    }
    this._renderer.shadowMap.enabled = true;
    this._renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this._renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this._renderer.toneMappingExposure = 1.08;
    if (!opts.native) {
      this._studioEnv = createStudioEnv(this._renderer);
      if (this._studioEnv) this._scene.environment = this._studioEnv.texture;
    }

    this._particles = new BrickParticlePool(this._scene, () => this._rand());
    this._setupScene();
    this._initHeroAndWeapons();
    if (!this._native) {
      this._bindEvents();
      this._installPlaytestBridge();
    }

    audioManager.playBgm('battle');
    audioManager.playVoice('launch');
    this._startWave(0);
    if (!this._native) {
      this._lastTimeMs = performance.now();
      this._loop(this._lastTimeMs);
    }
  }

  private _setupScene(): void {
    this._biome = buildBiomeArena(
      this._stage.theme,
      this._stage.arenaHalfSize,
      this._stage.hasToyTrain
    );
    this._scene.background = new THREE.Color(this._biome.skyColor);
    this._scene.fog = new THREE.Fog(this._biome.fogColor, 46, 98);
    this._scene.add(this._biome.group);

    // Sunlit toybox lighting
    const hemi = new THREE.HemisphereLight(this._biome.hemiSky, this._biome.hemiGround, 1.15);
    this._scene.add(hemi);

    const sun = new THREE.DirectionalLight(this._biome.sunColor, this._biome.sunIntensity);
    sun.position.set(16, 28, 14);
    sun.castShadow = true;
    const shadowSize = this._renderer.getPixelRatio() > 1.3 ? 1536 : 512;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    const d = this._stage.arenaHalfSize + 4;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 75;
    sun.shadow.bias = -0.0005;
    this._scene.add(sun);

    const fill = new THREE.DirectionalLight(0x93c5fd, 0.55);
    fill.position.set(-14, 12, -12);
    this._scene.add(fill);

    // Central Base Core if core defense stage
    if (this._stage.hasBaseCore) {
      if (this._stage.coreSpawn) {
        this._corePos.set(this._stage.coreSpawn.x, 0, this._stage.coreSpawn.z);
      } else {
        this._corePos.set(0, 0, 0);
      }
      this._baseCoreMesh = buildBaseCoreMesh();
      this._baseCoreMesh.group.position.copy(this._corePos);
      this._scene.add(this._baseCoreMesh.group);
      this._baseMaxHp = 520 + this._stage.chapterIndex * 80;
      this._baseHp = this._baseMaxHp;
    }

    // Spawn all stage props & hazards
    for (const spec of this._stage.props) {
      this._spawnHazardProp(spec);
    }
  }

  private _spawnHazardProp(spec: StageDef['props'][number]): void {
    const g = new THREE.Group();
    g.position.set(spec.x, 0, spec.z);
    let hp = 9999;
    let radius = 1.25;
    let activeVisual: THREE.Object3D | undefined;

    switch (spec.kind) {
      case 'brick_wall': {
        hp = 110;
        radius = 1.25;
        const c1 = this._stage.theme === 'toyroom' ? 0xef4444 : this._stage.theme === 'desert' ? 0xd97706 : 0x64748b;
        const c2 = this._stage.theme === 'toyroom' ? 0xf8fafc : 0xfde68a;
        const low = createStuddedBrick(2.1, 0.65, 1.0, createPlasticMaterial(c1, 'abs'), 4, 2);
        low.position.y = 0.32;
        const top = createStuddedBrick(1.9, 0.55, 0.9, createPlasticMaterial(c2, 'abs'), 4, 2);
        top.position.y = 0.92;
        g.add(low, top);
        break;
      }
      case 'steel_block': {
        hp = 99999;
        radius = 1.2;
        const blk = createStuddedBrick(1.9, 1.35, 1.9, createPlasticMaterial(0x334155, 'abs'), 3, 3);
        blk.position.y = 0.68;
        const cap = createStuddedBrick(1.4, 0.25, 1.4, createPlasticMaterial(0xfacc15, 'abs'), 2, 2);
        cap.position.y = 1.45;
        g.add(blk, cap);
        break;
      }
      case 'watchtower': {
        hp = 240;
        radius = 1.4;
        const base = createStuddedBrick(2.2, 1.4, 2.2, createPlasticMaterial(0xf8fafc, 'abs'), 3, 3);
        base.position.y = 0.7;
        const top = createStuddedBrick(2.4, 0.8, 2.4, createPlasticMaterial(0xef4444, 'abs'), 3, 3);
        top.position.y = 1.8;
        const beacon = createStuddedBrick(0.9, 0.9, 0.9, createPlasticMaterial(0x22d3ee, 'jelly', 0x22d3ee, 1.4), 2, 2);
        beacon.position.y = 2.6;
        g.add(base, top, beacon);
        break;
      }
      case 'spring_pad': {
        radius = 1.35;
        const pad = createStuddedBrick(2.1, 0.3, 2.1, createPlasticMaterial(0x2563eb, 'abs'), 4, 4);
        pad.position.y = 0.15;
        const stripe = createStuddedBrick(1.85, 0.22, 0.65, createPlasticMaterial(0xfacc15, 'abs', 0xfacc15, 0.45), 3, 1);
        stripe.position.y = 0.36;
        g.add(pad, stripe);
        break;
      }
      case 'explosive_barrel': {
        hp = 30;
        radius = 0.9;
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.58, 0.58, 1.25, 12),
          createPlasticMaterial(0xdc2626, 'abs', 0xef4444, 0.35)
        );
        cyl.position.y = 0.62;
        cyl.castShadow = true;
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(0.62, 0.62, 0.24, 12),
          createPlasticMaterial(0xfacc15, 'abs')
        );
        band.position.y = 0.62;
        g.add(cyl, band);
        break;
      }
      case 'lava_vent': {
        radius = 1.6;
        const rim = createStuddedBrick(3.0, 0.24, 3.0, createPlasticMaterial(0x1c1917, 'abs'), 4, 4);
        rim.position.y = 0.12;
        const glow = new THREE.Mesh(
          new THREE.BoxGeometry(2.3, 0.28, 2.3),
          createPlasticMaterial(0xf97316, 'abs', 0xf97316, 1.9)
        );
        glow.position.y = 0.2;
        glow.visible = false;
        activeVisual = glow;
        g.add(rim, glow);
        break;
      }
      case 'conveyor_belt': {
        radius = 1.9;
        const isHoriz = Math.abs(spec.dirX || 0) > Math.abs(spec.dirZ || 0);
        const w = isHoriz ? 5.2 : 2.1;
        const d = isHoriz ? 2.1 : 5.2;
        const belt = createStuddedBrick(w, 0.18, d, createPlasticMaterial(0x1f2937, 'abs'), 3, 3, false);
        belt.position.y = 0.09;
        const chev = new THREE.Mesh(
          new THREE.BoxGeometry(isHoriz ? 4.4 : 0.7, 0.22, isHoriz ? 0.7 : 4.4),
          createPlasticMaterial(
            this._stage.theme === 'atlantis' ? 0x22d3ee : 0xfacc15,
            'abs',
            this._stage.theme === 'atlantis' ? 0x22d3ee : 0xf59e0b,
            0.7
          )
        );
        chev.position.y = 0.11;
        g.add(belt, chev);
        break;
      }
      case 'teleporter_pad': {
        radius = 1.45;
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(1.35, 1.5, 0.22, 20),
          createPlasticMaterial(0x1e3a8a, 'abs')
        );
        base.position.y = 0.11;
        const glow = new THREE.Mesh(
          new THREE.CylinderGeometry(1.05, 1.05, 0.26, 20),
          createPlasticMaterial(0x22d3ee, 'jelly', 0x22d3ee, 1.8)
        );
        glow.position.y = 0.14;
        activeVisual = glow;
        g.add(base, glow);
        break;
      }
      case 'laser_gate': {
        radius = 1.5;
        const isX = Math.abs(spec.dirX || 0) > 0;
        const p1 = createStuddedBrick(0.55, 1.5, 0.55, createPlasticMaterial(0x475569, 'abs'), 1, 1);
        const p2 = createStuddedBrick(0.55, 1.5, 0.55, createPlasticMaterial(0x475569, 'abs'), 1, 1);
        p1.position.set(isX ? -1.8 : 0, 0.75, isX ? 0 : -1.8);
        p2.position.set(isX ? 1.8 : 0, 0.75, isX ? 0 : 1.8);
        const beam = new THREE.Mesh(
          new THREE.BoxGeometry(isX ? 3.5 : 0.22, 0.95, isX ? 0.22 : 3.5),
          new THREE.MeshBasicMaterial({
            color: 0xf43f5e,
            transparent: true,
            opacity: 0.75,
            blending: THREE.AdditiveBlending,
          })
        );
        beam.position.y = 0.85;
        activeVisual = beam;
        g.add(p1, p2, beam);
        break;
      }
      case 'sea_mine': {
        hp = 35;
        radius = 1.05;
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.7, 1),
          createPlasticMaterial(0xc084fc, 'jelly', 0xe879f9, 1.3)
        );
        orb.position.y = 0.85;
        activeVisual = orb;
        g.add(orb);
        break;
      }
      case 'amber_crystal': {
        hp = 45;
        radius = 1.05;
        const cr = createStuddedBrick(1.2, 1.5, 1.2, createPlasticMaterial(0xf59e0b, 'crystal', 0xf59e0b, 1.2), 2, 2);
        cr.position.y = 0.75;
        cr.rotation.y = Math.PI / 4;
        g.add(cr);
        break;
      }
      case 'shield_generator': {
        hp = 260;
        radius = 1.4;
        const ped = createStuddedBrick(2.0, 0.8, 2.0, createPlasticMaterial(0x312e81, 'abs'), 3, 3);
        ped.position.y = 0.4;
        const core = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.85, 0),
          createPlasticMaterial(0xc084fc, 'crystal', 0xc084fc, 1.8)
        );
        core.position.y = 1.75;
        activeVisual = core;
        g.add(ped, core);
        break;
      }
    }

    this._scene.add(g);
    this._hazards.push({
      id: this._nextEntityId++,
      kind: spec.kind,
      mesh: g,
      pos: new THREE.Vector3(spec.x, 0, spec.z),
      radius,
      hp,
      maxHp: hp,
      destroyed: false,
      dirX: spec.dirX || 0,
      dirZ: spec.dirZ || 0,
      pairId: spec.pairId,
      phaseOffset: spec.phaseOffset || 0,
      activeVisual,
      flashTimer: 0,
    });
  }

  private _initHeroAndWeapons(): void {
    // Hero spawn from stage/UGC or safely south of center (never overlapping Base Core)
    if (this._stage.heroSpawn) {
      this._heroPos.set(this._stage.heroSpawn.x, 0, this._stage.heroSpawn.z);
    } else {
      this._heroPos.set(0, 0, this._stage.hasBaseCore ? 7.8 : 6.5);
    }
    this._clampAndCollideWorld(this._heroPos, 1.1);
    this._heroRig = buildHeroTankRig(this._skin, this._garageLayout, false);
    this._heroRig.root.position.copy(this._heroPos);
    this._scene.add(this._heroRig.root);

    this._heroMaxHp = 210 + Math.round((this._buildStats.totalArmorHP + this._crystalArmorBonus) * 0.45);
    this._heroHp = this._heroMaxHp;
    this._dirArmor = {
      front: this._buildStats.frontArmor,
      left: this._buildStats.leftArmor,
      right: this._buildStats.rightArmor,
      rear: this._buildStats.rearArmor,
    };
    this._dirArmorMax =
      this._dirArmor.front + this._dirArmor.left + this._dirArmor.right + this._dirArmor.rear;

    // Starting weapon strictly matches equipped Garage turret!
    this._weapons.set(this._buildStats.startingWeapon, 1);

    // Co-op P2 Wingman setup
    if (this._coopMode !== 'solo') {
      this._combinerState = 'separated';
      this._p2Rig = buildHeroTankRig(this._skin, [], true);
      this._p2Pos.set(3.2, 0, this._heroPos.z + 0.5);
      this._p2Rig.root.position.copy(this._p2Pos);
      this._scene.add(this._p2Rig.root);

      const arcGeo = new THREE.BoxGeometry(2.2, 0.25, 0.25);
      const arcMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
      });
      this._lightningArc = new THREE.Mesh(arcGeo, arcMat);
      this._lightningArc.visible = false;
      this._scene.add(this._lightningArc);
    }
  }

  private _bindEvents(): void {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('blur', this._onClearInput);
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  private _onClearInput = () => {
    this._keys.clear();
    this._mouseDown = false;
    this._touchMove.set(0, 0);
    this._touchAim.set(0, 0);
  };

  private _onVisibilityChange = () => {
    if (document.hidden) {
      this._onClearInput();
    }
  };

  private _onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const code = e.code;
    this._keys.add(code);
    if (code === 'Space') {
      if (!this._paused && !this._ended) {
        e.preventDefault();
        this.triggerHexShield();
      }
    } else if (code === 'KeyE' || code === 'KeyQ') {
      if (!this._paused && !this._ended) {
        this.triggerCoopCombine();
      }
    } else if (code === 'Escape') {
      if (!this._ended && !this._levelUpPending && this._callbacks.onPauseToggle) {
        this._callbacks.onPauseToggle(!this._paused);
      }
    }
  };

  private _onKeyUp = (e: KeyboardEvent) => {
    this._keys.delete(e.code);
  };

  private _onMouseMove = (e: MouseEvent) => {
    const rect = this._renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this._mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this._mouseMoved = true;
  };

  private _onMouseDown = (e: MouseEvent) => {
    if (e.button === 0) this._mouseDown = true;
    if (e.button === 2) this.triggerHexShield();
  };

  private _onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this._mouseDown = false;
  };

  private _onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private _onResize = () => {
    if (this._disposed) return;
    const w = this._native?.size().width ?? window.innerWidth;
    const h = this._native?.size().height ?? window.innerHeight;
    this._camera.aspect = w / h;
    this._camera.updateProjectionMatrix();
    if (!this._native) this._renderer.setSize(w, h);
    this._needsStaticRender = true;
  };

  public setTouchInput(moveX: number, moveY: number, aimX: number, aimY: number): void {
    this._touchMove.set(moveX, moveY);
    this._touchAim.set(aimX, aimY);
  }

  public setAutoFire(enabled: boolean): void {
    this._autoFire = enabled;
  }

  public togglePause(force?: boolean): void {
    if (this._ended || this._levelUpPending) return;
    this._paused = force !== undefined ? force : !this._paused;
    this._needsStaticRender = true;
    if (!this._native) this._lastTimeMs = performance.now();
    this._emitHud();
  }

  public get paused(): boolean {
    return this._paused;
  }

  public get levelUpPending(): boolean {
    return this._levelUpPending;
  }

  public triggerHexShield(): boolean {
    if (this._paused || this._ended) return false;
    if (this._shieldCooldown > 0 || this._shieldActive) return false;

    const shieldLv = this._weapons.get('hex_shield') || 0;
    const batLv = this._passives.get('battery_pack') || 0;
    const cdMult = Math.max(0.48, 1 - batLv * 0.11 - shieldLv * 0.06);
    this._shieldActive = true;
    this._shieldElapsed = 0;
    this._shieldDuration = 1.6 + shieldLv * 0.18;
    this._shieldMaxCd = 5.5 * cdMult;
    this._shieldCooldown = this._shieldMaxCd;

    const evolved = this._evolutions.has('thunder_dome_shield');
    this._parriedThisShield = false;
    this._heroRig.hexShield.visible = true;
    this._heroRig.thunderDome.visible = evolved || this._combinerState === 'combined';
    (this._heroRig.hexShield.material as THREE.MeshBasicMaterial).color.setHex(0xfde047); // Golden 0.25s Parry flash!
    this._heroRig.hexShield.scale.setScalar(0.3);

    audioManager.playShieldDeploy();
    this._particles.spawnShockRing(this._heroPos, 0x22d3ee, 0.7, 3.6, 0.3);

    // Core EMP Nova or Thunder Dome Shockwave stuns nearby enemies
    if (this._buildStats.coreAbility === 'emp_nova' || evolved) {
      const dmg = this._getBaseAtk() * (evolved ? 2.4 : 1.3);
      for (let i = this._enemies.length - 1; i >= 0; i--) {
        const en = this._enemies[i];
        if (en.pos.distanceTo(this._heroPos) <= 6.2) {
          en.stunTimer = Math.max(en.stunTimer, evolved ? 1.4 : 0.8);
          this._damageEnemy(en, dmg, 0.4, false);
        }
      }
      this._particles.spawnShockRing(this._heroPos, 0x38bdf8, 1.0, 6.4, 0.4);
    }
    return true;
  }

  public triggerCoopCombine(): boolean {
    if (this._paused || this._ended || this._combinerState !== 'separated' || !this._p2Rig) {
      return false;
    }
    if (this._synergyEnergy < 100) return false;

    this._synergyEnergy = 0;
    this._combinerState = 'combined';
    this._combinerTimer = 18.0;
    this._heroRig.thunderDome.visible = true;
    if (this._lightningArc) this._lightningArc.visible = true;

    this._hitstopTimer = Math.max(this._hitstopTimer, 0.09);
    this._addTrauma(0.42);
    audioManager.playPerfectParry();
    this._particles.spawnShockRing(this._heroPos, 0xfacc15, 0.8, 7.2, 0.48);
    this._spawnFloatingText(this._heroPos, '⚡ 双人磁吸合体巨坦！18s', '#fde047', true);
    this._callbacks.onToast('⚡ 双人磁吸合体巨坦启动！火力与护盾全开！', 'gold');
    return true;
  }

  public reviveHeroRebuild(): void {
    if (!this._reviveAvailable) return;
    this._reviveAvailable = false;
    this._usedRevive = true;
    this._ended = false;
    this._paused = false;
    this._pendingVictory = false;
    this._needsStaticRender = true;
    this._heroHp = this._heroMaxHp;
    this._heroInvulnTimer = 2.8;
    if (this._stage.hasBaseCore && this._baseHp <= 0) {
      this._baseHp = Math.round(this._baseMaxHp * 0.5);
    }
    this._combo += 5;
    this._maxCombo = Math.max(this._maxCombo, this._combo);
    // Clear enemy projectiles & dispose their materials!
    for (let i = this._projectiles.length - 1; i >= 0; i--) {
      if (!this._projectiles[i].fromHero) {
        this._scene.remove(this._projectiles[i].mesh);
        (this._projectiles[i].mesh.material as THREE.Material).dispose();
        this._projectiles.splice(i, 1);
      }
    }
    this._particles.spawnBrickExplosion(this._heroPos, 18, true, this._skin.fxPalette);
    this._particles.spawnShockRing(this._heroPos, 0xfacc15, 1.0, 9.0, 0.5);
    audioManager.playPerfectParry();
    this._spawnFloatingText(this._heroPos, '磁吸满血重组！', '#4ade80', true);
    if (!this._native) this._lastTimeMs = performance.now();
  }

  public applyRogueOffer(offer: RogueOffer): void {
    if (offer.kind === 'evolution') {
      const evoId = offer.id as EvolutionId;
      this._evolutions.add(evoId);
      const wDef = Object.values(WEAPONS).find((w) => w.evolutionId === evoId);
      if (wDef) {
        this._evolutionTitles.push(wDef.evolutionName);
        this._callbacks.onEvolutionAwakened(wDef.evolutionName, wDef.evolutionDesc, wDef.icon);
      }
      audioManager.playFanfare('evolution');
      this._particles.spawnShockRing(this._heroPos, 0xfacc15, 0.8, 7.5, 0.5);
      this._particles.spawnBrickExplosion(this._heroPos, 20, true, this._skin.fxPalette);
      this._updateHeroVisualEvolution();
    } else if (offer.kind === 'weapon') {
      const wid = offer.id as WeaponId;
      const cur = this._weapons.get(wid) || 0;
      this._weapons.set(wid, Math.min(5, cur + 1));
      audioManager.playGarageSnap(false);
    } else if (offer.kind === 'passive') {
      const pid = offer.id as PassiveId;
      const cur = this._passives.get(pid) || 0;
      this._passives.set(pid, Math.min(5, cur + 1));
      if (pid === 'titanium_stud') {
        this._heroMaxHp = Math.round(this._heroMaxHp * 1.18);
        this._heroHp = Math.min(this._heroMaxHp, this._heroHp + Math.round(this._heroMaxHp * 0.25));
      }
      audioManager.playGarageSnap(false);
    } else if (offer.kind === 'utility') {
      if (offer.id === 'overclock_nitro') {
        this._nitroTimer = Math.max(this._nitroTimer, 8.0);
        this._particles.magnetizeAll(this._heroPos);
      } else if (offer.id === 'emergency_plating') {
        this._heroHp = Math.min(this._heroMaxHp, this._heroHp + Math.round(this._heroMaxHp * 0.35));
        this._shieldCooldown = 0;
      } else {
        this._heroHp = Math.min(this._heroMaxHp, this._heroHp + Math.round(this._heroMaxHp * 0.45));
        this._particles.magnetizeAll(this._heroPos);
      }
      audioManager.playFanfare('levelup');
    }

    this._levelUpPending = false;
    this._updateHeroVisualEvolution();
    this._paused = false;
    if (!this._native) this._lastTimeMs = performance.now();
    if (this._pendingXpQueue > 0) {
      const queued = this._pendingXpQueue;
      this._pendingXpQueue = 0;
      this._gainXP(queued);
    }
    this._emitHud();
  }

  public generateRogueOffers(): RogueOffer[] {
    const pool: RogueOffer[] = [];

    // Check if any Awakened Superweapon Evolution is ready! (Lv.5 weapon + Lv.1 matching passive)
    for (const w of Object.values(WEAPONS)) {
      if (this._evolutions.has(w.evolutionId)) continue;
      const wLv = this._weapons.get(w.id) || 0;
      const pLv = this._passives.get(w.evolvedPassive) || 0;
      if (wLv >= 5 && pLv >= 1) {
        pool.push({
          kind: 'evolution',
          id: w.evolutionId,
          name: w.evolutionName,
          subtitle: '★ 觉醒超武合成 ★',
          desc: w.evolutionDesc,
          icon: w.icon,
          accent: '#facc15',
          currentLevel: 5,
          nextLevel: 6,
          tag: '超武觉醒',
        });
      }
    }

    for (const w of Object.values(WEAPONS)) {
      const lv = this._weapons.get(w.id) || 0;
      if (lv === 0 && this._weapons.size >= 4) continue; // Cap active weapon slots at 4 to enforce build commitment
      if (lv < w.maxLevel) {
        const pairHave = (this._passives.get(w.evolvedPassive) || 0) > 0;
        pool.push({
          kind: 'weapon',
          id: w.id,
          name: w.name,
          subtitle: lv === 0 ? '新主武器解锁' : `Lv.${lv} → Lv.${lv + 1}`,
          desc: w.shortDesc,
          icon: w.icon,
          accent: w.accent,
          currentLevel: lv,
          nextLevel: lv + 1,
          tag: pairHave ? `配对可觉醒·${w.evolutionName}` : undefined,
        });
      }
    }

    for (const p of Object.values(PASSIVES)) {
      const lv = this._passives.get(p.id) || 0;
      if (lv === 0 && this._passives.size >= 4) continue; // Cap active passive slots at 4
      if (lv < p.maxLevel) {
        const wLv = this._weapons.get(p.pairsWith) || 0;
        pool.push({
          kind: 'passive',
          id: p.id,
          name: p.name,
          subtitle: lv === 0 ? '新被动组件' : `Lv.${lv} → Lv.${lv + 1}`,
          desc: p.shortDesc,
          icon: p.icon,
          accent: p.accent,
          currentLevel: lv,
          nextLevel: lv + 1,
          tag: wLv > 0 ? `契合 ${WEAPONS[p.pairsWith].name}` : undefined,
        });
      }
    }

    // Prioritize any ready evolution first, then Fisher-Yates shuffle remaining
    const evolutions = pool.filter((o) => o.kind === 'evolution');
    const rest = pool.filter((o) => o.kind !== 'evolution');
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(this._rand() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    const chosen = [...evolutions, ...rest].slice(0, 3);

    const utilityPool: RogueOffer[] = [
      {
        kind: 'utility',
        id: 'repair_magnet',
        name: '战地纳米补给箱',
        subtitle: '即时强化',
        desc: '立即回复 45% 战车生命并磁吸全场所有散落积木！',
        icon: './assets/pickups/medkit.webp',
        accent: '#22c55e',
        currentLevel: 1,
        nextLevel: 1,
        tag: '补给',
      },
      {
        kind: 'utility',
        id: 'overclock_nitro',
        name: '过载氮气涡轮',
        subtitle: '战术增益',
        desc: '立即获得 8 秒极速过载并触发一次全场磁吸！',
        icon: './assets/pickups/magnet.webp',
        accent: '#38bdf8',
        currentLevel: 1,
        nextLevel: 1,
        tag: '增益',
      },
      {
        kind: 'utility',
        id: 'emergency_plating',
        name: '应急复合装甲',
        subtitle: '护盾加固',
        desc: '立即补充 35% 生命并重置六边盾冷却！',
        icon: './assets/cards/skill_hex_shield.webp',
        accent: '#facc15',
        currentLevel: 1,
        nextLevel: 1,
        tag: '防护',
      },
    ];
    for (const u of utilityPool) {
      if (chosen.length >= 3) break;
      if (!chosen.some((c) => c.id === u.id)) chosen.push(u);
    }
    return chosen;
  }

  private _updateHeroVisualEvolution(): void {
    const tier =
      this._evolutions.size > 0 || this._level >= 8
        ? 3
        : this._level >= 4
        ? 2
        : 1;
    // Reveal shoulder pods at T3, golden crown at T4!
    if (this._heroRig.evolutionPods[0]) this._heroRig.evolutionPods[0].visible = tier >= 2;
    if (this._heroRig.evolutionPods[1]) this._heroRig.evolutionPods[1].visible = tier >= 2;
    if (this._heroRig.evolutionPods[2]) this._heroRig.evolutionPods[2].visible = tier >= 3;

    const droneLv = this._weapons.get('attack_drone') || 0;
    const activeDrones = this._evolutions.has('swarm_mothership')
      ? 4
      : droneLv > 0
      ? Math.min(3, 1 + Math.floor(droneLv / 2))
      : 0;
    this._heroRig.droneNodes.forEach((d, i) => {
      d.visible = i < activeDrones;
    });
  }

  private _startWave(index: number): void {
    this._waveIndex = index;
    const wave = this._stage.waves[index];
    if (!wave) return;

    const half = this._stage.arenaHalfSize - 1.8;
    const customSpawns = this._stage.enemySpawns;
    let spawnCursor = 0;
    for (const grp of wave.enemies) {
      for (let i = 0; i < grp.count; i++) {
        let sx = 0;
        let sz = 0;
        if (customSpawns && customSpawns.length > 0) {
          const sp = customSpawns[spawnCursor % customSpawns.length];
          spawnCursor++;
          sx = sp.x + (this._rand() - 0.5) * 1.4;
          sz = sp.z + (this._rand() - 0.5) * 1.4;
        } else {
          const edge = Math.floor(this._rand() * 4);
          if (edge === 0) {
            sx = (this._rand() * 2 - 1) * half;
            sz = -half;
          } else if (edge === 1) {
            sx = (this._rand() * 2 - 1) * half;
            sz = half;
          } else if (edge === 2) {
            sx = -half;
            sz = (this._rand() * 2 - 1) * half;
          } else {
            sx = half;
            sz = (this._rand() * 2 - 1) * half;
          }
        }
        // Keep a fair spawn buffer from hero on BOTH axes (radial push if too close)
        const hdx = sx - this._heroPos.x;
        const hdz = sz - this._heroPos.z;
        const hd = Math.hypot(hdx, hdz);
        if (hd < 8.0) {
          const ang = hd > 0.05 ? Math.atan2(hdz, hdx) : this._rand() * Math.PI * 2;
          sx = Math.max(-half, Math.min(half, this._heroPos.x + Math.cos(ang) * 9.0));
          sz = Math.max(-half, Math.min(half, this._heroPos.z + Math.sin(ang) * 9.0));
        }
        this._spawnEnemy(grp.type, sx, sz, grp.hpScale || 1);
      }
    }

    if (wave.spawnAirdrop) {
      this._spawnPickup('airdrop', (this._rand() - 0.5) * 10, (this._rand() - 0.5) * 10);
      this._callbacks.onToast('📦 战地空投补给箱正在降落！', 'cyan');
    }

    if (wave.spawnBoss && this._stage.boss) {
      this._spawnBoss(this._stage.boss);
    } else if (index > 0) {
      this._callbacks.onToast(`⚔️ 第 ${index + 1} / ${this._stage.waves.length} 波敌军来袭！`, 'cyan');
    }
    this._emitHud();
  }

  private _spawnEnemy(archetype: EnemyArchetype, x: number, z: number, hpScale = 1): void {
    const chMult = 1 + this._stage.chapterIndex * 0.22 + (this._stage.stageNumber - 1) * 0.1;
    const stats: Record<
      EnemyArchetype,
      { hp: number; armor: number; speed: number; fire: number; dmg: number; radius: number; elite?: boolean }
    > = {
      scout_red: { hp: 58, armor: 4, speed: 3.9, fire: 2.1, dmg: 14, radius: 1.05 },
      striker_purple: { hp: 78, armor: 6, speed: 3.4, fire: 1.75, dmg: 18, radius: 1.1 },
      heavy_orange: { hp: 165, armor: 14, speed: 2.35, fire: 2.3, dmg: 24, radius: 1.35 },
      flanker_green: { hp: 52, armor: 2, speed: 5.1, fire: 1.85, dmg: 13, radius: 1.0 },
      bomber_yellow: { hp: 64, armor: 3, speed: 5.6, fire: 99, dmg: 32, radius: 1.05 },
      elite_gold: { hp: 280, armor: 16, speed: 3.0, fire: 1.45, dmg: 24, radius: 1.45, elite: true },
      shark_cruiser: { hp: 115, armor: 10, speed: 4.3, fire: 1.7, dmg: 20, radius: 1.2 },
      dino_raptor: { hp: 105, armor: 8, speed: 5.2, fire: 1.6, dmg: 21, radius: 1.15 },
    };
    const st = stats[archetype];
    const rig = buildEnemyTankRig(archetype);
    rig.root.position.set(x, 0, z);
    this._scene.add(rig.root);

    const maxHp = Math.round(st.hp * chMult * hpScale);
    this._enemies.push({
      id: this._nextEntityId++,
      archetype,
      rig,
      pos: new THREE.Vector3(x, 0, z),
      hp: maxHp,
      maxHp,
      armor: st.armor,
      speed: st.speed,
      fireCd: 0.7 + this._rand() * st.fire,
      fireInterval: st.fire,
      bulletDamage: Math.round(st.dmg * (1 + this._stage.chapterIndex * 0.12)),
      radius: st.radius,
      flashTimer: 0,
      stunTimer: 0,
      isElite: !!st.elite,
    });
  }

  private _spawnBoss(bp: BossBlueprint): void {
    const rig = buildBossRig(bp);
    const startPos = new THREE.Vector3(0, 0, -this._stage.arenaHalfSize + 4.2);
    rig.root.position.copy(startPos);
    this._scene.add(rig.root);

    const parts: BossPartState[] = bp.parts.map((p) => {
      const mhp = Math.round(bp.coreHP * p.hpRatio);
      return {
        id: p.id,
        name: p.name,
        role: p.role,
        hp: mhp,
        maxHp: mhp,
        armor: p.armor,
        destroyed: false,
        flashTimer: 0,
        localOffset: new THREE.Vector3(p.offset[0], p.offset[1], p.offset[2]).multiplyScalar(bp.scale * 0.78),
        hitRadius: Math.max(p.size[0], p.size[2]) * 0.58 * bp.scale,
        halfW: p.size[0] * 0.5 * bp.scale,
        halfD: p.size[2] * 0.5 * bp.scale,
      };
    });

    this._boss = {
      id: this._nextEntityId++,
      bp,
      rig,
      pos: startPos,
      yaw: 0,
      hp: bp.coreHP,
      maxHp: bp.coreHP,
      phase: 1,
      introTimer: 1.4,
      attackTimer: 1.6,
      spiralAngle: 0,
      brokenLegs: 0,
      paralyzedTimer: 0,
      flashTimer: 0,
      parts,
    };

    audioManager.playBossAlarm();
    audioManager.playBgm('boss');
    this._addTrauma(0.5);
    this._callbacks.onBossIntro(bp);
  }

  private _spawnPickup(kind: PickupEntity['kind'], x: number, z: number): void {
    const g = new THREE.Group();
    const colorMap: Record<PickupEntity['kind'], number> = {
      airdrop: 0xef4444,
      medkit: 0x22c55e,
      magnet: 0x3b82f6,
      blueprint: 0xfacc15,
      nitro: 0xf97316,
    };
    const box = createStuddedBrick(0.9, 0.72, 0.9, createPlasticMaterial(colorMap[kind], 'abs', colorMap[kind], 0.45), 2, 2);
    box.position.y = 0.42;
    g.add(box);

    if (kind === 'airdrop') {
      const chute = new THREE.Mesh(
        new THREE.SphereGeometry(1.1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        createPlasticMaterial(0xf8fafc, 'abs')
      );
      chute.position.y = 2.0;
      g.add(chute);
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.0, 20),
      new THREE.MeshBasicMaterial({
        color: colorMap[kind],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);

    const startY = kind === 'airdrop' ? 11.5 : 0.6;
    g.position.set(x, startY, z);
    this._scene.add(g);

    this._pickups.push({
      id: this._nextEntityId++,
      kind,
      mesh: g,
      pos: new THREE.Vector3(x, 0, z),
      fallY: startY,
      age: 0,
    });
  }

  // WeChat shares one WebGL surface and one frame scheduler with the rally.
  // Its offscreen buffer is not preserved across composited frames.
  public renderNative(dt: number) {
    if (!this._native || this._disposed) return;
    const { width, height } = this._native.size();
    if (this._camera.aspect !== width / height) this._onResize();
    this._needsStaticRender = true;
    this._loop(this._lastTimeMs + dt * 1000);
  }

  private _loop = (nowMs: number) => {
    if (this._disposed) return;
    if (!this._native) this._rafId = requestAnimationFrame(this._loop);

    const wallDt = Math.max(0.001, (nowMs - this._lastTimeMs) / 1000);
    const rawDt = Math.min(0.05, wallDt);
    this._lastTimeMs = nowMs;

    if (!this._paused && !this._ended) {
      let dt = rawDt;
      if (this._hitstopTimer > 0) {
        this._hitstopTimer = Math.max(0, this._hitstopTimer - rawDt);
        dt = rawDt * 0.05; // Authentic bullet-time hitstop freeze!
      }
      this._realElapsedSec += wallDt;
      this._stepSimulation(dt, rawDt);
      this._renderer.render(this._scene, this._camera);
    } else if (this._needsStaticRender) {
      this._needsStaticRender = false;
      this._renderer.render(this._scene, this._camera);
    }
  };

  private _stepSimulation(dt: number, rawDt: number): void {
    this._elapsedSec += dt;

    this._updateHero(dt);
    if (this._ended) return;
    this._updateCoopP2(dt);
    this._updateWeapons(dt);
    this._updateEnemies(dt);
    if (this._ended) return;
    this._updateBoss(dt);
    if (this._ended) return;
    this._updateProjectiles(dt);
    if (this._ended) return;
    this._updateLasers(dt);
    this._updateHazards(dt);
    if (this._ended) return;
    this._updatePickups(dt);
    this._updateMeteors(dt);
    if (this._ended) return;

    // 300-brick physical bounce & quadratic Bezier magnet tornado!
    const magnetLv = this._passives.get('magnet_coil') || 0;
    const magnetRadius = (4.4 + this._buildStats.magnetBonus) * (1 + magnetLv * 0.28);
    this._particles.update(dt, this._heroPos, magnetRadius, this._stage.arenaHalfSize, (xp, isGold) => {
      this._bricksCollected += isGold ? 3 : 1;
      const xpVal = Math.round(xp * (1 + magnetLv * 0.15) * this._crystalGreedMult);
      if (!this._paused && !this._ended) {
        this._gainXP(xpVal);
      } else if (!this._ended) {
        this._pendingXpQueue += xpVal;
      }
      audioManager.playBrickPickup(isGold);
    });
    if (this._ended || this._paused) return;

    // Wave progression check (with 0.85s victory brick-collection window after final kill)
    if (this._enemies.length === 0 && !this._boss) {
      if (this._waveIndex + 1 >= this._stage.waves.length) {
        if (!this._pendingVictory) {
          this._pendingVictory = true;
          this._victoryDelay = 0.85;
          this._particles.magnetizeAll(this._heroPos);
        } else {
          this._victoryDelay -= dt;
          if (this._victoryDelay <= 0) {
            this._pendingVictory = false;
            this._finishBattle(true);
            return;
          }
        }
      } else if (!this._pendingNextWave) {
        this._pendingNextWave = true;
        this._waveClearDelay = 1.4;
        this._particles.magnetizeAll(this._heroPos);
      } else {
        this._waveClearDelay -= dt;
        if (this._waveClearDelay <= 0) {
          this._pendingNextWave = false;
          this._startWave(this._waveIndex + 1);
        }
      }
    }

    // Animate diorama extras
    if (this._baseCoreMesh) {
      this._baseCoreMesh.beacon.rotation.y += dt * 1.8;
      this._baseCoreMesh.ring.scale.setScalar(1 + Math.sin(this._elapsedSec * 4) * 0.08);
    }
    for (const fl of this._biome.ambientFloaters) {
      fl.position.y += Math.sin(this._elapsedSec * 1.4 + fl.position.x) * dt * 0.35;
    }

    // Low HP vignette & audio tension filter
    const lowHp =
      this._heroHp / this._heroMaxHp < 0.26 ||
      (this._stage.hasBaseCore && this._baseHp / this._baseMaxHp < 0.26);
    this._vignetteEl?.classList.toggle('danger-active', lowHp);
    audioManager.setLowHpTension(lowHp);

    this._updateCamera(rawDt);

    this._hudEmitTimer += rawDt;
    if (this._hudEmitTimer >= 0.08) {
      this._hudEmitTimer = 0;
      this._emitHud();
    }
  }

  private _updateHero(dt: number): void {
    // Passive micro-repair regen from Garage module
    if (this._buildStats.regenBonus > 0 && this._heroHp < this._heroMaxHp) {
      this._heroHp = Math.min(this._heroMaxHp, this._heroHp + this._buildStats.regenBonus * dt);
    }
    if (this._heroInvulnTimer > 0) this._heroInvulnTimer = Math.max(0, this._heroInvulnTimer - dt);
    if (this._nitroTimer > 0) this._nitroTimer = Math.max(0, this._nitroTimer - dt);

    // Hit flash reset
    if (this._heroFlashTimer > 0) {
      this._heroFlashTimer -= dt;
      if (this._heroFlashTimer <= 0) {
        this._heroRig.flashMaterials.forEach((m) => m.emissive.setHex(0x000000));
      }
    }

    // Spring parabolic vaulting over obstacles!
    if (this._springJump.active) {
      this._springJump.t += dt / 0.42;
      const t = Math.min(1, this._springJump.t);
      this._heroPos.lerpVectors(this._springJump.start, this._springJump.end, t);
      const arcY = Math.sin(t * Math.PI) * 3.3;
      this._heroRig.root.position.set(this._heroPos.x, arcY, this._heroPos.z);
      if (t >= 1) {
        this._springJump.active = false;
        this._heroRig.root.position.y = 0;
        this._addTrauma(0.16);
        this._particles.spawnShockRing(this._heroPos, 0xfacc15, 0.6, 3.8, 0.32);
        // Landing slam damages nearby enemies (reverse iteration safe against splice)
        for (let i = this._enemies.length - 1; i >= 0; i--) {
          const en = this._enemies[i];
          if (en.pos.distanceTo(this._heroPos) <= 3.6) {
            this._damageEnemy(en, this._getBaseAtk() * 1.4, 0.3, false);
          }
        }
      }
      return;
    }

    // Movement vector (WASD + Touch Left Stick)
    let mx = this._touchMove.x;
    let mz = this._touchMove.y;
    if (this._keys.has('KeyW') || (this._coopMode !== 'local_2p' && this._keys.has('ArrowUp'))) mz -= 1;
    if (this._keys.has('KeyS') || (this._coopMode !== 'local_2p' && this._keys.has('ArrowDown'))) mz += 1;
    if (this._keys.has('KeyA') || (this._coopMode !== 'local_2p' && this._keys.has('ArrowLeft'))) mx -= 1;
    if (this._keys.has('KeyD') || (this._coopMode !== 'local_2p' && this._keys.has('ArrowRight'))) mx += 1;

    const len = Math.hypot(mx, mz);
    const speedBoost = (this._nitroTimer > 0 ? 1.38 : 1.0) * (this._keys.has('ShiftLeft') ? 1.18 : 1.0);
    const moveSpeed = this._buildStats.moveSpeed * speedBoost;

    if (len > 0.05) {
      mx /= len;
      mz /= len;
      this._heroPos.x += mx * moveSpeed * dt;
      this._heroPos.z += mz * moveSpeed * dt;

      const targetYaw = Math.atan2(mx, mz);
      this._heroYaw = this._lerpAngle(this._heroYaw, targetYaw, dt * (this._buildStats.driftTurnRate / 28));

      // Leave fading rubber tread tracks on the LEGO baseplate!
      this._treadTimer += dt;
      if (this._treadTimer >= 0.09) {
        this._treadTimer = 0;
        this._particles.spawnGroundDecal(this._heroPos.x, this._heroPos.z, 0x1e293b, 0.45, 5.2);
      }
    }

    this._clampAndCollideWorld(this._heroPos, 1.15);
    this._heroRig.root.position.set(this._heroPos.x, 0, this._heroPos.z);
    this._heroRig.root.rotation.y = this._heroYaw;

    // Thruster flames & Atlantis propellers
    const movingScale = len > 0.05 ? 1.55 : 0.65;
    for (let i = 0; i < this._heroRig.thrusterFlames.length; i++) {
      this._heroRig.thrusterFlames[i].scale.z =
        movingScale + Math.sin(this._elapsedSec * 28 + i * 2) * 0.25;
    }
    for (const p of this._heroRig.propellers) p.rotation.z += dt * (len > 0.05 ? 18 : 7);

    // Aiming: Touch Right Stick > Mouse Ground Raycast > Auto-Nearest Smart Aim!
    let aimDirX = Math.sin(this._turretYaw);
    let aimDirZ = Math.cos(this._turretYaw);
    let manualAim = false;

    if (this._touchAim.lengthSq() > 0.08) {
      aimDirX = this._touchAim.x;
      aimDirZ = this._touchAim.y;
      manualAim = true;
    } else if (this._mouseMoved) {
      this._raycaster.setFromCamera(this._mouseNdc, this._camera);
      if (this._raycaster.ray.intersectPlane(this._groundPlane, this._aimWorldPt)) {
        const dx = this._aimWorldPt.x - this._heroPos.x;
        const dz = this._aimWorldPt.z - this._heroPos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.25) {
          aimDirX = dx / d;
          aimDirZ = dz / d;
          manualAim = true;
        }
      }
    }

    // 12° Smart Aim Assist (snaps cleanly onto closest threat or Boss weakpoint within 12° cone, or auto-tracks when no manual aim)
    const assisted = this._applySmartAimAssist(aimDirX, aimDirZ, manualAim ? 12 : 180);
    const desiredWorldTurretYaw = Math.atan2(assisted.x, assisted.z);
    this._turretYaw = this._lerpAngle(this._turretYaw, desiredWorldTurretYaw, dt * 16);
    this._heroRig.turretPivot.rotation.y = this._turretYaw - this._heroYaw;

    // Barrel spring recoil & 3.5° chassis pitch kick decay
    if (this._barrelRecoil > 0) {
      this._barrelRecoil = Math.max(0, this._barrelRecoil - dt * 7.2);
      this._heroRig.barrelGroup.position.z = 0.65 - this._barrelRecoil * 0.24;
    }
    if (this._chassisKick > 0) {
      this._chassisKick = Math.max(0, this._chassisKick - dt * 6.5);
      this._heroRig.chassisTilt.rotation.x = -this._chassisKick * ((3.5 * Math.PI) / 180);
    }

    // Hex Shield tick
    if (this._shieldCooldown > 0) {
      this._shieldCooldown = Math.max(0, this._shieldCooldown - dt);
    }
    if (this._shieldActive) {
      this._shieldElapsed += dt;
      const pop = Math.min(1, this._shieldElapsed / 0.1);
      this._heroRig.hexShield.scale.setScalar(0.3 + pop * 0.7);
      const shieldMat = this._heroRig.hexShield.material as THREE.MeshBasicMaterial;
      // Golden glow during 0.25s parry window -> cyan energy afterward!
      if (this._shieldElapsed <= this._parryWindow) {
        shieldMat.color.setHex(0xfde047);
        shieldMat.opacity = 0.96;
      } else {
        shieldMat.color.setHex(this._skin.shieldColor);
        shieldMat.opacity = 0.68 + Math.sin(this._elapsedSec * 18) * 0.1;
      }
      if (this._shieldElapsed >= this._shieldDuration) {
        this._shieldActive = false;
        this._heroRig.hexShield.visible = false;
        if (this._combinerState !== 'combined') {
          this._heroRig.thunderDome.visible = false;
        }
      }
    }
  }

  private _updateCoopP2(dt: number): void {
    if (!this._p2Rig) return;

    if (this._combinerState === 'combined') {
      this._combinerTimer -= dt;
      // Dock rigidly to right side of P1!
      const rightX = Math.cos(this._heroYaw) * 1.95;
      const rightZ = -Math.sin(this._heroYaw) * 1.95;
      this._p2Pos.set(this._heroPos.x + rightX, 0, this._heroPos.z + rightZ);
      this._p2Yaw = this._heroYaw;
      this._p2Rig.root.position.copy(this._p2Pos);
      this._p2Rig.root.rotation.y = this._p2Yaw;

      // Golden lightning arc bridging P1 & P2
      if (this._lightningArc) {
        this._lightningArc.visible = true;
        this._lightningArc.position.set(
          (this._heroPos.x + this._p2Pos.x) * 0.5,
          0.95,
          (this._heroPos.z + this._p2Pos.z) * 0.5
        );
        this._lightningArc.rotation.y = this._heroYaw;
        this._lightningArc.scale.y = 0.7 + Math.sin(this._elapsedSec * 45) * 0.5;
      }

      // P2 independently targets nearest threat & unleashes rapid dual salvo!
      const tgt = this._findNearestTarget(this._p2Pos, 24);
      if (tgt) {
        this._p2TurretYaw = Math.atan2(tgt.x - this._p2Pos.x, tgt.z - this._p2Pos.z);
        this._p2Rig.turretPivot.rotation.y = this._p2TurretYaw - this._p2Yaw;
        this._combinerSalvoCd -= dt;
        if (this._combinerSalvoCd <= 0) {
          this._combinerSalvoCd = 0.16;
          this._fireHeroBolt(
            this._p2Pos.clone().add(new THREE.Vector3(0, 1.0, 0)),
            Math.sin(this._p2TurretYaw),
            Math.cos(this._p2TurretYaw),
            this._getBaseAtk() * 0.85,
            0xfacc15,
            1
          );
          audioManager.playPlasmaShot(false);
        }
      }

      if (this._combinerTimer <= 0) {
        this._combinerState = 'separated';
        if (this._lightningArc) this._lightningArc.visible = false;
        if (!this._shieldActive) this._heroRig.thunderDome.visible = false;
        this._callbacks.onToast('合体时间结束，双车分离编队！', 'cyan');
      }
      return;
    }

    // Separated state: Local 2P Arrows OR Smart AI Wingman!
    if (this._coopMode === 'local_2p') {
      let mx = 0;
      let mz = 0;
      if (this._keys.has('ArrowUp')) mz -= 1;
      if (this._keys.has('ArrowDown')) mz += 1;
      if (this._keys.has('ArrowLeft')) mx -= 1;
      if (this._keys.has('ArrowRight')) mx += 1;
      const l = Math.hypot(mx, mz);
      if (l > 0.05) {
        this._p2Pos.x += (mx / l) * 7.6 * dt;
        this._p2Pos.z += (mz / l) * 7.6 * dt;
        this._p2Yaw = this._lerpAngle(this._p2Yaw, Math.atan2(mx, mz), dt * 10);
      }
    } else {
      // Smart AI Wingman orbits hero and flanks enemies
      const desiredX = this._heroPos.x + Math.cos(this._elapsedSec * 0.9) * 3.8;
      const desiredZ = this._heroPos.z + Math.sin(this._elapsedSec * 0.9) * 3.8;
      const dx = desiredX - this._p2Pos.x;
      const dz = desiredZ - this._p2Pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.4) {
        const sp = Math.min(7.5, d * 2.5);
        this._p2Pos.x += (dx / d) * sp * dt;
        this._p2Pos.z += (dz / d) * sp * dt;
        this._p2Yaw = this._lerpAngle(this._p2Yaw, Math.atan2(dx, dz), dt * 8);
      }
    }

    this._clampAndCollideWorld(this._p2Pos, 1.05);
    this._p2Rig.root.position.copy(this._p2Pos);
    this._p2Rig.root.rotation.y = this._p2Yaw;

    // P2 Auto-fires at nearest enemy
    const tgt = this._findNearestTarget(this._p2Pos, 18);
    this._p2FireCd -= dt;
    if (tgt) {
      this._p2TurretYaw = Math.atan2(tgt.x - this._p2Pos.x, tgt.z - this._p2Pos.z);
      this._p2Rig.turretPivot.rotation.y = this._p2TurretYaw - this._p2Yaw;
      if (this._p2FireCd <= 0) {
        this._p2FireCd = 0.55;
        this._fireHeroBolt(
          this._p2Pos.clone().add(new THREE.Vector3(0, 1.0, 0)),
          Math.sin(this._p2TurretYaw),
          Math.cos(this._p2TurretYaw),
          this._getBaseAtk() * 0.55,
          0xf87171,
          0
        );
      }
    }

    // Auto-combine if synergy 100% and close within 2.9m!
    if (this._synergyEnergy >= 100 && this._p2Pos.distanceTo(this._heroPos) <= 2.9) {
      this.triggerCoopCombine();
    }
  }

  private _updateWeapons(dt: number): void {
    const wantsFire =
      this._autoFire || this._mouseDown || this._touchAim.lengthSq() > 0.08 || this._combinerState === 'combined';
    if (!wantsFire) return;

    const gyroLv = this._passives.get('gyro_block') || 0;
    const batLv = this._passives.get('battery_pack') || 0;
    const crystalLv = this._passives.get('crystal_brick') || 0;
    const powderLv = this._passives.get('powder_keg') || 0;

    const rateMult =
      1 +
      this._buildStats.fireRateBonus +
      gyroLv * 0.14 +
      (this._combinerState === 'combined' ? 0.45 : 0) +
      (this._nitroTimer > 0 ? 0.25 : 0);
    const cdFactor = Math.max(0.45, 1 - batLv * 0.11);
    const baseAtk = this._getBaseAtk();

    const aimX = Math.sin(this._turretYaw);
    const aimZ = Math.cos(this._turretYaw);
    const perpX = Math.cos(this._turretYaw);
    const perpZ = -Math.sin(this._turretYaw);

    // 1. Twin Rapid Cannon -> Evolved: Storm Gatling Matrix
    const cannonLv = this._weapons.get('twin_cannon') || 0;
    if (cannonLv > 0) {
      this._weaponCds.twin_cannon -= dt;
      if (this._weaponCds.twin_cannon <= 0) {
        const evolved = this._evolutions.has('storm_gatling');
        const baseCd = Math.max(0.11, (WEAPONS.twin_cannon.baseCooldown - (cannonLv - 1) * 0.032) / rateMult);
        this._weaponCds.twin_cannon = evolved ? baseCd * 0.52 : baseCd;
        this._cannonShotCounter++;

        const dmg = baseAtk * (0.95 + (cannonLv - 1) * 0.18);
        const isMega5th = evolved && this._cannonShotCounter % 5 === 0;
        const muzzleY = 1.1;

        if (isMega5th) {
          // Piercing blue-flame mega shell!
          const origin = new THREE.Vector3(
            this._heroPos.x + aimX * 1.4,
            muzzleY,
            this._heroPos.z + aimZ * 1.4
          );
          this._fireHeroBolt(origin, aimX, aimZ, dmg * 2.5, 0x38bdf8, 6, 0.55, 32, true);
          audioManager.playPlasmaShot(true);
          this._addTrauma(0.08);
        } else {
          for (const side of [-0.28, 0.28]) {
            const origin = new THREE.Vector3(
              this._heroPos.x + aimX * 1.35 + perpX * side,
              muzzleY,
              this._heroPos.z + aimZ * 1.35 + perpZ * side
            );
            this._fireHeroBolt(
              origin,
              aimX,
              aimZ,
              dmg * 0.62,
              side < 0 ? 0x38bdf8 : 0xf97316,
              crystalLv >= 3 ? 1 : 0,
              0.25,
              26
            );
          }
          audioManager.playPlasmaShot(false);
          this._addTrauma(0.035);
        }
        this._barrelRecoil = 1.0;
        this._chassisKick = 1.0;
      }
    }

    // 2. Prism Laser -> Evolved: Rainbow Death Net (splits into 3 refracting beams!)
    const laserLv = this._weapons.get('prism_laser') || 0;
    if (laserLv > 0) {
      this._weaponCds.prism_laser -= dt;
      if (this._weaponCds.prism_laser <= 0) {
        const evolved = this._evolutions.has('rainbow_death_net');
        this._weaponCds.prism_laser = (WEAPONS.prism_laser.baseCooldown - (laserLv - 1) * 0.14) * cdFactor;
        const range = 16 * (1 + crystalLv * 0.18);
        const tgt = this._findNearestTarget(this._heroPos, range);
        if (tgt) {
          const dmg = baseAtk * (1.35 + (laserLv - 1) * 0.28) * (evolved ? 1.35 : 1);
          this._fireLaserRay(this._heroPos, tgt, dmg, evolved ? 0x22d3ee : 0xc084fc, evolved ? 3 : 1);
          audioManager.playPrismLaser();
        }
      }
    }

    // 3. Cluster Bomb Mortar -> Evolved: Carpet Brick Raid (8 bouncing mini-mines!)
    const bombLv = this._weapons.get('cluster_bomb') || 0;
    if (bombLv > 0) {
      this._weaponCds.cluster_bomb -= dt;
      if (this._weaponCds.cluster_bomb <= 0) {
        this._weaponCds.cluster_bomb = (WEAPONS.cluster_bomb.baseCooldown - (bombLv - 1) * 0.18) * cdFactor;
        const tgt = this._findNearestTarget(this._heroPos, 17);
        const dirX = tgt ? (tgt.x - this._heroPos.x) : aimX;
        const dirZ = tgt ? (tgt.z - this._heroPos.z) : aimZ;
        const l = Math.hypot(dirX, dirZ) || 1;
        const dmg = baseAtk * (1.8 + (bombLv - 1) * 0.35) * (1 + powderLv * 0.16);
        const origin = this._heroPos.clone().add(new THREE.Vector3(0, 1.35, 0));
        this._fireHeroBolt(origin, dirX / l, dirZ / l, dmg, 0xef4444, 0, 0.42, 16, false, true);
        audioManager.playPlasmaShot(true);
      }
    }

    // 4. Orbiting Attack Drones -> Evolved: Swarm Mothership (4 drones + bullet interception!)
    const droneLv = this._weapons.get('attack_drone') || 0;
    if (droneLv > 0) {
      const evolved = this._evolutions.has('swarm_mothership');
      const count = evolved ? 4 : Math.min(3, 1 + Math.floor(droneLv / 2));
      this._droneAngle += dt * (evolved ? 3.8 : 2.5);
      for (let i = 0; i < count; i++) {
        const a = this._droneAngle + (i / count) * Math.PI * 2;
        const dn = this._heroRig.droneNodes[i];
        if (dn) {
          dn.visible = true;
          dn.position.set(Math.cos(a) * 2.55, 1.65 + Math.sin(this._elapsedSec * 5 + i) * 0.18, Math.sin(a) * 2.55);
          dn.rotation.y = -a;
        }
      }
      // Evolved drones intercept enemy bullets nearby!
      if (evolved) {
        for (let i = this._projectiles.length - 1; i >= 0; i--) {
          const p = this._projectiles[i];
          if (!p.fromHero && p.pos.distanceTo(this._heroPos) <= 3.3) {
            this._particles.spawnShockRing(p.pos, 0x4ade80, 0.2, 1.0, 0.18);
            this._scene.remove(p.mesh);
            (p.mesh.material as THREE.Material).dispose();
            this._projectiles.splice(i, 1);
          }
        }
      }
      this._weaponCds.attack_drone -= dt;
      if (this._weaponCds.attack_drone <= 0) {
        this._weaponCds.attack_drone = (WEAPONS.attack_drone.baseCooldown - (droneLv - 1) * 0.08) * cdFactor;
        const tgt = this._findNearestTarget(this._heroPos, 15);
        if (tgt) {
          for (let i = 0; i < count; i++) {
            const dn = this._heroRig.droneNodes[i];
            if (!dn) continue;
            const wp = new THREE.Vector3();
            dn.getWorldPosition(wp);
            const dx = tgt.x - wp.x;
            const dz = tgt.z - wp.z;
            const l = Math.hypot(dx, dz) || 1;
            this._fireHeroBolt(wp, dx / l, dz / l, baseAtk * (0.55 + droneLv * 0.1), 0x4ade80, 0, 0.18, 28);
          }
        }
      }
    }

    // 5. Heavy Railgun -> Evolved: Supernova Railgun (gold-blue ion beam + shrapnel!)
    const railLv = this._weapons.get('railgun') || 0;
    if (railLv > 0) {
      this._weaponCds.railgun -= dt;
      if (this._weaponCds.railgun <= 0) {
        const evolved = this._evolutions.has('supernova_railgun');
        this._weaponCds.railgun = (WEAPONS.railgun.baseCooldown - (railLv - 1) * 0.22) * cdFactor;
        const dmg = baseAtk * (2.5 + (railLv - 1) * 0.45) * (evolved ? 1.45 : 1);
        const endPt = new THREE.Vector3(
          this._heroPos.x + aimX * 24,
          1.1,
          this._heroPos.z + aimZ * 24
        );
        this._spawnBeamMesh(
          new THREE.Vector3(this._heroPos.x, 1.1, this._heroPos.z),
          endPt,
          evolved ? 0xfacc15 : 0x38bdf8,
          evolved ? 0.58 : 0.32,
          0.26
        );
        // Piercing line damage against every enemy & boss along the rail!
        this._applyLineDamage(this._heroPos, aimX, aimZ, 24, evolved ? 1.5 : 1.0, dmg, 0.85, evolved);
        audioManager.playPlasmaShot(true);
        this._addTrauma(evolved ? 0.22 : 0.12);
      }
    }
  }

  private _fireHeroBolt(
    origin: THREE.Vector3,
    dx: number,
    dz: number,
    damage: number,
    colorHex: number,
    pierce = 0,
    radius = 0.26,
    speed = 26,
    isRail = false,
    isCluster = false,
    isParryCounter = false
  ): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const mesh = new THREE.Mesh(isRail ? this._sharedRailGeo : this._sharedBulletGeo, mat);
    mesh.scale.setScalar(radius / 0.26);
    mesh.position.copy(origin);
    mesh.rotation.y = Math.atan2(dx, dz);
    this._scene.add(mesh);

    this._projectiles.push({
      mesh,
      pos: origin.clone(),
      vel: new THREE.Vector3(dx * speed, 0, dz * speed),
      fromHero: true,
      damage,
      armorPen: isRail || isParryCounter ? 1.0 : 0.15,
      pierce,
      radius,
      age: 0,
      maxAge: 1.6,
      isCluster,
      isParryCounter,
      isRail,
      hitIds: new Set(),
      hitHazards: new Set(),
    });
  }

  private _fireEnemyBolt(
    origin: THREE.Vector3,
    dx: number,
    dz: number,
    damage: number,
    speed: number,
    colorHex = 0xf43f5e,
    ownerEnemyId?: number
  ): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const mesh = new THREE.Mesh(this._sharedEnemyOrbGeo, mat);
    mesh.scale.setScalar(1.25);
    mesh.rotation.y = Math.atan2(dx, dz);
    mesh.position.copy(origin);
    this._scene.add(mesh);

    this._projectiles.push({
      mesh,
      pos: origin.clone(),
      vel: new THREE.Vector3(dx * speed, 0, dz * speed),
      fromHero: false,
      damage,
      armorPen: 0,
      pierce: 0,
      radius: 0.34,
      age: 0,
      maxAge: 3.4,
      ownerEnemyId,
      hitIds: new Set(),
      hitHazards: new Set(),
    });
  }

  private _fireLaserRay(
    from: THREE.Vector3,
    to: THREE.Vector3,
    damage: number,
    colorHex: number,
    refractCount: number
  ): void {
    const start = new THREE.Vector3(from.x, 1.15, from.z);
    const end = new THREE.Vector3(to.x, 1.15, to.z);
    this._spawnBeamMesh(start, end, colorHex, 0.24, 0.2);

    // Hit closest enemy or boss near `to`
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dz) || 1;
    this._applyLineDamage(from, dx / dist, dz / dist, dist + 1.5, 1.0, damage, 0.35, false);

    // Rainbow Death Net refracts into 3 extra rainbow beams to secondary targets!
    if (refractCount > 1) {
      const rainbow = [0xf43f5e, 0xfacc15, 0x22d3ee];
      const others = this._enemies
        .filter((e) => e.pos.distanceTo(to) > 0.6 && e.pos.distanceTo(to) < 12)
        .slice(0, 3);
      others.forEach((other, idx) => {
        this._spawnBeamMesh(
          end,
          new THREE.Vector3(other.pos.x, 1.15, other.pos.z),
          rainbow[idx % rainbow.length],
          0.18,
          0.22
        );
        this._damageEnemy(other, damage * 0.72, 0.4, false);
      });
    }
  }

  private _spawnBeamMesh(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex: number,
    thickness: number,
    duration: number
  ): void {
    const dist = start.distanceTo(end);
    if (dist < 0.1) return;
    const geo = new THREE.BoxGeometry(thickness, thickness, dist);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this._scene.add(mesh);
    this._lasers.push({ mesh, mat, age: 0, maxAge: duration });
  }

  private _applyLineDamage(
    origin: THREE.Vector3,
    dirX: number,
    dirZ: number,
    maxDist: number,
    width: number,
    damage: number,
    armorPen: number,
    spawnShrapnel: boolean
  ): void {
    // Check solid cover occlusion along the beam (rail/parry counters ignore cover)
    let clippedDist = maxDist;
    if (armorPen < 0.9) {
      for (const h of this._hazards) {
        if (h.destroyed) continue;
        if (h.kind === 'brick_wall' || h.kind === 'steel_block' || h.kind === 'watchtower') {
          const rx = h.pos.x - origin.x;
          const rz = h.pos.z - origin.z;
          const proj = rx * dirX + rz * dirZ;
          if (proj > 0 && proj < clippedDist) {
            const perp = Math.abs(rx * -dirZ + rz * dirX);
            if (perp <= h.radius + width * 0.4) {
              clippedDist = proj;
              this._damageHazard(h, damage * 0.5);
            }
          }
        }
      }
    }

    for (let i = this._enemies.length - 1; i >= 0; i--) {
      const en = this._enemies[i];
      const rx = en.pos.x - origin.x;
      const rz = en.pos.z - origin.z;
      const proj = rx * dirX + rz * dirZ;
      if (proj < 0 || proj > clippedDist) continue;
      const perp = Math.abs(rx * -dirZ + rz * dirX);
      if (perp <= en.radius + width) {
        this._damageEnemy(en, damage, armorPen, false);
        if (spawnShrapnel) {
          this._particles.spawnBrickExplosion(en.pos, 6, false, this._skin.fxPalette);
        }
      }
    }
    if (this._boss) {
      const boss = this._boss;
      const cosY = Math.cos(boss.yaw);
      const sinY = Math.sin(boss.yaw);
      let bestProj = clippedDist + 1;
      let hitPt: THREE.Vector3 | null = null;
      // Check living Boss parts first so lasers hit the actual part intersected along the ray
      for (const pt of boss.parts) {
        if (pt.destroyed) continue;
        const wx = boss.pos.x + pt.localOffset.x * cosY + pt.localOffset.z * sinY;
        const wz = boss.pos.z - pt.localOffset.x * sinY + pt.localOffset.z * cosY;
        const rx = wx - origin.x;
        const rz = wz - origin.z;
        const proj = rx * dirX + rz * dirZ;
        if (proj >= 0 && proj <= clippedDist && proj < bestProj) {
          const perp = Math.abs(rx * -dirZ + rz * dirX);
          if (perp <= pt.hitRadius + width) {
            bestProj = proj;
            hitPt = new THREE.Vector3(wx, 1.2, wz);
          }
        }
      }
      if (!hitPt) {
        const rx = boss.pos.x - origin.x;
        const rz = boss.pos.z - origin.z;
        const proj = rx * dirX + rz * dirZ;
        if (proj >= 0 && proj <= clippedDist) {
          const perp = Math.abs(rx * -dirZ + rz * dirX);
          if (perp <= 2.4 * boss.bp.scale + width) {
            hitPt = new THREE.Vector3(origin.x + dirX * proj, 1.2, origin.z + dirZ * proj);
          }
        }
      }
      if (hitPt) {
        this._damageBoss(hitPt, damage, armorPen, false);
      }
    }
  }

  private _updateEnemies(dt: number): void {
    // Spatial hash grid (cell size 3.0m) for O(N) separation instead of O(N^2)
    const cellSize = 3.0;
    const grid = new Map<number, number[]>();
    for (let idx = 0; idx < this._enemies.length; idx++) {
      const e = this._enemies[idx];
      const gx = Math.floor(e.pos.x / cellSize);
      const gz = Math.floor(e.pos.z / cellSize);
      const key = ((gx + 512) << 12) | (gz + 512);
      let bucket = grid.get(key);
      if (!bucket) {
        bucket = [];
        grid.set(key, bucket);
      }
      bucket.push(idx);
    }

    for (let i = this._enemies.length - 1; i >= 0; i--) {
      const en = this._enemies[i];
      if (en.flashTimer > 0) {
        en.flashTimer -= dt;
        if (en.flashTimer <= 0) {
          en.rig.flashMaterials.forEach((m) => m.emissive.setHex(0x000000));
        }
      }
      if (en.stunTimer > 0) {
        en.stunTimer -= dt;
        continue;
      }

      // Target Base Core (in defense mode for some enemies) or Hero
      const targetCore = this._stage.hasBaseCore && en.id % 3 === 0;
      const targetPos = targetCore ? this._corePos : this._heroPos;
      const dx = targetPos.x - en.pos.x;
      const dz = targetPos.z - en.pos.z;
      const dist = Math.hypot(dx, dz) || 1;
      const desiredRange =
        en.archetype === 'bomber_yellow'
          ? 0.5
          : en.archetype === 'striker_purple'
          ? 10.5
          : 6.8;

      if (dist > desiredRange) {
        let steerX = dx / dist;
        let steerZ = dz / dist;
        // Obstacle-avoidance tangent steering so enemies don't stall on cover
        for (const h of this._hazards) {
          if (h.destroyed) continue;
          if (h.kind === 'brick_wall' || h.kind === 'steel_block' || h.kind === 'watchtower') {
            const ox = en.pos.x - h.pos.x;
            const oz = en.pos.z - h.pos.z;
            const od = Math.hypot(ox, oz);
            const avoidR = h.radius + en.radius + 1.1;
            if (od > 0.01 && od < avoidR) {
              const side = (en.id & 1) === 0 ? 1 : -1;
              steerX += (-oz / od) * side * 0.85 + (ox / od) * 0.45;
              steerZ += (ox / od) * side * 0.85 + (oz / od) * 0.45;
            }
          }
        }
        const sl = Math.hypot(steerX, steerZ) || 1;
        en.pos.x += (steerX / sl) * en.speed * dt;
        en.pos.z += (steerZ / sl) * en.speed * dt;
      } else if (en.archetype === 'flanker_green') {
        // Strafe around player
        en.pos.x += (-dz / dist) * en.speed * 0.7 * dt;
        en.pos.z += (dx / dist) * en.speed * 0.7 * dt;
      }

      // Neighboring cell separation
      const egx = Math.floor(en.pos.x / cellSize);
      const egz = Math.floor(en.pos.z / cellSize);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const bucket = grid.get(((egx + ox + 512) << 12) | (egz + oz + 512));
          if (!bucket) continue;
          for (const j of bucket) {
            if (j === i) continue;
            const other = this._enemies[j];
            if (!other) continue;
            const sx = en.pos.x - other.pos.x;
            const sz = en.pos.z - other.pos.z;
            const sd = Math.hypot(sx, sz);
            const minD = en.radius + other.radius;
            if (sd > 0.01 && sd < minD) {
              const push = (minD - sd) * 0.45;
              en.pos.x += (sx / sd) * push;
              en.pos.z += (sz / sd) * push;
            }
          }
        }
      }

      this._clampAndCollideWorld(en.pos, en.radius);
      en.rig.root.position.copy(en.pos);
      const yaw = Math.atan2(dx, dz);
      en.rig.root.rotation.y = yaw;

      // Suicide Bomber collision check
      if (en.archetype === 'bomber_yellow' && dist < 2.1) {
        if (targetCore && this._stage.hasBaseCore) {
          this._damageBaseCore(en.bulletDamage);
        } else {
          this._damageHero(en.bulletDamage, en.pos, null);
        }
        this._killEnemy(en, false);
        continue;
      }

      // Firing
      en.fireCd -= dt;
      if (en.fireCd <= 0 && dist < 18) {
        en.fireCd = en.fireInterval;
        const origin = en.pos.clone().add(new THREE.Vector3(0, 0.95, 0));
        if (en.isElite) {
          // 3-way elite fan burst
          const baseAng = Math.atan2(dx, dz);
          for (const off of [-0.24, 0, 0.24]) {
            this._fireEnemyBolt(origin, Math.sin(baseAng + off), Math.cos(baseAng + off), en.bulletDamage, 10.5, 0xfacc15, en.id);
          }
        } else {
          const col = en.archetype === 'striker_purple' ? 0xc084fc : 0xf43f5e;
          this._fireEnemyBolt(origin, dx / dist, dz / dist, en.bulletDamage, 9.8, col, en.id);
        }
      }
    }
  }

  private _updateBoss(dt: number): void {
    const boss = this._boss;
    if (!boss) return;

    // Flash decay on body & individual parts
    if (boss.flashTimer > 0) {
      boss.flashTimer -= dt;
      if (boss.flashTimer <= 0) {
        boss.rig.flashMaterials.forEach((m, idx) => {
          m.emissive.setHex(idx === 2 ? boss.bp.glowColor : 0x000000);
        });
      }
    }
    boss.parts.forEach((p, idx) => {
      if (p.flashTimer > 0) {
        p.flashTimer -= dt;
        if (p.flashTimer <= 0 && boss.rig.partMeshes[idx]) {
          boss.rig.partMeshes[idx].flashMat.emissive.setHex(
            p.role === 'shield_turret' ? boss.bp.glowColor : 0x000000
          );
        }
      }
    });

    // Intro drop-in
    if (boss.introTimer > 0) {
      boss.introTimer -= dt;
      boss.rig.root.position.y = Math.max(0, boss.introTimer * 4.5);
      return;
    }
    boss.rig.root.position.y = 0;

    // Mothership violet shield dome stays active while any shield_turret lives
    const activeShieldTurrets = boss.parts.filter((p) => !p.destroyed && p.role === 'shield_turret').length;
    if (boss.rig.invulnShieldMesh) {
      boss.rig.invulnShieldMesh.visible = activeShieldTurrets > 0;
      boss.rig.invulnShieldMesh.rotation.y += dt * 1.4;
    }

    // Paralyzed state (e.g., 3 spider legs broken -> 5s 2.5x weakpoint burn window!)
    if (boss.paralyzedTimer > 0) {
      boss.paralyzedTimer -= dt;
      boss.rig.root.position.set(
        boss.pos.x + Math.sin(this._elapsedSec * 55) * 0.14,
        -0.35,
        boss.pos.z
      );
      boss.rig.coreMat.emissiveIntensity = 2.6 + Math.sin(this._elapsedSec * 20) * 0.8;
      if (boss.paralyzedTimer <= 0) {
        boss.rig.root.position.y = 0;
        this._callbacks.onToast(`⚠️ ${boss.bp.name} 重新启动了引擎！`, 'red');
      }
      return;
    }

    // Check P2 enrage threshold (HP <= 50%)
    if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.5) {
      boss.phase = 2;
      this._hitstopTimer = 0.09;
      this._addTrauma(0.5);
      this._particles.spawnShockRing(boss.pos, 0xef4444, 1.2, 8.5, 0.55);
      audioManager.playBossAlarm();
      this._callbacks.onToast(`🔥 ${boss.bp.name} 进入 P2 狂暴阶段！弹幕加速！`, 'red');
    }

    // Movement & tracking
    const dx = this._heroPos.x - boss.pos.x;
    const dz = this._heroPos.z - boss.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    const speedMult = Math.max(0.4, 1 - boss.brokenLegs * 0.18) * (boss.phase === 2 ? 1.28 : 1.0);
    if (dist > 7.5) {
      boss.pos.x += (dx / dist) * boss.bp.moveSpeed * speedMult * dt;
      boss.pos.z += (dz / dist) * boss.bp.moveSpeed * speedMult * dt;
    }
    this._clampAndCollideWorld(boss.pos, 2.4);
    boss.yaw = this._lerpAngle(boss.yaw, Math.atan2(dx, dz), dt * (boss.phase === 2 ? 3.5 : 2.1));
    boss.rig.root.position.copy(boss.pos);
    boss.rig.root.rotation.y = boss.yaw;
    boss.rig.coreMat.emissiveIntensity = 1.4 + Math.sin(this._elapsedSec * 7) * 0.4;

    // Boss Multi-Phase Attack Patterns (linked directly to surviving sub_weapon parts!)
    boss.attackTimer -= dt;
    const liveSubWeapons = boss.parts.filter(
      (p) => !p.destroyed && (p.role === 'sub_weapon' || p.role === 'shield_turret')
    );

    if (boss.phase === 1) {
      if (boss.attackTimer <= 0) {
        boss.attackTimer = 1.85;
        const origin = boss.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
        // Aimed 3-round burst from main cannon
        const aimA = Math.atan2(dx, dz);
        for (const off of [-0.18, 0, 0.18]) {
          this._fireEnemyBolt(origin, Math.sin(aimA + off), Math.cos(aimA + off), 26, 11.2, 0xf97316, boss.id);
        }
        // Surviving sub-weapons fire spiral rings! (Destroying them permanently cuts these!)
        if (liveSubWeapons.length > 0) {
          boss.spiralAngle += 0.42;
          const petals = 4 + liveSubWeapons.length * 2;
          for (let k = 0; k < petals; k++) {
            const a = boss.spiralAngle + (k / petals) * Math.PI * 2;
            this._fireEnemyBolt(origin, Math.sin(a), Math.cos(a), 20, 8.6, boss.bp.glowColor, boss.id);
          }
        }
      }
    } else {
      // Phase 2 Enraged continuous spiral curtain + aimed shots!
      if (boss.attackTimer <= 0) {
        boss.attackTimer = liveSubWeapons.length > 0 ? 0.24 : 0.42;
        boss.spiralAngle += 0.36;
        const origin = boss.pos.clone().add(new THREE.Vector3(0, 1.6, 0));
        for (let arm = 0; arm < 2; arm++) {
          const a = boss.spiralAngle + arm * Math.PI;
          this._fireEnemyBolt(origin, Math.sin(a), Math.cos(a), 24, 9.8, 0xef4444, boss.id);
        }
        if (this._rand() < 0.25) {
          this._fireEnemyBolt(origin, dx / dist, dz / dist, 28, 12.2, 0xfacc15, boss.id);
        }
      }
    }
  }

  private _updateProjectiles(dt: number): void {
    const lim = this._stage.arenaHalfSize + 1.0;

    for (let i = this._projectiles.length - 1; i >= 0; i--) {
      const p = this._projectiles[i];
      p.age += dt;
      p.pos.x += p.vel.x * dt;
      p.pos.z += p.vel.z * dt;
      p.mesh.position.copy(p.pos);

      let remove = p.age >= p.maxAge || Math.abs(p.pos.x) > lim || Math.abs(p.pos.z) > lim;

      // Hazard wall & explosive barrel collision
      if (!remove) {
        for (let hIdx = 0; hIdx < this._hazards.length; hIdx++) {
          const h = this._hazards[hIdx];
          if (h.destroyed || p.hitHazards.has(hIdx)) continue;
          if (
            h.kind === 'brick_wall' ||
            h.kind === 'steel_block' ||
            h.kind === 'watchtower' ||
            h.kind === 'explosive_barrel' ||
            h.kind === 'sea_mine' ||
            h.kind === 'amber_crystal' ||
            h.kind === 'shield_generator'
          ) {
            const d = Math.hypot(p.pos.x - h.pos.x, p.pos.z - h.pos.z);
            if (d <= h.radius + p.radius) {
              p.hitHazards.add(hIdx);
              if (p.fromHero) {
                this._damageHazard(h, p.damage);
              } else if (h.kind === 'brick_wall') {
                this._damageHazard(h, p.damage * 0.4);
              }
              if (!p.isRail && !p.isParryCounter) {
                remove = true;
              }
              break;
            }
          }
        }
      }

      if (!remove && p.fromHero) {
        // Hit regular enemies
        for (let eIdx = this._enemies.length - 1; eIdx >= 0; eIdx--) {
          const en = this._enemies[eIdx];
          if (p.hitIds.has(en.id)) continue;
          const d = Math.hypot(p.pos.x - en.pos.x, p.pos.z - en.pos.z);
          if (d <= en.radius + p.radius) {
            p.hitIds.add(en.id);
            this._damageEnemy(en, p.damage, p.armorPen, !!p.isParryCounter);
            if (p.isCluster) {
              this._detonateCluster(p.pos, p.damage);
              remove = true;
              break;
            }
            if (p.pierce > 0) {
              p.pierce--;
            } else {
              remove = true;
              break;
            }
          }
        }

        // Hit Chapter Boss (broad phase spans outer scaled parts; individual part check runs inside _damageBoss)
        if (!remove && this._boss && !p.hitIds.has(this._boss.id)) {
          const boss = this._boss;
          const broadR = Math.max(3.6, 3.2 * boss.bp.scale + 2.0);
          const distBoss = Math.hypot(p.pos.x - boss.pos.x, p.pos.z - boss.pos.z);
          if (distBoss <= broadR + p.radius) {
            const hitLanded = this._damageBoss(p.pos, p.damage, p.armorPen, !!p.isParryCounter);
            if (hitLanded) {
              p.hitIds.add(boss.id);
              if (p.isCluster) {
                this._detonateCluster(p.pos, p.damage);
              }
              if (p.pierce > 0) p.pierce--;
              else remove = true;
            }
          }
        }
      } else if (!remove && !p.fromHero) {
        // Check hit on Hero or Hex Shield!
        const shieldRadius = this._shieldActive ? 2.25 : 1.1;
        const dHero = Math.hypot(p.pos.x - this._heroPos.x, p.pos.z - this._heroPos.z);
        if (dHero <= shieldRadius + p.radius) {
          this._onHeroHitByProjectile(p);
          remove = true;
        } else if (this._stage.hasBaseCore) {
          const dBase = Math.hypot(p.pos.x - this._corePos.x, p.pos.z - this._corePos.z);
          if (dBase <= 1.75 + p.radius) {
            this._damageBaseCore(p.damage);
            remove = true;
          }
        }
      }

      if (remove) {
        if (p.isCluster && p.age >= p.maxAge * 0.95) {
          this._detonateCluster(p.pos, p.damage);
        }
        this._scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this._projectiles.splice(i, 1);
      }
    }
  }

  private _detonateCluster(pos: THREE.Vector3, damage: number): void {
    const evolved = this._evolutions.has('carpet_brick_raid');
    const powderLv = this._passives.get('powder_keg') || 0;
    const radius = (3.4 + powderLv * 0.45) * (evolved ? 1.25 : 1.0);

    this._particles.spawnShockRing(pos, 0xf97316, 0.5, radius * 1.15, 0.35);
    this._particles.spawnBrickExplosion(pos, 10, false, this._skin.fxPalette);
    this._particles.spawnGroundDecal(pos.x, pos.z, 0x1c1917, 1.35, 6.0);
    audioManager.playBrickExplosion('small');
    this._addTrauma(0.14);

    for (let i = this._enemies.length - 1; i >= 0; i--) {
      if (this._enemies[i].pos.distanceTo(pos) <= radius) {
        this._damageEnemy(this._enemies[i], damage * 0.85, 0.35, false);
      }
    }
    if (this._boss && this._boss.pos.distanceTo(pos) <= radius + 2.2) {
      this._damageBoss(pos, damage * 0.9, 0.35, false);
    }

    // Evolved Carpet Brick Raid spawns 8 secondary bouncing mini-explosions!
    if (evolved) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const mp = new THREE.Vector3(pos.x + Math.cos(a) * 2.8, 0.5, pos.z + Math.sin(a) * 2.8);
        this._particles.spawnShockRing(mp, 0xfacc15, 0.3, 2.2, 0.28);
        for (let i = this._enemies.length - 1; i >= 0; i--) {
          if (this._enemies[i].pos.distanceTo(mp) <= 2.3) {
            this._damageEnemy(this._enemies[i], damage * 0.5, 0.4, false);
          }
        }
        if (this._boss && this._boss.pos.distanceTo(mp) <= 3.0) {
          this._damageBoss(mp, damage * 0.45, 0.45, false);
        }
      }
    }
  }

  private _onHeroHitByProjectile(p: Projectile): void {
    if (this._shieldActive) {
      if (this._shieldElapsed <= this._parryWindow) {
        // ============================================================
        // GOLDEN 0.25s PERFECT PARRY! (Cap cooldown refund & parry credit to once per shield press)
        // ============================================================
        const parryDmg = Math.round(p.damage * 3.5 + 1.8 * this._getBaseAtk());
        if (!this._parriedThisShield) {
          this._parriedThisShield = true;
          this._shieldCooldown *= 0.4; // Refund 60% shield cooldown once per parry activation
          this._parries++;
          this._combo += 5;
          this._maxCombo = Math.max(this._maxCombo, this._combo);
          this._addSynergy(28);
          this._hitstopTimer = Math.max(this._hitstopTimer, 0.09);
          this._addTrauma(0.35);
          audioManager.playPerfectParry();
          this._particles.spawnShockRing(this._heroPos, 0xfde047, 0.9, 6.2, 0.42);
          this._particles.spawnBrickExplosion(this._heroPos, 15, true, this._skin.fxPalette);
          this._spawnFloatingText(this._heroPos, `⚡ 完美弹反! ${parryDmg}`, '#fde047', true);
        }

        // Fire golden piercing counter-laser straight back at attacker!
        const revLen = Math.hypot(p.vel.x, p.vel.z) || 1;
        let rx = -p.vel.x / revLen;
        let rz = -p.vel.z / revLen;
        let targetPt = new THREE.Vector3(this._heroPos.x + rx * 20, 1.1, this._heroPos.z + rz * 20);

        if (this._boss && p.ownerEnemyId === this._boss.id) {
          const bdx = this._boss.pos.x - this._heroPos.x;
          const bdz = this._boss.pos.z - this._heroPos.z;
          const bl = Math.hypot(bdx, bdz) || 1;
          rx = bdx / bl;
          rz = bdz / bl;
          targetPt = this._boss.pos.clone().setY(1.2);
          this._damageBoss(this._boss.pos, parryDmg, 1.0, true);
        } else {
          const attacker = this._enemies.find((e) => e.id === p.ownerEnemyId);
          if (attacker) {
            const adx = attacker.pos.x - this._heroPos.x;
            const adz = attacker.pos.z - this._heroPos.z;
            const al = Math.hypot(adx, adz) || 1;
            rx = adx / al;
            rz = adz / al;
            targetPt = attacker.pos.clone().setY(1.1);
            this._damageEnemy(attacker, parryDmg, 1.0, true);
          } else {
            this._applyLineDamage(this._heroPos, rx, rz, 20, 1.4, parryDmg, 1.0, false);
          }
        }
        this._spawnBeamMesh(this._heroPos.clone().setY(1.15), targetPt, 0xfde047, 0.52, 0.32);
      } else {
        // Normal shield block
        this._particles.spawnShockRing(p.pos, 0x22d3ee, 0.3, 1.6, 0.2);
        audioManager.playGarageSnap(false);
        if (this._evolutions.has('thunder_dome_shield')) {
          for (let i = this._enemies.length - 1; i >= 0; i--) {
            const en = this._enemies[i];
            if (en.pos.distanceTo(this._heroPos) <= 5.8) {
              en.stunTimer = 1.2;
              this._damageEnemy(en, this._getBaseAtk() * 1.1, 0.4, false);
            }
          }
        }
      }
      return;
    }

    // Direct hit on Hero Tank!
    this._damageHero(p.damage, p.pos, p.ownerEnemyId ?? null);
  }

  private _damageHero(rawDamage: number, sourcePos: THREE.Vector3, _sourceId: number | null): void {
    if (this._heroInvulnTimer > 0 || this._ended) return;

    // Directional Garage Reactive Armor Plate check!
    const toSrcX = sourcePos.x - this._heroPos.x;
    const toSrcZ = sourcePos.z - this._heroPos.z;
    const fwdX = Math.sin(this._heroYaw);
    const fwdZ = Math.cos(this._heroYaw);
    const rightX = Math.cos(this._heroYaw);
    const rightZ = -Math.sin(this._heroYaw);
    const dotF = toSrcX * fwdX + toSrcZ * fwdZ;
    const dotR = toSrcX * rightX + toSrcZ * rightZ;

    let side: 'front' | 'rear' | 'left' | 'right' = 'front';
    if (Math.abs(dotF) >= Math.abs(dotR)) {
      side = dotF >= 0 ? 'front' : 'rear';
    } else {
      side = dotR >= 0 ? 'right' : 'left';
    }

    let remaining = rawDamage;
    if (this._dirArmor[side] > 0) {
      const absorbed = Math.min(this._dirArmor[side], remaining);
      this._dirArmor[side] -= absorbed;
      remaining -= absorbed;
      if (this._dirArmor[side] <= 0) {
        // Physically shatter the armor plate bricks off that side!
        this._heroRig.armorPlateVisuals[side].forEach((m) => (m.visible = false));
        this._particles.spawnBrickExplosion(this._heroPos, 10, false, [0xf8fafc, 0xfacc15, 0x3b82f6]);
        this._spawnFloatingText(this._heroPos, '外挂装甲震落！', '#38bdf8', false);
        audioManager.playBrickExplosion('small');
      }
    }

    if (remaining > 0) {
      this._heroHp = Math.max(0, this._heroHp - remaining);
      this._combo = 0;
      this._heroFlashTimer = 0.08;
      this._heroRig.flashMaterials.forEach((m) => m.emissive.setHex(0xffffff));
      this._addTrauma(0.24);
      this._spawnFloatingText(this._heroPos, `-${Math.round(remaining)}`, '#f87171', false);
      platformBridge.vibrate('medium');

      if (this._heroHp <= 0) {
        this._particles.spawnBrickExplosion(this._heroPos, 35, false, this._skin.fxPalette);
        audioManager.playBrickExplosion('boss');
        this._finishBattle(false);
      }
    }
  }

  private _damageBaseCore(dmg: number): void {
    if (!this._stage.hasBaseCore || this._ended) return;
    this._baseHp = Math.max(0, this._baseHp - dmg);
    this._addTrauma(0.18);
    this._particles.spawnShockRing(this._corePos.clone().setY(0.2), 0xef4444, 0.8, 3.2, 0.3);
    if (this._baseHp <= 0) {
      this._particles.spawnBrickExplosion(this._corePos.clone().setY(1), 45, false, [0xef4444, 0xf8fafc, 0xfacc15]);
      audioManager.playBrickExplosion('boss');
      this._finishBattle(false);
    }
  }

  /**
   * Commercial Damage Formula from Gemini Context:
   * D_final = max(1, (A_atk * M_skill - R_part / (1 + P_pen))) * (1 + 0.015 * min(Combo, 50)) * K_weak
   */
  private _computeFinalDamage(
    rawAtk: number,
    armor: number,
    armorPen: number,
    weakMult: number,
    isTrueParry: boolean
  ): number {
    const effArmor = isTrueParry ? 0 : armor / (1 + armorPen);
    const comboMult = 1 + 0.015 * Math.min(this._combo, 50);
    return Math.max(1, Math.round(Math.max(1, rawAtk - effArmor) * comboMult * weakMult));
  }

  private _damageEnemy(
    en: EnemyEntity,
    rawAtk: number,
    armorPen: number,
    isTrueParry: boolean,
    fromBarrel = false
  ): void {
    const finalDmg = this._computeFinalDamage(rawAtk, en.armor, armorPen, 1.0, isTrueParry);
    en.hp -= finalDmg;
    en.flashTimer = 0.045;
    en.rig.flashMaterials.forEach((m) => m.emissive.setHex(0xffffff));

    this._combo++;
    this._maxCombo = Math.max(this._maxCombo, this._combo);
    this._spawnFloatingText(
      en.pos,
      `${finalDmg}`,
      isTrueParry ? '#fde047' : '#ffffff',
      isTrueParry
    );

    if (en.hp <= 0) {
      this._killEnemy(en, fromBarrel);
    }
  }

  private _killEnemy(en: EnemyEntity, fromBarrel: boolean): void {
    const idx = this._enemies.indexOf(en);
    if (idx === -1) return;
    this._enemies.splice(idx, 1);
    this._scene.remove(en.rig.root);
    disposeObject3D(en.rig.root);

    this._kills++;
    if (fromBarrel) this._barrelKills++;
    this._addSynergy(en.isElite ? 22 : 9);

    // Hitstop + Trauma + 18~35 glossy ABS brick burst!
    this._hitstopTimer = Math.max(this._hitstopTimer, en.isElite ? 0.055 : 0.025);
    this._addTrauma(en.isElite ? 0.24 : 0.14);
    this._particles.spawnBrickExplosion(
      en.pos,
      en.isElite ? 34 : 18 + Math.floor(this._rand() * 10),
      en.isElite,
      this._skin.fxPalette
    );
    this._particles.spawnShockRing(en.pos, en.isElite ? 0xfacc15 : 0xf97316, 0.4, en.isElite ? 3.8 : 2.4, 0.28);
    this._particles.spawnGroundDecal(en.pos.x, en.pos.z, 0x18181b, 0.85, 5.5);
    audioManager.playBrickExplosion(en.isElite ? 'medium' : 'small');

    // Elites drop Golden Evolution Blueprint / Medkit / Magnet!
    if (en.isElite) {
      this._spawnPickup('blueprint', en.pos.x, en.pos.z);
    } else if (this._rand() < 0.085) {
      const kinds: PickupEntity['kind'][] = ['medkit', 'magnet', 'nitro'];
      this._spawnPickup(kinds[Math.floor(this._rand() * kinds.length)], en.pos.x, en.pos.z);
    }
  }

  private _damageBoss(
    hitWorldPos: THREE.Vector3,
    rawAtk: number,
    armorPen: number,
    isTrueParry: boolean
  ): boolean {
    const boss = this._boss;
    if (!boss) return false;

    // 1. Check if hit landed on any surviving destructible part's oriented scaled box
    let hitPartIdx = -1;
    let bestDist = Infinity;
    const cosY = Math.cos(boss.yaw);
    const sinY = Math.sin(boss.yaw);
    const dxWorld = hitWorldPos.x - boss.pos.x;
    const dzWorld = hitWorldPos.z - boss.pos.z;
    const localHitX = dxWorld * cosY - dzWorld * sinY;
    const localHitZ = dxWorld * sinY + dzWorld * cosY;
    boss.parts.forEach((p, idx) => {
      if (p.destroyed) return;
      const ox = Math.abs(localHitX - p.localOffset.x);
      const oz = Math.abs(localHitZ - p.localOffset.z);
      if (ox <= p.halfW + 0.45 && oz <= p.halfD + 0.45) {
        const d = ox + oz;
        if (d < bestDist) {
          bestDist = d;
          hitPartIdx = idx;
        }
      }
    });

    if (hitPartIdx !== -1) {
      const part = boss.parts[hitPartIdx];
      const dmg = this._computeFinalDamage(rawAtk, part.armor, armorPen, 1.0, isTrueParry);
      part.hp -= dmg;
      part.flashTimer = 0.045;
      if (boss.rig.partMeshes[hitPartIdx]) {
        boss.rig.partMeshes[hitPartIdx].flashMat.emissive.setHex(0xffffff);
      }
      this._combo++;
      this._maxCombo = Math.max(this._maxCombo, this._combo);
      this._spawnFloatingText(hitWorldPos, `${dmg}`, '#38bdf8', false);

      if (part.hp <= 0) {
        this._shatterBossPart(boss, hitPartIdx);
      }
      return true;
    }

    // 2. Check if hit actually landed on Boss Core hull
    const coreRadius = 2.4 * boss.bp.scale + 0.4;
    if (Math.hypot(hitWorldPos.x - boss.pos.x, hitWorldPos.z - boss.pos.z) > coreRadius) {
      return false;
    }

    // If Mothership shield turrets remain, Core has an invulnerable forcefield until turrets are destroyed!
    const hasShieldTurret = boss.parts.some((p) => !p.destroyed && p.role === 'shield_turret');
    if (hasShieldTurret && !isTrueParry) {
      this._particles.spawnShockRing(hitWorldPos, 0xa855f7, 0.3, 1.8, 0.22);
      this._spawnFloatingText(hitWorldPos, '🛡️ 免疫(先打浮游炮塔)', '#c084fc', false);
      return true;
    }

    const hasActivePlow = boss.parts.some((p) => !p.destroyed && p.role === 'armor_plow');
    const plowMit = hasActivePlow && !isTrueParry ? 0.25 : 1.0;
    const weakMult = boss.paralyzedTimer > 0 ? 2.5 : hasActivePlow ? 1.0 : 1.35;
    const dmg = Math.max(
      1,
      Math.round(this._computeFinalDamage(rawAtk, boss.bp.coreArmor, armorPen, weakMult, isTrueParry) * plowMit)
    );

    boss.hp -= dmg;
    boss.flashTimer = 0.045;
    boss.rig.flashMaterials.forEach((m) => m.emissive.setHex(0xffffff));
    this._combo++;
    this._maxCombo = Math.max(this._maxCombo, this._combo);

    const isCrit = weakMult >= 2.0 || isTrueParry;
    this._spawnFloatingText(
      boss.pos,
      isCrit ? `💥 ${dmg}!` : hasActivePlow ? `${dmg} (护甲减伤)` : `${dmg}`,
      isCrit ? '#fde047' : hasActivePlow ? '#94a3b8' : '#ffffff',
      isCrit
    );

    if (boss.hp <= 0) {
      this._explodeBoss(boss);
    }
    return true;
  }

  private _shatterBossPart(boss: BossEntity, idx: number): void {
    const part = boss.parts[idx];
    part.destroyed = true;
    const meshRef = boss.rig.partMeshes[idx];
    const wp = new THREE.Vector3();
    if (meshRef) {
      meshRef.group.getWorldPosition(wp);
      meshRef.group.visible = false;
    } else {
      wp.copy(boss.pos);
    }

    this._hitstopTimer = Math.max(this._hitstopTimer, 0.09);
    this._addTrauma(0.32);
    this._addSynergy(24);
    this._particles.spawnBrickExplosion(wp, 22, true, this._skin.fxPalette);
    this._particles.spawnShockRing(wp, 0xfacc15, 0.6, 5.2, 0.42);
    audioManager.playBrickExplosion('boss');

    let msg = `💥 部位击碎：${part.name}！`;
    if (part.role === 'armor_plow') {
      msg = `💥 ${part.name} 粉碎！Boss 免伤解除，核心暴露！`;
    } else if (part.role === 'sub_weapon') {
      msg = `💥 ${part.name} 摧毁！Boss 弹幕大幅削弱！`;
    } else if (part.role === 'shield_turret') {
      const rem = boss.parts.filter((p) => !p.destroyed && p.role === 'shield_turret').length;
      msg = rem === 0 ? '⚡ 紫色无敌力场彻底粉碎！集火主脑核心！' : `💥 浮游炮塔击落！剩余 ${rem} 座`;
    } else if (part.role === 'track_or_leg') {
      boss.brokenLegs++;
      if (boss.brokenLegs >= 3 && boss.paralyzedTimer <= 0) {
        boss.paralyzedTimer = 5.2;
        msg = '⚡ 3条机械腿断裂！Boss 瘫痪坠地 5 秒（2.5× 暴击窗口）！';
      } else {
        msg = `💥 机械腿断裂 (${boss.brokenLegs}/3)！移速减半！`;
      }
    }

    this._spawnFloatingText(wp, part.name + ' 击碎!', '#fde047', true);
    this._callbacks.onToast(msg, 'gold');
  }

  private _explodeBoss(boss: BossEntity): void {
    const wp = boss.pos.clone();
    this._scene.remove(boss.rig.root);
    disposeObject3D(boss.rig.root);
    this._boss = null;
    this._kills++;

    this._hitstopTimer = 0.14;
    this._addTrauma(0.65);
    this._particles.spawnBrickExplosion(wp, 95, true, this._skin.fxPalette);
    this._particles.spawnShockRing(wp, 0xfacc15, 1.0, 12.0, 0.65);
    audioManager.playBrickExplosion('boss');
    audioManager.playFanfare('victory');
    this._spawnFloatingText(wp, `🏆 ${boss.bp.name} 彻底解体！`, '#fde047', true);
    this._particles.magnetizeAll(this._heroPos);
  }

  private _updateLasers(dt: number): void {
    for (let i = this._lasers.length - 1; i >= 0; i--) {
      const l = this._lasers[i];
      l.age += dt;
      l.mat.opacity = Math.max(0, 1 - l.age / l.maxAge);
      if (l.age >= l.maxAge) {
        this._scene.remove(l.mesh);
        l.mesh.geometry.dispose();
        l.mat.dispose();
        this._lasers.splice(i, 1);
      }
    }
  }

  private _updateHazards(dt: number): void {
    // 1. Ch.2 Moving Toy Train sweeping across the desert canyon!
    if (this._stage.hasToyTrain && this._biome.toyTrainGroup) {
      const lim = this._stage.arenaHalfSize + 10;
      this._trainX += dt * 11.5;
      if (this._trainX > lim) this._trainX = -lim - 8;
      this._biome.toyTrainGroup.position.x = this._trainX;

      const trainZ = -1.2;
      // Check collision with Hero (4 cars spanning [trainX-6.5, trainX+1.2])
      if (
        Math.abs(this._heroPos.z - trainZ) < 1.65 &&
        this._heroPos.x >= this._trainX - 6.8 &&
        this._heroPos.x <= this._trainX + 1.4 &&
        !this._springJump.active
      ) {
        this._trainHitHeroCount++;
        this._heroPos.z += this._heroPos.z >= trainZ ? 2.4 : -2.4;
        this._damageHero(34, new THREE.Vector3(this._trainX, 0, trainZ), null);
        this._callbacks.onToast('🚂 注意躲避铁道玩具火车！', 'red');
      }
      // Train crushes enemies too!
      for (let i = this._enemies.length - 1; i >= 0; i--) {
        const en = this._enemies[i];
        if (
          Math.abs(en.pos.z - trainZ) < 1.75 &&
          en.pos.x >= this._trainX - 6.8 &&
          en.pos.x <= this._trainX + 1.4
        ) {
          this._damageEnemy(en, 180, 1.0, true);
        }
      }
    }

    // 2. Interactive arena hazards
    for (const h of this._hazards) {
      if (h.destroyed) continue;

      if (h.kind === 'spring_pad' && !this._springJump.active) {
        if (this._heroPos.distanceTo(h.pos) <= 1.45) {
          this._springJump.active = true;
          this._springJump.t = 0;
          this._springJump.start.copy(this._heroPos);
          const half = this._stage.arenaHalfSize - 1.5;
          const ex = Math.max(-half, Math.min(half, this._heroPos.x + h.dirX));
          const ez = Math.max(-half, Math.min(half, this._heroPos.z + h.dirZ));
          this._springJump.end.set(ex, 0, ez);
          audioManager.playSpringBoing();
          this._spawnFloatingText(h.pos, '弹簧跃障！', '#facc15', false);
        }
      } else if (h.kind === 'lava_vent') {
        const cycle = (this._elapsedSec + h.phaseOffset) % 5.7;
        const warning = cycle >= 2.5 && cycle < 3.7;
        const active = cycle >= 3.7;
        h.stateFlag = active;
        if (h.activeVisual) {
          h.activeVisual.visible = warning ? Math.floor(this._elapsedSec * 14) % 2 === 0 : active;
        }
        if (active && this._heroPos.distanceTo(h.pos) <= h.radius && this._heroInvulnTimer <= 0) {
          this._lavaHits++;
          this._heroInvulnTimer = 0.75;
          this._damageHero(20, h.pos, null);
        }
      } else if (h.kind === 'conveyor_belt') {
        const isHoriz = Math.abs(h.dirX) > Math.abs(h.dirZ);
        const halfW = isHoriz ? 2.7 : 1.15;
        const halfD = isHoriz ? 1.15 : 2.7;
        if (
          Math.abs(this._heroPos.x - h.pos.x) <= halfW &&
          Math.abs(this._heroPos.z - h.pos.z) <= halfD
        ) {
          this._heroPos.x += h.dirX * dt;
          this._heroPos.z += h.dirZ * dt;
        }
      } else if (h.kind === 'teleporter_pad' && h.pairId) {
        if (h.activeVisual) h.activeVisual.rotation.y += dt * 3;
        if (this._heroPos.distanceTo(h.pos) <= 1.3) {
          const last = this._teleporterCd.get('hero') || -10;
          if (this._elapsedSec - last >= 1.5) {
            const partner = this._hazards.find(
              (o) => o !== h && o.kind === 'teleporter_pad' && o.pairId === h.pairId
            );
            if (partner) {
              this._teleporterCd.set('hero', this._elapsedSec);
              this._heroPos.set(partner.pos.x, 0, partner.pos.z);
              audioManager.playTeleportWarp();
              this._particles.spawnShockRing(partner.pos, 0x22d3ee, 0.4, 3.6, 0.35);
              this._spawnFloatingText(partner.pos, '量子传送！', '#22d3ee', false);
            }
          }
        }
      } else if (h.kind === 'laser_gate') {
        const active = ((this._elapsedSec + h.phaseOffset) % 4.4) < 2.2;
        h.stateFlag = active;
        if (h.activeVisual) h.activeVisual.visible = active;
        if (active && this._heroInvulnTimer <= 0) {
          const isX = Math.abs(h.dirX) > 0;
          const dx = Math.abs(this._heroPos.x - h.pos.x);
          const dz = Math.abs(this._heroPos.z - h.pos.z);
          const hit = isX ? dx <= 1.8 && dz <= 0.65 : dz <= 1.8 && dx <= 0.65;
          if (hit) {
            this._heroInvulnTimer = 0.65;
            this._damageHero(22, h.pos, null);
          }
        }
      } else if (h.kind === 'sea_mine') {
        if (h.activeVisual) {
          h.activeVisual.position.y = 0.85 + Math.sin(this._elapsedSec * 4 + h.id) * 0.22;
          h.activeVisual.rotation.y += dt * 2;
        }
        // Detonate if any enemy comes very close!
        if (this._enemies.some((e) => e.pos.distanceTo(h.pos) <= 1.8)) {
          this._detonateBarrelHazard(h);
        }
      } else if (h.kind === 'shield_generator' && h.activeVisual) {
        h.activeVisual.rotation.y += dt * 2.5;
      }
    }

    // Simulation-time domino barrel chain queue (respects pause & hitstop!)
    for (let i = this._pendingBarrelChain.length - 1; i >= 0; i--) {
      const item = this._pendingBarrelChain[i];
      item.delay -= dt;
      if (item.delay <= 0) {
        this._pendingBarrelChain.splice(i, 1);
        this._detonateBarrelHazard(item.hazard);
      }
    }
  }

  private _damageHazard(h: ArenaHazardEntity, dmg: number): void {
    if (h.destroyed || h.kind === 'steel_block') return;
    h.hp -= dmg;
    if (h.hp <= 0) {
      if (h.kind === 'explosive_barrel' || h.kind === 'sea_mine') {
        this._detonateBarrelHazard(h);
      } else {
        h.destroyed = true;
        h.mesh.visible = false;
        const isAmber = h.kind === 'amber_crystal';
        this._particles.spawnBrickExplosion(h.pos, isAmber ? 20 : 16, isAmber, this._skin.fxPalette);
        this._particles.spawnShockRing(h.pos, isAmber ? 0xfacc15 : 0xf97316, 0.4, 3.2, 0.3);
        audioManager.playBrickExplosion('small');
        if (isAmber) {
          this._nitroTimer = 5.0;
          this._addSynergy(20);
          this._spawnFloatingText(h.pos, '⚡ 琥珀充能过载！', '#facc15', true);
        } else if (h.kind === 'shield_generator') {
          this._callbacks.onToast('⚡ 敌方护盾发生器已摧毁！', 'gold');
          this._particles.spawnBrickExplosion(h.pos, 26, true, this._skin.fxPalette);
        }
      }
    } else if (h.kind === 'brick_wall') {
      // Visually squash slightly when cracked
      const ratio = Math.max(0.5, h.hp / h.maxHp);
      h.mesh.scale.y = 0.55 + ratio * 0.45;
    }
  }

  /** Ch.2 0.08s Domino Chain Detonation Barrel */
  private _detonateBarrelHazard(h: ArenaHazardEntity): void {
    if (h.destroyed) return;
    h.destroyed = true;
    h.mesh.visible = false;

    const r = 4.6;
    this._hitstopTimer = Math.max(this._hitstopTimer, 0.04);
    this._addTrauma(0.35);
    this._particles.spawnBrickExplosion(h.pos, 26, false, [0xef4444, 0xfacc15, 0xf97316]);
    this._particles.spawnShockRing(h.pos, 0xef4444, 0.6, r * 1.15, 0.38);
    this._particles.spawnGroundDecal(h.pos.x, h.pos.z, 0x18181b, 1.6, 6.0);
    audioManager.playBrickExplosion('medium');

    for (let i = this._enemies.length - 1; i >= 0; i--) {
      if (this._enemies[i].pos.distanceTo(h.pos) <= r) {
        this._damageEnemy(this._enemies[i], 240, 1.0, true, true);
      }
    }
    if (this._boss && this._boss.pos.distanceTo(h.pos) <= r + 2.0) {
      this._damageBoss(h.pos, 240, 1.0, true);
    }

    // 0.08s domino cascade to neighboring barrels (simulation-time queue)
    for (const other of this._hazards) {
      if (other !== h && !other.destroyed && (other.kind === 'explosive_barrel' || other.kind === 'sea_mine')) {
        if (other.pos.distanceTo(h.pos) <= r + 0.6) {
          this._pendingBarrelChain.push({ hazard: other, delay: 0.08 });
        }
      }
    }
  }

  private _updatePickups(dt: number): void {
    for (let i = this._pickups.length - 1; i >= 0; i--) {
      const pk = this._pickups[i];
      pk.age += dt;
      if (pk.fallY > 0.1) {
        pk.fallY = Math.max(0, pk.fallY - dt * 5.2);
        pk.mesh.position.y = pk.fallY;
      } else {
        pk.mesh.position.y = 0.15 + Math.sin(this._elapsedSec * 5 + pk.id) * 0.12;
        pk.mesh.rotation.y += dt * 2.2;
      }

      if (pk.fallY <= 0.4 && pk.pos.distanceTo(this._heroPos) <= 2.2) {
        this._collectPickup(pk);
        this._scene.remove(pk.mesh);
        disposeObject3D(pk.mesh);
        this._pickups.splice(i, 1);
      }
    }
  }

  private _collectPickup(pk: PickupEntity): void {
    if (pk.kind === 'medkit') {
      const heal = Math.round(this._heroMaxHp * 0.35);
      this._heroHp = Math.min(this._heroMaxHp, this._heroHp + heal);
      this._spawnFloatingText(pk.pos, `+${heal} 维修`, '#4ade80', true);
      audioManager.playFanfare('levelup');
    } else if (pk.kind === 'magnet') {
      this._particles.magnetizeAll(this._heroPos);
      this._spawnFloatingText(pk.pos, '🧲 全场磁吸龙卷风！', '#38bdf8', true);
      audioManager.playTeleportWarp();
    } else if (pk.kind === 'nitro') {
      this._nitroTimer = 6.0;
      this._spawnFloatingText(pk.pos, '🔥 氮气过载加速！', '#fb923c', true);
      audioManager.playShieldDeploy();
    } else if (pk.kind === 'airdrop') {
      this._heroHp = Math.min(this._heroMaxHp, this._heroHp + Math.round(this._heroMaxHp * 0.25));
      this._particles.spawnBrickExplosion(pk.pos, 18, true, this._skin.fxPalette);
      this._particles.magnetizeAll(this._heroPos);
      this._spawnFloatingText(pk.pos, '📦 空投补给达成！', '#facc15', true);
      audioManager.playFanfare('chest');
    } else if (pk.kind === 'blueprint') {
      // Check instant Superweapon Evolution synthesis or grant big XP!
      const readyEvo = this.generateRogueOffers().find((o) => o.kind === 'evolution');
      if (readyEvo) {
        this.applyRogueOffer(readyEvo);
      } else {
        this._gainXP(Math.round(this._getRequiredXP(this._level) * 0.75));
        this._spawnFloatingText(pk.pos, '⚙️ 黄金拼装图纸！', '#facc15', true);
        audioManager.playFanfare('levelup');
      }
    }
  }

  private _updateMeteors(dt: number): void {
    if (this._stage.hasMeteorZone) {
      this._meteorSpawnTimer -= dt;
      if (this._meteorSpawnTimer <= 0) {
        this._meteorSpawnTimer = 5.2;
        const tx = this._heroPos.x + (this._rand() - 0.5) * 8;
        const tz = this._heroPos.z + (this._rand() - 0.5) * 8;
        const warnMesh = new THREE.Mesh(
          new THREE.RingGeometry(0.4, 2.8, 24),
          new THREE.MeshBasicMaterial({
            color: 0xf97316,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.75,
          })
        );
        warnMesh.rotation.x = -Math.PI / 2;
        warnMesh.position.set(tx, 0.08, tz);
        this._scene.add(warnMesh);
        this._meteors.push({ pos: new THREE.Vector3(tx, 0, tz), warnMesh, timer: 0, duration: 1.45 });
      }
    }

    for (let i = this._meteors.length - 1; i >= 0; i--) {
      const m = this._meteors[i];
      m.timer += dt;
      const t = m.timer / m.duration;
      m.warnMesh.scale.setScalar(0.35 + t * 0.65);
      if (m.timer >= m.duration) {
        this._scene.remove(m.warnMesh);
        m.warnMesh.geometry.dispose();
        (m.warnMesh.material as THREE.Material).dispose();
        this._particles.spawnShockRing(m.pos, 0xf97316, 0.6, 3.8, 0.36);
        this._particles.spawnBrickExplosion(m.pos, 14, false, [0xf97316, 0xef4444, 0x292524]);
        audioManager.playBrickExplosion('small');
        if (this._heroPos.distanceTo(m.pos) <= 2.9) {
          this._damageHero(26, m.pos, null);
        }
        for (let eIdx = this._enemies.length - 1; eIdx >= 0; eIdx--) {
          if (this._enemies[eIdx].pos.distanceTo(m.pos) <= 3.2) {
            this._damageEnemy(this._enemies[eIdx], 90, 0.5, false);
          }
        }
        this._meteors.splice(i, 1);
      }
    }
  }

  private _updateCamera(rawDt: number): void {
    // Dynamic camera breathing zoom (1.0 normal -> 1.18 combiner/boost!)
    const targetZoom = this._combinerState === 'combined' ? 1.18 : this._nitroTimer > 0 ? 1.09 : 1.0;
    this._camZoom += (targetZoom - this._camZoom) * Math.min(1, rawDt * 4.5);

    let sx = 0;
    let sy = 0;
    if (this._trauma > 0 && this._screenShakeEnabled) {
      this._shakePhase += rawDt * 42;
      const shake = this._trauma * this._trauma;
      sx = Math.sin(this._shakePhase * 1.1) * 0.95 * shake;
      sy = Math.cos(this._shakePhase * 1.7) * 0.65 * shake;
      this._trauma = Math.max(0, this._trauma - rawDt * 2.2);
    }

    const followX = this._heroPos.x * 0.68;
    const followZ = this._heroPos.z * 0.68;
    const desiredCamX = followX + sx;
    const desiredCamY = 21.5 * this._camZoom + sy;
    const desiredCamZ = followZ + 17.2 * this._camZoom;

    this._camera.position.x += (desiredCamX - this._camera.position.x) * Math.min(1, rawDt * 7.5);
    this._camera.position.y += (desiredCamY - this._camera.position.y) * Math.min(1, rawDt * 7.5);
    this._camera.position.z += (desiredCamZ - this._camera.position.z) * Math.min(1, rawDt * 7.5);
    this._camera.lookAt(followX, 0.3, followZ - 0.8);
  }

  private _clampAndCollideWorld(pos: THREE.Vector3, radius: number): void {
    const lim = this._stage.arenaHalfSize - radius - 0.25;
    pos.x = Math.max(-lim, Math.min(lim, pos.x));
    pos.z = Math.max(-lim, Math.min(lim, pos.z));

    if (this._stage.hasBaseCore) {
      const dx = pos.x - this._corePos.x;
      const dz = pos.z - this._corePos.z;
      const d = Math.hypot(dx, dz);
      const minD = 1.85 + radius;
      if (d < minD && d > 0.001) {
        pos.x = this._corePos.x + (dx / d) * minD;
        pos.z = this._corePos.z + (dz / d) * minD;
      }
    }

    for (const h of this._hazards) {
      if (h.destroyed) continue;
      if (
        h.kind === 'brick_wall' ||
        h.kind === 'steel_block' ||
        h.kind === 'watchtower' ||
        h.kind === 'shield_generator'
      ) {
        const dx = pos.x - h.pos.x;
        const dz = pos.z - h.pos.z;
        const d = Math.hypot(dx, dz);
        const minD = h.radius + radius;
        if (d < minD && d > 0.001) {
          pos.x = h.pos.x + (dx / d) * minD;
          pos.z = h.pos.z + (dz / d) * minD;
        }
      }
    }
  }

  private _applySmartAimAssist(rawX: number, rawZ: number, coneDeg: number): { x: number; z: number } {
    const cosThresh = Math.cos((coneDeg * Math.PI) / 180);
    let bestScore = coneDeg >= 180 ? -2 : cosThresh;
    let bestDist = 26;
    let outX = rawX;
    let outZ = rawZ;

    const candidates: THREE.Vector3[] = this._enemies.map((e) => e.pos);
    if (this._boss) candidates.unshift(this._boss.pos);

    for (const tp of candidates) {
      const dx = tp.x - this._heroPos.x;
      const dz = tp.z - this._heroPos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.2 || d > 25) continue;
      const nx = dx / d;
      const nz = dz / d;
      const dot = rawX * nx + rawZ * nz;
      if (coneDeg >= 180) {
        if (d < bestDist) {
          bestDist = d;
          outX = nx;
          outZ = nz;
        }
      } else if (dot > bestScore) {
        bestScore = dot;
        outX = nx;
        outZ = nz;
      }
    }
    return { x: outX, z: outZ };
  }

  private _findNearestTarget(from: THREE.Vector3, maxRange: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bestD = maxRange;
    if (this._boss) {
      const d = from.distanceTo(this._boss.pos);
      if (d < bestD) {
        bestD = d;
        best = this._boss.pos;
      }
    }
    for (const en of this._enemies) {
      const d = from.distanceTo(en.pos);
      if (d < bestD) {
        bestD = d;
        best = en.pos;
      }
    }
    return best;
  }

  private _rand(): number {
    if (!this._useSeededRng) return Math.random();
    let t = (this._rngState += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private _getBaseAtk(): number {
    return 32 + this._buildStats.atkBonus + this._crystalAtkBonus + (this._level - 1) * 3.5;
  }

  /** E(L) = round(12 * L^1.55 + 8 * L) from Gemini context */
  private _getRequiredXP(lv: number): number {
    return Math.round(12 * Math.pow(lv, 1.55) + 8 * lv);
  }

  private _gainXP(amount: number): void {
    this._xp += amount;
    const needed = this._getRequiredXP(this._level);
    if (this._xp >= needed) {
      this._xp -= needed;
      this._level++;
      this._paused = true;
      this._levelUpPending = true;
      this._needsStaticRender = true;
      audioManager.playFanfare('levelup');
      this._particles.spawnShockRing(this._heroPos, 0xfacc15, 0.5, 4.8, 0.45);
      const offers = this.generateRogueOffers();
      this._emitHud();
      this._callbacks.onLevelUpOffer(offers, this._level);
    }
  }

  private _addSynergy(amount: number): void {
    if (this._combinerState !== 'separated') return;
    const mult = this._buildStats.coreAbility === 'synergy_core' ? 1.45 : 1.0;
    this._synergyEnergy = Math.min(100, this._synergyEnergy + amount * mult);
  }

  private _addTrauma(amount: number): void {
    this._trauma = Math.min(1.0, this._trauma + amount);
  }

  private _lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * Math.min(1, t);
  }

  private _evaluateStarCondition(c: StarCondition, victory: boolean): boolean {
    if (!victory && c.type === 'clear') return false;
    switch (c.type) {
      case 'clear':
        return victory;
      case 'base_hp_pct':
        return this._stage.hasBaseCore ? (this._baseHp / this._baseMaxHp) * 100 >= c.threshold : true;
      case 'hero_hp_pct':
        return (this._heroHp / this._heroMaxHp) * 100 >= c.threshold;
      case 'time_under':
        return this._realElapsedSec <= c.threshold;
      case 'parries_at_least':
        return this._parries >= c.threshold;
      case 'barrel_kills':
        return this._barrelKills >= c.threshold;
      case 'no_train_hit':
        return this._trainHitHeroCount === 0;
      case 'lava_hits_under':
        return this._lavaHits < c.threshold;
      case 'bricks_at_least':
        return this._bricksCollected >= c.threshold;
      case 'combo_at_least':
        return this._maxCombo >= c.threshold;
      case 'no_revive':
        return !this._usedRevive;
    }
  }

  private _finishBattle(victory: boolean): void {
    if (this._ended) return;
    this._ended = true;
    this._paused = true;
    this._vignetteEl?.classList.remove('danger-active');
    audioManager.setLowHpTension(false);

    const starResults = this._stage.starConditions.map((c) => ({
      label: c.label,
      achieved: victory ? this._evaluateStarCondition(c, true) : false,
    }));
    const starsEarned = victory ? Math.max(1, starResults.filter((s) => s.achieved).length) : 0;

    const coinsReward = victory
      ? this._stage.rewardCoins + starsEarned * 45 + Math.round(this._bricksCollected * 0.4)
      : Math.round(this._stage.rewardCoins * 0.25 + this._bricksCollected * 0.3);
    const crystalsReward = victory ? this._stage.rewardCrystals + (starsEarned === 3 ? 10 : 0) : 0;

    if (victory) audioManager.playFanfare('victory');

    this._emitHud();
    this._callbacks.onBattleEnd({
      stageId: this._stage.id,
      stageName: this._stage.name,
      victory,
      elapsedSec: Math.round(this._realElapsedSec),
      starsEarned,
      starResults,
      kills: this._kills,
      parries: this._parries,
      maxCombo: this._maxCombo,
      bricksCollected: this._bricksCollected,
      barrelKills: this._barrelKills,
      evolutionsAwakened: [...this._evolutionTitles],
      coinsReward,
      crystalsReward,
      chestEarned: victory ? (this._isFirstClear ? this._stage.firstClearChest : starsEarned === 3 ? 'blue' : 'wood') : null,
      isFirstClear: this._isFirstClear,
      isUgc: this._isUgc,
      seed: this._stage.seed,
    });
  }

  private _spawnFloatingText(worldPos: THREE.Vector3, text: string, color: string, big: boolean): void {
    if (this._damageLayer && this._damageLayer.childElementCount > 24) return;
    const p = worldPos.clone();
    p.y += 1.6;
    p.project(this._camera);
    if (p.z > 1) return;
    if (this._native) {
      const { width, height } = this._native.size();
      this._native.float((p.x + 1)*width/2,(1-p.y)*height/2,text,color,big);
      return;
    }
    if (!this._damageLayer) return;
    const sx = (p.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-p.y * 0.5 + 0.5) * window.innerHeight;

    const el = document.createElement('div');
    el.className = big ? 'dmg-float dmg-big' : 'dmg-float';
    el.textContent = text;
    el.style.left = `${sx}px`;
    el.style.top = `${sy}px`;
    el.style.color = color;
    this._damageLayer.appendChild(el);
    setTimeout(() => el.remove(), big ? 950 : 620);
  }

  public getSnapshot(): BattleHudSnapshot {
    const modeNames: Record<StageDef['mode'], string> = {
      core_defense: '核心塔防',
      mobile_assault: '机动歼灭',
      furnace_survival: '熔炉突围',
      dual_core: '双核攻坚',
      abyss_raid: '深海突击',
      dino_hunt: '史前狩猎',
    };
    const weaponsArr = Array.from(this._weapons.entries()).map(([id, level]) => {
      const def = WEAPONS[id];
      return {
        id,
        level,
        evolved: this._evolutions.has(def.evolutionId),
        name: this._evolutions.has(def.evolutionId) ? def.evolutionName : def.name,
        icon: def.icon,
      };
    });
    const passivesArr = Array.from(this._passives.entries()).map(([id, level]) => ({
      id,
      level,
      name: PASSIVES[id].name,
    }));

    const activeShieldTurrets = this._boss
      ? this._boss.parts.filter((p) => !p.destroyed && p.role === 'shield_turret').length
      : 0;

    return {
      stageName: this._stage.name,
      modeLabel: modeNames[this._stage.mode],
      elapsedSec: Math.floor(this._elapsedSec),
      wave: this._waveIndex + 1,
      maxWaves: this._stage.waves.length,
      enemiesRemaining: this._enemies.length + (this._boss ? 1 : 0),
      heroHp: Math.ceil(this._heroHp),
      heroMaxHp: this._heroMaxHp,
      heroArmorTotal:
        this._dirArmor.front + this._dirArmor.left + this._dirArmor.right + this._dirArmor.rear,
      heroArmorMax: this._dirArmorMax,
      baseHp: Math.ceil(this._baseHp),
      baseMaxHp: this._baseMaxHp,
      hasBaseCore: this._stage.hasBaseCore,
      level: this._level,
      xp: this._xp,
      xpNeeded: this._getRequiredXP(this._level),
      combo: this._combo,
      maxCombo: this._maxCombo,
      parries: this._parries,
      kills: this._kills,
      bricksCollected: this._bricksCollected,
      shieldReadyRatio:
        this._shieldMaxCd > 0 ? Math.max(0, 1 - this._shieldCooldown / this._shieldMaxCd) : 1,
      shieldActive: this._shieldActive,
      shieldParryWindow: this._shieldActive && this._shieldElapsed <= this._parryWindow,
      shieldCooldownSec: Number(this._shieldCooldown.toFixed(1)),
      synergyEnergy: Math.floor(this._synergyEnergy),
      combinerState: this._combinerState,
      combinerRemainSec: Math.ceil(this._combinerTimer),
      weapons: weaponsArr,
      passives: passivesArr,
      boss: this._boss
        ? {
            name: this._boss.bp.name,
            title: this._boss.bp.title,
            portrait: this._boss.bp.portrait,
            hp: Math.max(0, Math.ceil(this._boss.hp)),
            maxHp: this._boss.maxHp,
            phase: this._boss.phase,
            paralyzed: this._boss.paralyzedTimer > 0,
            shielded: activeShieldTurrets > 0,
            parts: this._boss.parts.map((p) => ({
              name: p.name,
              role: p.role,
              hp: Math.max(0, Math.ceil(p.hp)),
              maxHp: p.maxHp,
              destroyed: p.destroyed,
            })),
            tacticHint: this._boss.bp.tacticHint,
          }
        : null,
      starLive: this._stage.starConditions.map((c) => ({
        label: c.label,
        met: this._evaluateStarCondition(c, true),
      })),
      lowHpDanger:
        this._heroHp / this._heroMaxHp < 0.26 ||
        (this._stage.hasBaseCore && this._baseHp / this._baseMaxHp < 0.26),
      paused: this._paused,
      reviveAvailable: this._reviveAvailable,
    };
  }

  private _emitHud(): void {
    this._callbacks.onHudUpdate(this.getSnapshot());
  }

  private _installPlaytestBridge(): void {
    (window as unknown as Record<string, unknown>).__OHMYGAME_PLAYTEST__ = {
      snapshot: () => ({
        screen: 'battle',
        ...this.getSnapshot(),
        heroPos: [Number(this._heroPos.x.toFixed(2)), Number(this._heroPos.z.toFixed(2))],
        activeBricks: this._particles.activeBrickCount,
        gpuMemory: { ...this._renderer.info.memory },
      }),
      triggerParryShield: () => this.triggerHexShield(),
      summonBossNow: () => {
        if (!this._boss && this._stage.boss) {
          this._spawnBoss(this._stage.boss);
        }
      },
      step: (ms = 100) => {
        const steps = Math.max(1, Math.ceil(ms / 16));
        for (let i = 0; i < steps; i++) this._stepSimulation(0.016, 0.016);
        return this.getSnapshot();
      },
    };
  }

  public dispose(): void {
    this._disposed = true;
    if (!this._native) this._unbindEvents();
    this._vignetteEl?.classList.remove('danger-active');
    audioManager.setLowHpTension(false);
    this._disposeScene();
    if (this._native) return;
    const g = window as unknown as Record<string, unknown>;
    if (g.__OHMYGAME_PLAYTEST__) delete g.__OHMYGAME_PLAYTEST__;
    this._renderer.dispose();
    if (this._damageLayer) this._damageLayer.innerHTML = '';
  }

  private _unbindEvents() {
    cancelAnimationFrame(this._rafId);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('contextmenu', this._onContextMenu);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('blur', this._onClearInput);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
  }

  private _disposeScene() {
    this._particles.dispose();
    this._scene.traverse((obj) => {
      const dl = obj as THREE.DirectionalLight;
      if (dl.isDirectionalLight && dl.shadow?.map) {
        dl.shadow.map.dispose();
      }
    });
    disposeObject3D(this._scene);
    this._studioEnv?.dispose();
    this._studioEnv = null;
    this._sharedBulletGeo.dispose();
    this._sharedEnemyOrbGeo.dispose();
    this._sharedRailGeo.dispose();
    this._enemies.length = 0;
    this._projectiles.length = 0;
    this._lasers.length = 0;
    this._pickups.length = 0;
    this._meteors.length = 0;
    this._hazards.length = 0;
    this._pendingBarrelChain.length = 0;
    this._boss = null;
  }
}
