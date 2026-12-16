import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paints, STOCK } from '../rally/Workshop';
import type { Part, RallyRun } from './RallyRun';

type XYZ = [number, number, number];
const RED = 0xff1e36,
  CHERRY = 0xb10926,
  IVORY = 0xfff4dc;
const INK = 0x111a32,
  SLATE = 0x33415c,
  CHROME = 0xbbd6e8;
const GOLD = 0xffb310,
  LEMON = 0xffe51a,
  BLUE = 0x009ef3,
  ICE = 0x5df6ff;
const AXLE = 0.96,
  RADIUS = 0.47,
  TAU = Math.PI * 2;

// A part is one rigid, vertex-coloured mesh, even when built from many bricks.
class Pieces {
  private pieces: THREE.BufferGeometry[] = [];

  add(geometry: THREE.BufferGeometry, paint: number, at: XYZ, rotation?: XYZ) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (rotation) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)));
    g.translate(...at);
    g.deleteAttribute('uv');
    const tint = new THREE.Color(paint);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.pieces.push(g);
  }

  box(paint: number, at: XYZ, size: XYZ, radius = 0, rotation?: XYZ) {
    const g = radius ? new RoundedBoxGeometry(...size, 1, radius) : new THREE.BoxGeometry(...size);
    this.add(g, paint, at, rotation);
  }

  disc(paint: number, at: XYZ, r: number, h: number, axis: 'x' | 'y' | 'z' = 'y', segments = 14) {
    const g = new THREE.CylinderGeometry(r, r, h, segments);
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    this.add(g, paint, at);
  }

  bake() {
    const merged = mergeGeometries(this.pieces);
    this.pieces.forEach((g) => g.dispose());
    this.pieces.length = 0;
    return merged;
  }
}

function buildShell(RED = 0xff1e36) {
  const p = new Pieces();
  p.box(INK, [0, 0.39, 0], [1.29, 0.23, 3.02], 0.055);
  p.box(CHERRY, [0, 0.65, 0], [1.34, 0.41, 3.02], 0.055);
  p.box(RED, [0, 0.89, 0], [1.46, 0.25, 3.02], 0.06);
  p.box(INK, [0, 1.24, -0.13], [1.45, 0.46, 1.27], 0.045);
  p.box(RED, [0, 1.535, -0.13], [1.54, 0.16, 1.46], 0.058);

  for (const s of [-1, 1]) {
    // Two sloped panes. A narrow light stripe stays visible even without an environment map.
    const rake: XYZ = [-0.34 * s, 0, 0];
    const z = -0.13 + s * 0.715;
    p.box(INK, [0, 1.235, z], [1.47, 0.49, 0.09], 0.032, rake);
    p.box(0x0385c7, [0, 1.235, z + s * 0.046], [1.28, 0.385, 0.024], 0, rake);
    p.box(0x41cfff, [0, 1.31, z + s * 0.032], [1.28, 0.165, 0.02], 0, rake);
    p.box(0xc0fbff, [-0.18, 1.354, z + s * 0.026], [0.8, 0.034, 0.018], 0, rake);
    p.box(0x087cbc, [s * 0.729, 1.23, -0.13], [0.015, 0.35, 1.16]);
    p.box(0x56dfff, [s * 0.74, 1.344, -0.13], [0.014, 0.093, 1.15]);
    p.box(INK, [s * 0.748, 1.235, -0.005], [0.038, 0.425, 0.1]);

    // Door panels, side mirrors and raised fender plates.
    p.box(RED, [s * 0.788, 0.697, 0], [0.33, 0.608, 0.84], 0.045);
    p.box(IVORY, [s * 0.955, 0.728, 0], [0.024, 0.334, 0.44], 0, [-0.13, 0, 0]);
    p.box(INK, [s * 0.973, 0.828, 0], [0.016, 0.058, 0.194]);
    p.box(INK, [s * 0.973, 0.713, -s * 0.011], [0.016, 0.232, 0.065], 0, [-s * 0.51, 0, 0]);
    p.box(INK, [s * 0.825, 0.427, 0], [0.41, 0.115, 0.87], 0.035);
    p.box(RED, [s * 0.892, 1.127, -0.533], [0.29, 0.15, 0.15], 0.055);
    p.box(CHROME, [s * 0.93, 1.128, -0.457], [0.175, 0.081, 0.02]);
    for (const end of [-1, 1]) {
      p.box(RED, [s * 0.85, 1.012, end * AXLE], [0.465, 0.122, 1.06], 0.042);
      for (const dz of [-0.28, 0, 0.28]) p.disc(RED, [s * 0.93, 1.104, end * AXLE + dz], 0.095, 0.074);
    }

    // Double racing stripes from the bonnet to the rear wing.
    p.box(IVORY, [s * 0.145, 1.017, -1.23], [0.181, 0.012, 0.52]);
    p.box(IVORY, [s * 0.145, 1.617, -0.13], [0.181, 0.009, 1.383]);
    p.box(IVORY, [s * 0.145, 1.017, 1.12], [0.181, 0.012, 0.734]);
    for (const offset of [-0.446, 0, 0.446]) p.disc(RED, [s * 0.59, 1.648, offset - 0.13], 0.104, 0.08);
    p.disc(RED, [s * 0.43, 1.047, -1.275], 0.112, 0.085);

    p.box(INK, [s * 0.564, 1.104, 1.207], [0.125, 0.24, 0.26]);
    p.box(CHERRY, [s * 0.907, 1.245, 1.297], [0.102, 0.214, 0.391], 0.031);
    p.box(IVORY, [s * 0.145, 1.303, 1.283], [0.181, 0.012, 0.3]);
  }
  p.box(RED, [0, 1.237, 1.283], [1.785, 0.12, 0.34], 0.034);

  // Star inset on the studded roof.
  p.disc(GOLD, [0, 1.63, -0.13], 0.453, 0.022, 'y', 30);
  p.disc(INK, [0, 1.646, -0.13], 0.4, 0.014, 'y', 30);
  const star = new THREE.CircleGeometry(0.368, 10, Math.PI / 2);
  const pos = star.attributes.position;
  for (let i = 2; i < pos.count; i += 2) pos.setXY(i, pos.getX(i) * 0.49, pos.getY(i) * 0.49);
  p.add(star, LEMON, [0, 1.656, -0.13], [-Math.PI / 2, 0, 0]);

  // Recessed light clusters, bumper, skid plate and twin pipes.
  for (const side of [-1, 1]) {
    p.box(INK, [0, 0.737, side * 1.507], [1.403, 0.317, 0.067], 0.03);
    p.box(SLATE, [0, 0.472, side * 1.518], [1.55, 0.184, 0.157], 0.046);
    p.box(CHROME, [0, 0.422, side * 1.555], [0.73, 0.113, 0.137], 0.026);
    p.box(GOLD, [0, 0.72, side * 1.544], [0.422, 0.168, 0.027]);
    for (let i = -2; i <= 2; i++) {
      p.box(INK, [i * 0.076, 0.72 + (i % 2 ? 0.035 : -0.035), side * 1.562], [0.076, 0.07, 0.014]);
    }
    for (const s of [-1, 1]) {
      p.box(side > 0 ? 0xff203b : IVORY, [s * 0.463, 0.754, side * 1.55], [0.347, 0.163, 0.04], 0.016);
      p.box(0xffac23, [s * 0.578, 0.754, side * 1.579], [0.094, 0.132, 0.023]);
    }
    p.disc(CHROME, [side * 0.549, 0.36, 1.521], 0.097, 0.209, 'z');
    p.disc(INK, [side * 0.549, 0.36, 1.629], 0.066, 0.016, 'z');
  }
  return p.bake();
}

// Local X is the axle. Shared wheels spin independently of the chassis.
function buildWheel(big: boolean) {
  const p = new Pieces();
  const tread = big ? 0x0465c6 : SLATE;
  p.disc(big ? 0x153c82 : INK, [0, 0, 0], 0.424, 0.432, 'x', 24);
  const steps = big ? 12 : 14;
  for (let i = 0; i < steps; i++) {
    const a = (TAU * i) / steps;
    const c = Math.cos(a),
      s = Math.sin(a);
    p.box(tread, [0, c * 0.426, s * 0.426], [0.448, 0.071, 0.124], 0, [a, i % 2 ? 0.112 : -0.112, 0]);
    if (big) p.box(BLUE, [0.15, c * 0.452, s * 0.452], [0.151, 0.023, 0.108], 0, [a, 0, 0]);
  }
  p.disc(big ? BLUE : INK, [0.201, 0, 0], 0.399, 0.066, 'x', 22);
  p.disc(big ? ICE : IVORY, [0.239, 0, 0], 0.316, 0.026, 'x', 20);
  p.disc(INK, [0.252, 0, 0], 0.257, 0.026, 'x');
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 5;
    p.box(big ? BLUE : RED, [0.271, Math.cos(a) * 0.165, Math.sin(a) * 0.165], [0.046, 0.197, 0.094], 0, [
      a,
      0,
      0,
    ]);
  }
  p.disc(GOLD, [0.286, 0, 0], 0.125, 0.07, 'x', 10);
  p.disc(INK, [0.325, 0, 0], 0.057, 0.021, 'x', 6);
  return p.bake();
}

function buildSprings() {
  const p = new Pieces();
  for (const s of [-1, 1]) {
    // Rear shocks extend beyond the mudguards so the coils read from the chase camera.
    const x = s * 1.184;
    const path = Array.from({ length: 65 }, (_, i) => {
      const a = (TAU * i) / 16;
      return new THREE.Vector3(0.214 * Math.cos(a), (1.19 * i) / 64, 0.214 * Math.sin(a));
    });
    p.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 56, 0.066, 7), LEMON, [x, 0.092, AXLE]);
    p.disc(CHROME, [x, 0.724, AXLE], 0.084, 1.329);
    p.box(INK, [s * 0.912, 0.146, AXLE], [0.49, 0.143, 0.304]);
    p.box(CHERRY, [s * 0.89, 0.99, AXLE], [0.669, 0.135, 0.193]);
    for (const y of [0.071, 1.342]) {
      p.disc(0xf18008, [x, y, AXLE], 0.306, 0.11);
      p.disc(GOLD, [x, y + 0.036, AXLE], 0.314, 0.074);
    }
    p.disc(LEMON, [x, 1.447, AXLE], 0.151, 0.12);
  }
  return p.bake();
}

function attachment(kind: 'wing' | 'float' | 'turbo' | 'magnet') {
  const p = new Pieces();
  for (const s of [-1, 1]) {
    if (kind === 'wing') {
      p.box(INK, [s * 1.61, 0, 0], [2.94, 0.14, 1.02], 0.05, [0, -s * 0.24, s * 0.08]);
      p.box(LEMON, [s * 1.61, 0.085, 0], [2.88, 0.13, 0.94], 0.05, [0, -s * 0.24, s * 0.08]);
      p.box(RED, [s * 2.86, 0.33, 0.31], [0.16, 0.53, 0.91], 0.05, [0.27, 0, -s * 0.12]);
      p.box(IVORY, [s * 2.34, 0.22, 0.19], [0.32, 0.06, 0.94], 0.01, [0, -s * 0.24, s * 0.08]);
      for (let i = 1; i <= 6; i++)
        p.disc(GOLD, [s * (0.38 + i * 0.32), 0.095 + 0.027 * i, (i - 4) * 0.08], 0.1, 0.12);
    } else if (kind === 'float') {
      p.box(INK, [s * 1.32, 0.32, 0], [1.38, 0.22, 0.51], 0.045);
      p.box(0x0774c8, [s * 1.78, 0.39, 0], [0.59, 0.64, 3.75], 0.24);
      p.box(ICE, [s * 1.78, 0.63, 0], [0.57, 0.27, 3.63], 0.11);
      for (const d of [-1, 1]) p.box(IVORY, [s * 1.78, 0.5, d * 1.09], [0.61, 0.64, 0.24], 0.065);
      for (let j = -3; j <= 3; j++) p.disc(BLUE, [s * 1.78, 0.8, j * 0.29], 0.105, 0.084);
    } else if (kind === 'turbo') {
      p.disc(SLATE, [s * 0.52, 0.6, 1.55], 0.35, 0.83, 'z');
      p.disc(GOLD, [s * 0.52, 0.6, 1.95], 0.38, 0.26, 'z');
      p.disc(INK, [s * 0.52, 0.6, 2.09], 0.3, 0.04, 'z');
      p.disc(0xff6510, [s * 0.52, 0.6, 2.12], 0.24, 0.04, 'z');
      p.disc(LEMON, [s * 0.52, 0.6, 2.15], 0.17, 0.04, 'z');
    } else {
      p.box(0xa12afb, [s * 0.49, 1.5, 1.43], [0.36, 0.87, 0.33], 0.055);
      p.box(IVORY, [s * 0.49, 2, 1.43], [0.37, 0.27, 0.34], 0.04);
      p.disc(ICE, [s * 0.49, 2.16, 1.43], 0.12, 0.08);
    }
  }
  if (kind === 'magnet') p.box(0x7018d1, [0, 1.19, 1.43], [1.33, 0.34, 0.33], 0.06);
  return p.bake();
}
function roof(design: string) {
  const p = new Pieces();
  for (let i = 0; i < 15; i++) {
    const x = ((i % 5) - 2) * 0.293,
      z = (Math.floor(i / 5) - 1) * 0.355 - 0.13;
    for (let k = 0; k < Number(design[i + 1]); k++) {
      const paint = [Number('0x' + paints[+design[0]].slice(1)), IVORY, GOLD][k];
      p.box(paint, [x, 1.77 + k * 0.212, z], [0.29, 0.211, 0.35], 0.024);
      p.disc(paint, [x, 1.89 + k * 0.212, z], 0.09, 0.08);
    }
  }
  return p.bake();
}

export class RallyCar {
  readonly root = new THREE.Group();
  private readonly plastic = new THREE.MeshPhongMaterial({
    vertexColors: true,
    shininess: 42,
    specular: 0x3b4352,
  });
  private readonly rubber = new THREE.MeshPhongMaterial({
    vertexColors: true,
    shininess: 22,
    specular: 0x202839,
  });
  private readonly shell = new THREE.Mesh(buildShell(), this.plastic);
  private readonly springs = new THREE.Mesh(buildSprings(), this.plastic);
  private readonly standard = buildWheel(false);
  private readonly wide = buildWheel(true);
  private readonly wheels = Array.from({ length: 4 }, () => new THREE.Mesh(this.standard, this.rubber));
  private readonly suspension: THREE.Mesh;
  private part: Part | null = null;
  private wing = new THREE.Mesh(attachment('wing'), this.plastic);
  private floats = new THREE.Mesh(attachment('float'), this.plastic);
  private turbo = new THREE.Mesh(attachment('turbo'), this.plastic);
  private magnet = new THREE.Mesh(attachment('magnet'), this.plastic);
  private custom = new THREE.Mesh(new THREE.BufferGeometry(), this.plastic);
  private design = STOCK;
  private wheelCount = 4;
  private snapTime = 1;
  private route = '';

  configure(value: string) {
    if (this.design === value) return;
    if (this.design[0] !== value[0]) {
      this.shell.geometry.dispose();
      this.shell.geometry = buildShell(parseInt(paints[+value[0]].slice(1), 16));
    }
    this.custom.geometry.dispose();
    this.custom.geometry = /[123]/.test(value.slice(1)) ? roof(value) : new THREE.BufferGeometry();
    this.design = value;
  }
  sync(run: RallyRun, lobby: boolean) {
    const modern = !!run.build && !lobby;
    const route = modern ? run.route : '';
    if (route !== this.route) {
      this.snapTime = 0;
      this.route = route;
    }
    this.wheelCount = modern ? run.wheels : 4;
    this.wing.visible = modern && run.wings;
    this.floats.visible = modern && run.float;
    this.turbo.visible = modern && run.turbine;
    this.magnet.visible = modern && run.magnet;
    if (!lobby) {
      const part = modern ? (route[0] === 'S' ? 'spring' : route[0] === 'W' ? 'wide' : null) : run.part;
      if (part !== this.part) this.setPart(part);
    }
  }
  private elapsed = 1;
  private lift = 0;
  private fromLift = 0;
  private extension = 0;
  private fromExtension = 0;
  private wasAirborne = false;
  private impact = 0;

  constructor() {
    const p = new Pieces();
    for (const z of [-AXLE, AXLE]) {
      p.disc(SLATE, [0, 0.071, z], 0.072, 1.952, 'x');
      for (const s of [-1, 1]) {
        p.disc(INK, [s * 0.561, 0.474, z], 0.137, 0.817);
        p.disc(CHROME, [s * 0.561, 0.835, z], 0.083, 0.472);
        for (const h of [0.281, 0.534]) p.disc(GOLD, [s * 0.561, h, z], 0.168, 0.128);
      }
    }
    this.suspension = new THREE.Mesh(p.bake(), this.plastic);
    this.wheels.forEach((w) => (w.rotation.order = 'YXZ'));
    this.shell.add(this.custom, this.turbo, this.magnet);
    this.root.add(this.shell, this.wing, this.floats, this.suspension, this.springs, ...this.wheels);
    this.wing.visible = this.floats.visible = this.turbo.visible = this.magnet.visible = false;
    this.update(0, 0, 0, 0, 0);
  }

  setPart(part: Part | null): void {
    this.part = part;
    this.elapsed = 0;
    if (!part) {
      this.lift = this.extension = this.impact = 0;
      this.wasAirborne = false;
    }
    this.fromLift = this.lift;
    this.fromExtension = this.extension;
    for (const wheel of this.wheels) wheel.geometry = part === 'wide' ? this.wide : this.standard;
  }

  update(dt: number, speed: number, steer: number, air: number, time: number): void {
    this.elapsed += dt;
    const spring = this.part === 'spring',
      wide = this.part === 'wide';
    const missing = this.wheelCount < 4;
    this.snapTime += dt;
    const pop = 1 - Math.exp(-this.snapTime * 9) * Math.cos(this.snapTime * 21);
    const attach = this.route.length === 2 ? Math.max(0.01, pop) : 1;
    this.wing.scale.set((air > 0 ? 1 : 0.76) * attach, attach, attach);
    this.wing.position.y = 1.44 + this.lift;
    this.floats.scale.setScalar(attach);
    this.floats.position.y = 0.1 + 0.062 * Math.sin(time * 7);
    this.magnet.scale.setScalar(Math.max(0.01, pop));
    this.turbo.scale.setScalar(Math.max(0.01, pop));
    this.custom.visible = this.custom.geometry.hasAttribute('position');
    this.root.visible = this.wheelCount > 0;
    const t = Math.min(1, this.elapsed / 0.39);
    const snap = t === 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t);
    this.lift = THREE.MathUtils.lerp(this.fromLift, spring ? 0.68 : wide ? 0.56 : 0, snap);
    this.extension = THREE.MathUtils.lerp(this.fromExtension, wide ? 1 : 0, snap);
    if (this.wasAirborne && air < 0.01) this.impact = spring ? 0.23 : 0.1;
    this.wasAirborne = air >= 0.01;
    this.impact *= Math.exp(-dt * 10);
    const wobble = missing ? 0.06 + 0.026 * Math.sin(time * 12) : 0;
    const compress = this.impact - 0.012 * Math.sin(time * 9);
    this.shell.position.y = this.lift - compress + (this.wheelCount === 1 ? 0.35 : 0);
    this.shell.rotation.z = 0.072 * steer - wobble;
    this.shell.rotation.x = 0.61 * wobble;

    const tireScale = 1 + 0.52 * this.extension;
    const center = RADIUS * tireScale;
    const width = 0.907 + 0.216 * this.extension;
    this.suspension.position.y = center - 0.04;
    this.suspension.scale.set(width / 0.907, Math.max(0.21, 0.36 + this.lift - compress - center * 0.4), 1);
    this.springs.visible = spring;
    this.springs.position.y = center + 0.437;
    this.springs.scale.y = Math.max(0.01, snap - compress * 0.91);
    for (let i = 0; i < this.wheels.length; i++) {
      const wheel = this.wheels[i];
      const side = i % 2 ? 1 : -1,
        front = i < 2;
      wheel.visible = i < this.wheelCount;
      const scale = this.wheelCount === 1 ? 1.66 : tireScale;
      const radius = RADIUS * scale;
      if (this.wheelCount === 1) wheel.position.set(0, radius, 1.15);
      else wheel.position.set(side * width, radius, front ? -AXLE : AXLE);
      wheel.scale.set(side * scale * (1 + 0.16 * this.extension), scale, scale);
      wheel.rotation.y = front ? -0.32 * steer : 0;
      wheel.rotation.x = (wheel.rotation.x - (speed * dt) / radius) % TAU;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.clear();
    for (const g of [
      this.standard,
      this.wide,
      this.shell.geometry,
      this.springs.geometry,
      this.suspension.geometry,
      this.custom.geometry,
      this.wing.geometry,
      this.turbo.geometry,
      this.magnet.geometry,
      this.floats.geometry,
    ])
      g.dispose();
    this.plastic.dispose();
    this.rubber.dispose();
  }
}
