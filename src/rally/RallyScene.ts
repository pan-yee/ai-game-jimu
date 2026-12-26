import * as T from 'three';
import { STOCK } from './Workshop';
import { CombatVisuals, makeSky, Shockwaves, Slipstream } from './RallyEffects';
import { createStudioEnv, type StudioEnv } from './StudioEnv';
import { RallyCar } from './RallyCar';
import { Islands } from './Islands';
import { Track } from './Track';
import { roadX, roadYaw } from './Road';
import { podiumView } from './PodiumView';
import { tourWorld } from './TourWorlds';
import { Wreckage } from './Wreckage';
import { GhostCar } from './GhostCar';
import type { GhostFrame } from './TimeTrial';
import { LENGTH, clamp, RallyRun, Part, RunEvent } from './RallyRun';
import { castleImpactShake } from './SmashFinale';
import { saveManager } from '../systems/SaveManager';

export interface NativeSurface {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  createCanvas: () => HTMLCanvasElement;
  clientWidth: number;
  clientHeight: number;
  pixelRatio: number;
}

function contactShadow(canvas: HTMLCanvasElement) {
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  if (c.createRadialGradient) {
    const pen = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    pen.addColorStop(0, 'rgba(255,255,255,.72)');
    pen.addColorStop(0.55, 'rgba(255,255,255,.30)');
    pen.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = pen;
    c.fillRect(0, 0, 128, 128);
  } else {
    for (let radius = 64; radius > 8; radius -= 3) {
      c.fillStyle = 'rgba(255,255,255,.06)';
      c.beginPath();
      c.arc(64, 64, radius, 0, 2 * Math.PI);
      c.fill();
    }
  }
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas),
      color: 0x1d5e7a,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

type Chip = { pos: T.Vector3; v: T.Vector3; color: T.Color; life: number; size: number };
const props = new T.Object3D();
const palette = [0xff5041, 0x23dcf6, 0xffcc0c, 0x50e298, 0xfffbdb];
const skies = [
  [0xc4f4ff, 0x128ee6, 0xfff1d7, 0xd3f2ff],
  [0xc8f7ff, 0x355cca, 0xfff6f7, 0x91ebff],
  [0xffbf72, 0xd53f68, 0xffe3bd, 0xffb69d],
];
// Sky-tinted shadow hues per world (never muddy black)
const worldShadows = [0x1d5e7a, 0x3c68a8, 0x7a3f24, 0x3d1736, 0x6b3b6e, 0x0d2048, 0x145242, 0x241452];
const courseShadows = [0x1d5e7a, 0x3c68a8, 0x3d1736];
const worldHemi: [number, number][] = [
  [0xeafbff, 0xe8c49e],
  [0xeaffff, 0x98d8e8],
  [0xfff0c8, 0xd98f54],
  [0xffcba8, 0x6e3252],
  [0xffe8f0, 0xb88ab8],
  [0x86c8ff, 0x283a6e],
  [0xe8ffce, 0x589460],
  [0xc4a4ff, 0x3a2068],
];
const courseHemi: [number, number][] = [
  [0xeafbff, 0xe8c49e],
  [0xdff6ff, 0x96b8e0],
  [0xffcba8, 0x6e3252],
];

export class RallyScene {
  private renderer: T.WebGLRenderer;
  private world = new T.Scene();
  private camera = new T.PerspectiveCamera(54, 1, 0.1, 125);
  private view = new T.Vector3();
  private car = new RallyCar();
  private islands = new Islands(LENGTH);
  private track: Track;
  private makeCanvas: () => HTMLCanvasElement;
  private studioEnv: StudioEnv | null = null;
  private hemi = new T.HemisphereLight(0xeefaff, 0xe8c49e, 0.88);
  private shadow: ReturnType<typeof contactShadow>;
  private contacts: T.InstancedMesh;
  private sky = makeSky();
  private wind = new Slipstream();
  private waves = new Shockwaves();
  private combat = new CombatVisuals();
  private key = new T.DirectionalLight(0xfff3de, 1.68);
  private rim = new T.DirectionalLight(0xeefbff, 0.65);
  private perfTier = 2;
  private frameAvg = 16;
  private perfHold = 0;
  private landing = 0;
  private rush = 0;
  private nitroRush = 0;
  private brakeDip = 0;
  private follow = 0;
  private lean = 0;
  private reduced = false;
  private finishAge = 0;
  private finishSide = 1;
  private previewPart: Part | null = null;
  private flecks = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 260);
  private chips: Chip[] = [];
  private snap = 0;
  private impact = 0;
  private clock = 0;
  private debris = new Wreckage();
  private ghost = new GhostCar();
  private pivot = new T.Vector3();
  private rival: GhostFrame | null = null;
  private badge = 0;
  private angle = 0;
  private dust = 0;
  private portrait = false;
  private aspect = 1;
  private quality = true;

  get nativeRenderer() {
    return this.renderer;
  }

  constructor(private parent: HTMLElement | NativeSurface) {
    const scene = this.world;
    this.makeCanvas =
      'gl' in parent ? () => parent.createCanvas() : () => document.createElement('canvas');
    if ('gl' in parent) {
      this.shadow = contactShadow(this.makeCanvas());
      this.renderer = new T.WebGLRenderer({ canvas: parent.canvas, context: parent.gl });
    } else {
      this.shadow = contactShadow(this.makeCanvas());
      this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      this.renderer.domElement.setAttribute('aria-hidden', 'true');
      parent.appendChild(this.renderer.domElement);
    }
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.studioEnv = createStudioEnv(this.renderer, this.makeCanvas);
    if (this.studioEnv) scene.environment = this.studioEnv.texture;
    this.track = new Track(0, undefined, this.makeCanvas);
    this.key.castShadow = true;
    this.key.shadow.bias = -0.0008;
    this.key.shadow.normalBias = 0.035;
    this.key.shadow.camera.left = -16;
    this.key.shadow.camera.right = 16;
    this.key.shadow.camera.top = 22;
    this.key.shadow.camera.bottom = -14;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 56;
    this.key.shadow.mapSize.set(1024, 1024);
    this.contacts = new T.InstancedMesh(this.shadow.geometry, this.shadow.material, 4);
    this.contacts.frustumCulled = false;
    this.contacts.count = 0;
    scene.fog = new T.Fog(0xbcecff, 34, 88);
    this.rim.position.set(4, 4, 5);
    this.flecks.frustumCulled = false;
    this.flecks.count = 0;
    scene.add(
      this.hemi,
      this.key,
      this.key.target,
      this.rim,
      this.sky,
      this.wind.group,
      this.waves.mesh,
      this.combat.root,
      this.ghost.root,
      this.debris.root,
      this.islands.root,
      this.track.root,
      this.car.root,
      this.shadow,
      this.contacts,
      this.flecks,
    );
    this.resize();
    this.preview('wide');
  }
  resize() {
    const w = this.parent.clientWidth || innerWidth,
      h = this.parent.clientHeight || innerHeight;
    this.aspect = this.camera.aspect = w / h;
    this.portrait = w / h <= 1.13;
    this.quality = saveManager.profile.settings.highGraphics;
    const parent = this.parent;
    const native = 'gl' in parent;
    this.reduced = !native && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const ratio = native ? parent.pixelRatio : window.devicePixelRatio;
    const dprCap = !this.quality ? 1.2 : this.perfTier === 2 ? 2 : this.perfTier === 1 ? 1.5 : 1.15;
    this.renderer.setPixelRatio(Math.min(ratio || 1, dprCap));
    this.renderer.setSize(w, h, !native);
    const shadowsOn = this.quality && this.perfTier > 0;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.key.castShadow = shadowsOn;
    const mapSize = this.perfTier === 2 ? 1024 : 512;
    if (this.key.shadow.mapSize.x !== mapSize) {
      this.key.shadow.mapSize.set(mapSize, mapSize);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
  }
  preview(part: Part | null) {
    this.previewPart = part;
    this.car.setPart(part);
  }
  setBadge(value: number) {
    if (this.badge === value) return;
    this.badge = value;
    this.car.setBadge(value);
  }
  setGhost(frame: GhostFrame | null) {
    this.rival = frame;
  }
  turn(amount: number) {
    this.angle += amount;
  }
  reset() {
    this.chips.length = 0;
    this.waves.reset();
    this.debris.reset();
    this.rival = null;
    this.angle = this.dust = this.snap = this.impact = 0;
    this.rush = this.nitroRush = this.brakeDip = this.follow = this.lean = this.landing = this.finishAge = 0;
    this.car.setPart(null);
    this.car.update(0.45, 0, 0, 0, 0);
  }
  effect(type: RunEvent | 'finish', run: RallyRun) {
    const toss = (colors: number[], n: number, energy: number, forward = 0, lift = 0.7) =>
      this.burst(run, colors, n, energy, forward, lift);
    const cx = roadX(run.d, run.build?.course) + run.x;
    const cz = -run.d;
    const allowWave = !this.reduced && this.quality;
    if (type === 'hit') {
      toss([0xff3020, 0xfff4be, 0x2d3758], 25, 6);
      if (allowWave) this.waves.spawn(cx, 0.25, cz, 0xff4938, 4.4, 0.36);
      this.impact = 0.3;
      if (run.build) this.debris.hit(this.car, run);
      if (run.crashed) toss(palette, 75, 7);
    } else if (type === 'smash') {
      this.finishSide = run.x > 0 ? -1 : 1;
      this.impact = castleImpactShake(run.smashed, run.hits);
      const gate = tourWorld(run.stage?.world)?.castle;
      if (allowWave) {
        this.waves.spawn(cx, 0.3, cz, 0xffdf32, 11.2, 0.62);
        this.waves.spawn(cx, 0.38, cz, gate?.[1] ?? 0x18f5ff, 8.2, 0.5);
        this.waves.spawn(cx, 0.45, cz, 0xff5346, 6.2, 0.42);
      }
      if (!this.reduced) {
        toss(
          [0xffec7d, 0xffffff, 0xff5041, gate?.[0] ?? 0x149aff, gate?.[1] ?? 0xff7044, 0x50e298, 0xffcc00],
          48 + run.smashed * 20,
          6.4 + run.smashed * 1.15,
          1.4,
          1.35,
        );
      }
    } else if (type === 'spring' || type === 'wide') {
      if (!run.build || run.route.length === 1) this.car.setPart(type);
      this.snap = 0.45;
      const tint = run.lastPerfect ? 0xffdf32 : type === 'spring' ? 0xffca00 : 0x149aff;
      if (allowWave) this.waves.spawn(cx, 0.22, cz, tint, run.lastPerfect ? 5.2 : 3.4, 0.42);
      toss([tint, 0xffffff], 23, 5);
    } else if (type === 'trickLand') {
      if (allowWave) {
        this.waves.spawn(cx, 0.22, cz, 0x3affea, 5.5, 0.45);
        this.waves.spawn(cx, 0.25, cz, 0xffe433, 4.2, 0.38);
      }
      toss([0x3affea, 0xffe433, 0xffffff], 32, 4.2);
    } else if (type === 'finish' && !this.reduced) {
      // Spawn confetti slightly ahead and higher so bricks fountain behind the podium car.
      toss(palette, 80, 7.2, 2.6, 1.8);
    } else if (type === 'land' || type === 'jump') {
      if (type === 'land' && allowWave) this.waves.spawn(cx, 0.16, cz, 0xfff5dc, 3.0, 0.32);
      toss([0xffffff, 0xffb000], 15, 3);
    } else if (type === 'brick' || type === 'bank') {
      if (type === 'bank' && allowWave) this.waves.spawn(cx, run.air + 0.55, cz, 0xffdf32, 2.6, 0.32);
      toss([0xffc000, 0xffff88], type === 'bank' ? 12 : 4, 2.1);
    } else if (type === 'boost') {
      if (allowWave) this.waves.spawn(cx, run.air + 1.1, cz, 0x3effa8, 4.0, 0.36, Math.PI / 2);
      toss([0x11ffff, 0xffffff], 17, 3);
    } else if (type === 'nitroStart') {
      if (allowWave) this.waves.spawn(cx, run.air + 0.9, cz + 1.4, 0x1ef5ff, 4.8, 0.36, Math.PI / 2);
      toss([0x1ef5ff, 0xffe438, 0xff7b1c], 22, 4.2);
    } else if (type === 'nitroSmash' || type === 'missileHit') {
      const b = run.lastCombatBurst;
      const bx = b ? roadX(b.d, run.build?.course) + b.x : cx;
      const bz = b ? -b.d : cz;
      if (allowWave) {
        this.waves.spawn(bx, 0.55, bz, 0xff9f24, 6.2, 0.42);
        this.waves.spawn(bx, 0.65, bz, 0xffe857, 4.2, 0.34);
      }
      this.burstAt(bx, b?.y ?? 0.9, bz, [0xff3b30, 0xfff8e6, 0xffcc11, 0xff781c], 36, 6.6);
      this.impact = Math.max(this.impact, 0.24);
    } else if (type === 'takedown') {
      const b = run.lastCombatBurst;
      const bx = b ? roadX(b.d, run.build?.course) + b.x : cx;
      const bz = b ? -b.d : cz;
      if (allowWave) {
        this.waves.spawn(bx, 0.55, bz, 0x22f5ff, 8.2, 0.52);
        this.waves.spawn(bx, 0.65, bz, 0xffe033, 5.8, 0.42);
      }
      this.burstAt(bx, b?.y ?? 1.0, bz, [b?.color ?? 0xff6b1a, 0xffe033, 0xffffff, 0x18f5ff], 48, 7.6);
      this.impact = Math.max(this.impact, 0.32);
    } else if (type === 'missileFire') {
      toss([0xff9224, 0xfff6a6], 12, 2.8, 1.4, 0.95);
    } else if (type === 'nearMiss') {
      if (allowWave) this.waves.spawn(cx, 0.35, cz, 0x3efbff, 3.6, 0.3);
      toss([0x3efbff, 0xffffff, 0xffe44d], 14, 3.2);
    } else if (type === 'manualJump') {
      if (allowWave) this.waves.spawn(cx, 0.2, cz, 0xffda22, 4.2, 0.34);
      toss([0xffd822, 0xffffff], 18, 3.6);
    }
    if (type === 'land') this.landing = 0.35;
  }
  private burstAt(wx: number, wy: number, wz: number, colors: number[], count: number, energy: number) {
    for (let j = 0; j < count && this.chips.length < 260; j++) {
      const a = Math.random() * Math.PI * 2;
      const v = energy * (0.45 + 0.55 * Math.random());
      this.chips.push({
        pos: new T.Vector3(wx + Math.cos(a) * 0.7, wy + Math.random() * 0.6, wz + Math.sin(a) * 0.7),
        v: new T.Vector3(Math.cos(a) * v, v * (0.9 + Math.random()), Math.sin(a) * v),
        color: new T.Color(colors[j % colors.length]),
        life: energy * 0.11 + 0.28,
        size: 0.14 + energy * 0.025,
      });
    }
  }
  private burst(run: RallyRun, colors: number[], count: number, energy: number, forward = 0, lift = 0.7) {
    const center = roadX(run.d, run.build?.course);
    const dx = roadX(run.d + 1, run.build?.course) - center;
    for (let j = 0; j < count && this.chips.length < 260; j++) {
      const a = Math.random() * Math.PI * 2;
      const v = energy * (0.4 + 0.6 * Math.random());
      this.chips.push({
        pos: new T.Vector3(
          center + run.x + Math.cos(a),
          run.air + lift,
          -run.d - forward + Math.sin(a),
        ),
        v: new T.Vector3(
          Math.cos(a) * v + (run.over ? 0 : run.speed * 0.7 * dx),
          v * (1 + Math.random()),
          Math.sin(a) * v - (run.over ? 0 : run.speed * 0.7),
        ),
        color: new T.Color(colors[j % colors.length]),
        life: energy * 0.12 + 0.24,
        size: 0.08 + energy * 0.025,
      });
    }
  }
  private particles(run: RallyRun, dt: number, lobby = false) {
    this.debris.update(dt);
    this.waves.update(dt);
    if (!lobby && (run.onSand || run.boost > 0 || run.nitroActive || run.turbine) && !run.over) {
      this.dust += dt;
      if (this.dust > (run.nitroActive ? 0.025 : 0.04)) {
        this.dust = 0;
        const colors = run.nitroActive
          ? [0x18f5ff, 0xffe438, 0xff6b1a]
          : run.boost
          ? [0x42ffdf, 0xf9ffff]
          : run.turbine
            ? [0xff5623, 0xffef33]
            : run.onSand
              ? run.currentTerrain === 1
                ? [0x5ef2ff, 0xe6ffff]
                : run.currentTerrain === 2
                  ? [0xc878ff, 0xf2dbff]
                  : [0xfad184, 0xffd25a]
              : run.build?.course === 1
                ? [0x9ff4ff, 0xffffff]
                : [0xfad184, 0xffeeb2];
        this.burst(run, colors, 3, 1.6);
      }
    }
    const mesh = this.flecks;
    mesh.count = 0;
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const p = this.chips[i];
      p.life -= dt;
      p.pos.addScaledVector(p.v, dt);
      p.v.y -= 18 * dt;
      if (p.life <= 0 || p.pos.y < -0.2) {
        this.chips.splice(i, 1);
        continue;
      }
      props.position.copy(p.pos);
      props.rotation.set(i + p.life * 6, p.life * 9, i);
      props.scale.setScalar(p.size * Math.min(1, p.life * 6));
      props.updateMatrix();
      mesh.setMatrixAt(mesh.count, props.matrix);
      mesh.setColorAt(mesh.count++, p.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  private shadows(run: RallyRun, lobby: boolean) {
    const { d, air } = run;
    const x = this.car.root.position.x;
    const height = lobby ? 0.495 : 0.09;
    const angle = this.car.root.rotation.y;
    this.shadow.position.set(x, height, -d);
    this.shadow.rotation.set(-Math.PI / 2, angle, 0, 'YXZ');
    this.shadow.scale.set(4.5, 5.35, 1);
    this.shadow.material.opacity = run.crashed ? 0 : clamp(1 - air * 2.4, 0, 0.46);
    const marks = this.contacts;
    marks.count = 0;
    if (this.shadow.material.opacity === 0) return;
    const wide = lobby ? this.previewPart === 'wide' : run.build ? run.route[0] === 'W' : run.part === 'wide';
    const count = lobby || !run.build ? 4 : run.wheels;
    props.rotation.copy(this.shadow.rotation);
    props.scale.set(wide ? 1.45 : 1.05, wide ? 1.52 : 1.15, 1);
    for (let j = 0; j < count; j++) {
      const a = count === 1 ? 0 : (j % 2 ? 1 : -1) * (wide ? 1.12 : 0.91);
      const b = count === 1 ? 1.15 : j < 2 ? -0.96 : 0.96;
      props.position.set(
        x + a * Math.cos(angle) + b * Math.sin(angle),
        height + 0.003,
        -d + b * Math.cos(angle) - a * Math.sin(angle),
      );
      props.updateMatrix();
      marks.setMatrixAt(marks.count++, props.matrix);
    }
    marks.instanceMatrix.needsUpdate = true;
  }

  renderPhoto(run: RallyRun) {
    const flecks = this.flecks.visible;
    const wreckage = this.debris.root.visible;
    const waves = this.waves?.mesh?.visible;
    this.flecks.visible = this.debris.root.visible = false;
    if (this.waves?.mesh) this.waves.mesh.visible = false;
    try {
      this.render(run, 0, false, false, true);
    } finally {
      this.flecks.visible = flecks;
      this.debris.root.visible = wreckage;
      if (this.waves?.mesh && waves !== undefined) this.waves.mesh.visible = waves;
    }
  }

  render(run: RallyRun, dt: number, lobby: boolean, studio = false, podium = false) {
    if (this.quality !== saveManager.profile.settings.highGraphics) this.resize();
    // Lightweight adaptive PerfGovernor during active races
    if (!lobby && !podium && dt > 0 && dt < 0.1 && this.quality) {
      this.frameAvg += (dt * 1000 - this.frameAvg) * 0.06;
      if (this.frameAvg > 28 && this.perfTier > 0) {
        this.perfHold += dt;
        if (this.perfHold > 1.8) {
          this.perfTier--;
          this.perfHold = 0;
          this.resize();
        }
      } else if (this.frameAvg < 16.5 && this.perfTier < 2) {
        this.perfHold += dt;
        if (this.perfHold > 4.5) {
          this.perfTier++;
          this.perfHold = 0;
          this.resize();
        }
      } else this.perfHold = 0;
    }
    this.clock += dt;
    const t = this.clock,
      x = run.x,
      d = run.d,
      y = run.air;
    this.snap = Math.max(0, this.snap - dt);
    this.impact = Math.max(0, this.impact - dt);
    const move = !this.reduced && saveManager.profile.settings.screenShake;
    const shake = move ? this.impact * 0.54 : 0;
    const kick = this.reduced ? 0 : Math.sin(Math.PI * (this.snap / 0.45));
    this.landing = Math.max(0, this.landing - dt);
    const sink = move ? Math.sin(this.landing * 17) * this.landing * 0.85 : 0;
    this.rush += ((run.boost ? 1 : 0) - this.rush) * (1 - Math.exp(-dt * 9));
    this.nitroRush += ((run.nitroActive ? 1 : 0) - this.nitroRush) * (1 - Math.exp(-dt * 8));
    this.brakeDip += ((run.braking ? 1 : 0) - this.brakeDip) * (1 - Math.exp(-dt * 9));
    this.follow += (x - this.follow) * (1 - Math.exp(-dt * 12));
    this.lean += (run.yaw - this.lean) * (1 - Math.exp(-dt * 7));
    const car = this.car.root;
    const center = roadX(d, run.build?.course);
    const heading = roadYaw(d, run.build?.course);
    const cam = this.camera;
    const world = run.stage?.world;
    if (this.track.course !== run.build?.course || this.track.world !== world) {
      this.track.root.removeFromParent();
      this.track.dispose();
      this.track = new Track(run.build?.course, world, this.makeCanvas);
      this.world.add(this.track.root);
    }
    const biome = run.build?.course ?? 0;
    const [horizon, zenith, key, rim] = tourWorld(world)?.sky ?? skies[biome];
    const [hemiSky, hemiGround] = world !== undefined ? worldHemi[world] : courseHemi[biome];
    this.hemi.color.setHex(hemiSky);
    this.hemi.groundColor.setHex(hemiGround);
    this.hemi.intensity = world === 5 || world === 7 ? 0.98 : 0.88;
    this.shadow.material.color.setHex(world !== undefined ? worldShadows[world] : courseShadows[biome]);
    const sky = this.sky.material.uniforms;
    sky.horizon.value.setHex(horizon);
    sky.zenith.value.setHex(zenith);
    sky.ice.value = biome === 1 ? 1 : 0;
    sky.night.value = world === 7 ? 2 : world === 5 ? 1 : 0;
    sky.clock.value = this.reduced ? 0 : t;
    this.world.fog!.color.setHex(horizon);
    this.key.color.setHex(key);
    this.rim.color.setHex(rim);
    this.key.position.set(center - 9, 16, -d + (lobby || podium ? -8 : 8));
    this.key.target.position.set(center, 0, -d - (lobby || podium ? 0 : 8));
    this.key.target.updateMatrixWorld();
    this.rim.position.set(center + 6, 5, -d + (lobby || podium ? 7 : -6));
    this.car.configure(run.build?.design ?? STOCK);
    // A tour fitting is parked like the garage, with all three modules attached.
    this.car.sync(run, lobby && !(studio && run.stage));
    this.ghost.update(this.rival, run);
    this.track.update(run, t, lobby, this.reduced, podium);
    this.islands.update(d, this.reduced ? 0 : t, run.build?.course, world);
    this.particles(run, dt, lobby);
    const trick = this.reduced ? 0 : run.trickProgress;
    const spin = trick * trick * (3 - 2 * trick) * Math.PI * 2;
    const drift = run.onSand ? Math.sin(trick * Math.PI * 2) * Math.sin(trick * Math.PI) : 0;
    const flip = y > 0 && run.currentTerrain !== 1 ? spin : 0;
    const roll = y > 0 && run.currentTerrain > 0 ? spin : 0;
    this.car.update(dt, run.over ? 0 : run.speed, clamp(run.yaw - drift, -1, 1), y, t);
    car.position.set(x + center, lobby ? 0.47 : y + 0.045, -d);
    const jumpPitch =
      run.jumpTimer > 0
        ? (run.jumpTimer / 0.65 - 0.5) * 0.45
        : y > 0
          ? (27.5 - run.offset) * 0.039 + flip
          : -this.brakeDip * 0.055;
    car.rotation.set(
      jumpPitch,
      lobby
        ? this.angle + (this.reduced ? 0 : 0.115 * Math.sin(t * 0.56))
        : heading - run.yaw * 0.34 + drift * 0.93,
      kick * 0.04 + roll + drift * 0.09,
      'YXZ',
    );
    if (flip || roll) {
      // Rotate around the centre of mass rather than the axle's ground contact.
      this.pivot.set(0, 1.12, 0).applyQuaternion(car.quaternion);
      car.position.sub(this.pivot);
      car.position.y += 1.12;
    }
    this.shadows(run, lobby);
    this.combat.update(run, car, t, lobby, podium);
    this.wind.update(run, t, dt, !lobby && !this.reduced && this.quality, this.car.exhaustMount);
    if (podium) {
      this.finishAge += dt;
      const angle = -0.64 + (this.reduced ? 0 : 0.24 * (1 - Math.exp(-this.finishAge * 1.6)));
      const framing = podiumView(this.aspect, run.wings, run.wheels === 1);
      const radius = framing.radius;
      cam.fov = framing.fov;
      cam.position.set(x + radius * Math.sin(angle), 3.1, -d - radius * Math.cos(angle));
      this.view.set(x, 1.25, -d);
      cam.setViewOffset(
        cam.aspect,
        1,
        cam.aspect * (0.5 - framing.x),
        0.5 - framing.y,
        cam.aspect,
        1,
      );
    } else if (lobby) {
      cam.fov = this.portrait ? clamp(40 / this.aspect, 55, 78) : clamp(69 / this.aspect, 40, 58);
      const r = this.portrait ? (studio ? 8.35 : 7.55) : 7.22;
      const h = studio ? 5.5 : this.portrait ? 3.65 : 3.36;
      cam.position.set(-r * 0.61, h + (this.reduced ? 0 : Math.sin(t * 0.66) * 0.045), -r * 0.79);
      this.view.set(0, studio ? 1.81 : this.portrait ? 1.61 : 1.44, 0);
      cam.clearViewOffset();
      if (this.portrait && studio) {
        cam.setViewOffset(cam.aspect, 1, 0, 0.245, cam.aspect, 1);
      } else if (!this.portrait) {
        const a = cam.aspect;
        cam.setViewOffset(a, 1, -a * 0.19, 0, a, 1);
      }
    } else {
      if (cam.view?.enabled) cam.clearViewOffset();
      cam.fov =
        (this.portrait ? clamp(40 / this.aspect, 55, 70) : 49) +
        (this.reduced ? 0 : this.rush * 5.2 + this.nitroRush * 10.5 - this.brakeDip * 2.5) -
        kick * 2.6;
      // Pull back before the wings unfold, keeping both tips inside a narrow screen.
      const spread =
        this.portrait && run.wings
          ? clamp((run.offset - 5) / 11, 0, 1) * clamp((46 - run.offset) / 9, 0, 1)
          : 0;
      // Ease out over the dramatic 0.55s slow-mo blast, then lower beside the car on its run to the line.
      // A one-wheel finish gets a wider side view to reveal the lost wheels.
      const age = move && run.smashed ? run.smashAge : 0;
      const impact = Math.sin(Math.PI * Math.min(1, age / 0.55)) * (0.78 + run.smashed * 0.24);
      const reveal = 1 - Math.exp(-Math.max(0, age - 0.16) * 4.5);
      const orbit = this.finishSide * reveal * (1.28 + run.hits * 0.66) * (this.portrait ? 0.68 : 1);
      cam.fov += impact * 4.2 - reveal * 2;
      const depth =
        (this.portrait ? clamp((5.28 + 0.8 * spread) / this.aspect, 9.25, 15.5) : 9.1) +
        (this.reduced ? 0 : this.nitroRush * 0.9 - this.brakeDip * 0.35) +
        impact * 0.95 -
        reveal * 0.8;
      const nitroRumble = move && run.nitroActive ? 0.045 : 0;
      const height = (this.portrait ? 6.85 : 5.3) + y * 0.43 - reveal * (1.25 + run.hits * 0.31);
      const lead = this.portrait ? x : 0.72 * x + 0.28 * this.follow;
      const slope = (roadX(d + 13, run.build?.course) - roadX(d - 4, run.build?.course)) / 17;
      cam.position.set(
        center -
          slope * depth +
          lead * (this.portrait ? 0.89 + 0.09 * spread : 0.68) +
          Math.sin(t * 74) * (shake + nitroRumble) +
          orbit,
        height + Math.sin(t * 54) * (shake + nitroRumble) + sink,
        -d + depth,
      );
      // Keep the horizon stable. Moving the aim point independently lets the car
      // lift off the surface without bringing the whole bridge up with it.
      const pitch = Math.atan2(height - y * 0.42 - 1, depth) - T.MathUtils.degToRad(cam.fov) * 0.16;
      this.view.set(
        center + slope * 9 + lead * (this.portrait ? 0.55 + 0.35 * spread : 0.38) - orbit * 9 / depth,
        height - Math.tan(pitch) * (depth + 9),
        -d - 9,
      );
    }
    cam.updateProjectionMatrix();
    cam.lookAt(this.view);
    if (!lobby && !podium && move) cam.rotateZ(-this.lean * 0.029);
    this.renderer.render(this.world, this.camera);
  }
  dispose() {
    this.debris.dispose();
    this.ghost.dispose();
    this.car.dispose();
    this.track.dispose();
    this.islands.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.contacts.dispose();
    this.wind.dispose();
    this.waves.dispose();
    this.combat.dispose();
    this.studioEnv?.dispose();
    this.key.shadow.map?.dispose();
    this.shadow.material.map?.dispose();
    this.shadow.material.dispose();
    this.shadow.geometry.dispose();
    this.flecks.dispose();
    this.flecks.geometry.dispose();
    this.flecks.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    if (!('gl' in this.parent)) this.renderer.domElement.remove();
  }
}
