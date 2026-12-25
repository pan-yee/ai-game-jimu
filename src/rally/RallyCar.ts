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

  // A turned shoulder catches the key light without a texture or extra draw call.
  rim(paint: number, profile: [number, number][], segments = 22) {
    const path = profile.map(([x, radius]) => new THREE.Vector2(radius, x));
    this.add(new THREE.LatheGeometry(path, segments), paint, [0, 0, 0], [0, 0, -Math.PI / 2]);
  }

  bake(...sections: Pieces[]) {
    const all = [this, ...sections];
    const merged = mergeGeometries(this.pieces.concat(...sections.map((section) => section.pieces)));
    // A single material still renders the whole body in one call. Keep its seams
    // so a crash can release the same painted panels without rebuilding them.
    let start = 0;
    for (const section of all) {
      const end = start + section.pieces.reduce((n, g) => n + g.attributes.position.count, 0);
      if (sections.length) merged.addGroup(start, end - start);
      section.pieces.forEach((g) => g.dispose());
      section.pieces.length = 0;
      start = end;
    }
    return merged;
  }
}

function buildShell(RED = parseInt(paints[0].slice(1), 16)) {
  const frame = new Pieces(),
    cabin = new Pieces(),
    top = new Pieces(),
    spoiler = new Pieces();
  const doors = [new Pieces(), new Pieces()];
  const bumpers = [new Pieces(), new Pieces()];
  const fenders = Array.from({ length: 4 }, () => new Pieces());
  let p = frame;
  const shade = new THREE.Color(RED).multiplyScalar(0.53).getHex();
  p.box(INK, [0, 0.39, 0], [1.29, 0.23, 3.02], 0.055);
  p.box(shade, [0, 0.65, 0], [1.34, 0.41, 3.02], 0.055);
  p.box(RED, [0, 0.89, 0], [1.46, 0.25, 3.02], 0.06);
  cabin.box(INK, [0, 1.24, -0.13], [1.45, 0.46, 1.27], 0.045);
  top.box(RED, [0, 1.535, -0.13], [1.54, 0.16, 1.46], 0.058);

  for (const s of [-1, 1]) {
    p = cabin;
    // All four bands lie parallel to the glass, including the white reflection.
    const rake: XYZ = [-0.34 * s, 0, 0];
    const z = -0.13 + s * 0.715;
    p.box(INK, [0, 1.235, z], [1.47, 0.49, 0.09], 0.032, rake);
    const pane = (color: number, x: number, offset: number, w: number, h: number, depth: number) => {
      const y = 1.235 + offset * Math.cos(0.34) + depth * Math.sin(0.34);
      const cz = z + s * (depth * Math.cos(0.34) - offset * Math.sin(0.34));
      p.box(color, [x, y, cz], [w, h, 0.009], 0, rake);
    };
    pane(0x064683, 0, 0, 1.33, 0.39, 0.046);
    pane(0x008ed8, 0, 0.048, 1.33, 0.292, 0.05);
    pane(0x34d4ff, 0, 0.122, 1.33, 0.144, 0.054);
    pane(0xc0fbff, -0.19, 0.137, 0.81, 0.033, 0.058);
    pane(0xc0fbff, 0.297, 0.137, 0.076, 0.033, 0.058);
    p.box(0x06519b, [s * 0.729, 1.23, -0.13], [0.015, 0.35, 1.16]);
    p.box(0x03a9ea, [s * 0.738, 1.276, -0.13], [0.012, 0.247, 1.16]);
    p.box(0x79f3ff, [s * 0.744, 1.36, -0.13], [0.014, 0.079, 1.15]);
    p.box(INK, [s * 0.748, 1.235, -0.005], [0.038, 0.425, 0.1]);

    // Door panels, side mirrors and raised fender plates.
    p = doors[s > 0 ? 1 : 0];
    p.box(RED, [s * 0.788, 0.697, 0], [0.33, 0.608, 0.84], 0.045);
    p.box(IVORY, [s * 0.955, 0.728, 0], [0.024, 0.334, 0.44], 0, [-0.13, 0, 0]);
    p.box(INK, [s * 0.973, 0.828, 0], [0.016, 0.058, 0.194]);
    p.box(INK, [s * 0.973, 0.713, -s * 0.011], [0.016, 0.232, 0.065], 0, [-s * 0.51, 0, 0]);
    p.box(INK, [s * 0.825, 0.376, 0], [0.41, 0.189, 0.94], 0.035);
    p.box(GOLD, [s * 1.03, 0.41, 0], [0.021, 0.055, 0.82]);
    p.box(SLATE, [s * 0.876, 0.26, 0], [0.34, 0.074, 0.76], 0.02);
    p.box(RED, [s * 0.892, 1.127, -0.533], [0.29, 0.15, 0.15], 0.055);
    p.box(CHROME, [s * 0.93, 1.128, -0.457], [0.175, 0.081, 0.02]);
    for (const end of [-1, 1]) {
      p = fenders[(end > 0 ? 2 : 0) + (s > 0 ? 1 : 0)];
      p.box(RED, [s * 0.85, 1.012, end * AXLE], [0.465, 0.122, 1.06], 0.042);
      for (const dz of [-0.28, 0, 0.28]) p.disc(RED, [s * 0.93, 1.104, end * AXLE + dz], 0.095, 0.074);
    }

    // Double racing stripes from the bonnet to the rear wing.
    frame.box(IVORY, [s * 0.145, 1.017, -1.23], [0.181, 0.012, 0.52]);
    top.box(IVORY, [s * 0.145, 1.617, -0.13], [0.181, 0.009, 1.383]);
    frame.box(IVORY, [s * 0.145, 1.017, 1.12], [0.181, 0.012, 0.734]);
    for (const offset of [-0.446, 0, 0.446]) top.disc(RED, [s * 0.59, 1.648, offset - 0.13], 0.104, 0.08);
    frame.disc(RED, [s * 0.43, 1.047, -1.275], 0.112, 0.085);

    p = spoiler;
    p.box(INK, [s * 0.564, 1.104, 1.207], [0.125, 0.24, 0.26]);
    p.box(shade, [s * 0.942, 1.25, 1.297], [0.112, 0.263, 0.457], 0.031);
    p.box(IVORY, [s * 0.145, 1.303, 1.283], [0.181, 0.012, 0.366]);
    p.box(INK, [s * 0.693, 1.239, 1.496], [0.376, 0.09, 0.044]);
  }
  spoiler.box(RED, [0, 1.237, 1.283], [1.85, 0.12, 0.416], 0.034);
  spoiler.box(0xff6533, [0, 1.24, 1.48], [0.905, 0.053, 0.047]);

  // Star inset on the studded roof.
  p = top;
  p.disc(GOLD, [0, 1.63, -0.13], 0.453, 0.022, 'y', 30);
  p.disc(INK, [0, 1.646, -0.13], 0.4, 0.014, 'y', 30);
  const star = new THREE.CircleGeometry(0.368, 10, Math.PI / 2);
  const pos = star.attributes.position;
  for (let i = 2; i < pos.count; i += 2) pos.setXY(i, pos.getX(i) * 0.49, pos.getY(i) * 0.49);
  p.add(star, LEMON, [0, 1.656, -0.13], [-Math.PI / 2, 0, 0]);

  // Recessed light clusters, bumper, skid plate and twin pipes.
  for (const side of [-1, 1]) {
    p = bumpers[side > 0 ? 1 : 0];
    p.box(INK, [0, 0.737, side * 1.507], [1.403, 0.317, 0.067], 0.03);
    p.box(SLATE, [0, 0.472, side * 1.518], [1.6, 0.2, 0.17], 0.046);
    p.box(INK, [0, 0.343, side * 1.51], [1.37, 0.124, 0.189], 0.028);
    p.box(CHROME, [0, 0.399, side * 1.555], [0.756, 0.146, 0.165], 0.026);
    for (let j = -1; j <= 1; j++)
      p.box(INK, [j * 0.185, 0.395, side * 1.642], [0.127, 0.058, 0.018]);
    p.box(GOLD, [0, 0.72, side * 1.544], [0.422, 0.168, 0.027]);
    for (let i = -2; i <= 2; i++) {
      p.box(INK, [i * 0.076, 0.72 + (i % 2 ? 0.035 : -0.035), side * 1.562], [0.076, 0.07, 0.014]);
    }
    for (const s of [-1, 1]) {
      p.box(side > 0 ? 0xff1037 : 0x62d4ff, [s * 0.467, 0.75, side * 1.55], [0.38, 0.203, 0.067], 0.025);
      p.box(side > 0 ? 0xff865e : 0xf6ffff, [s * 0.42, 0.778, side * 1.585], [0.24, 0.098, 0.025]);
      p.box(0xffa312, [s * 0.606, 0.743, side * 1.589], [0.078, 0.164, 0.021]);
      if (side < 0) p.box(GOLD, [s * 0.574, 0.462, -1.607], [0.253, 0.043, 0.024]);
    }
    bumpers[1].disc(CHROME, [side * 0.549, 0.36, 1.565], 0.113, 0.237, 'z');
    bumpers[1].disc(INK, [side * 0.549, 0.36, 1.687], 0.082, 0.016, 'z');
  }
  // Fenders follow wheel order. Lost wheels release the panels above them.
  return frame.bake(cabin, top, ...doors, ...bumpers, spoiler, ...fenders);
}

// One continuous V lug with sloped shoulders, visible from both chase and side views.
function treadBlock() {
  const vertices: number[] = [];
  const quad = (a: XYZ, b: XYZ, c: XYZ, d: XYZ) => vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
  const rows = [-0.22, -0.163, 0, 0.163, 0.22].map((x) => {
    const y = Math.abs(x) > 0.2 ? 0.422 : 0.463;
    const z = Math.abs(x) * 0.35 - 0.04;
    return [
      [x, y, z - 0.057],
      [x, y, z + 0.057],
      [x, 0.343, z + 0.078],
      [x, 0.343, z - 0.078],
    ] as XYZ[];
  });
  for (let j = 0; j < rows.length - 1; j++) {
    const a = rows[j],
      b = rows[j + 1];
    // The tyre wall closes the underside.
    quad(a[0], a[1], b[1], b[0]);
    quad(a[1], a[2], b[2], b[1]);
    quad(a[3], a[0], b[0], b[3]);
  }
  const left = rows[0],
    right = rows[rows.length - 1];
  quad(left[3], left[2], left[1], left[0]);
  quad(right[0], right[1], right[2], right[3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.computeVertexNormals();
  return g;
}

// Local X is the axle. Shared wheels spin independently of the chassis.
function buildWheel(big: boolean) {
  const p = new Pieces();
  const tread = treadBlock();
  const steps = big ? 13 : 15;
  p.rim(big ? 0x0c336a : INK, [
    [-0.224, 0], [-0.224, 0.375], [-0.157, 0.426], [0.16, 0.426],
    [0.218, 0.399], [0.232, 0.378], [0.232, 0.31], [0.214, 0.287], [0.214, 0],
  ]);
  for (let i = 0; i < steps; i++)
    p.add(tread.clone(), big ? 0x096ac9 : 0x303954, [0, 0, 0], [(TAU * i) / steps, 0, 0]);
  tread.dispose();
  p.disc(SLATE, [-0.226, 0, 0], 0.244, 0.022, 'x');
  p.rim(big ? BLUE : SLATE, [[0.23, 0.367], [0.245, 0.35], [0.245, 0.293], [0.21, 0.269]]);
  p.rim(big ? ICE : IVORY, [[0.244, 0.318], [0.262, 0.307], [0.262, 0.272], [0.221, 0.252]]);
  p.disc(INK, [0.221, 0, 0], 0.254, 0.026, 'x', 24);
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 5;
    p.box(big ? BLUE : RED, [0.255, Math.cos(a) * 0.167, Math.sin(a) * 0.167], [0.051, 0.208, 0.092], 0, [
      a,
      0,
      0,
    ]);
  }
  p.rim(GOLD, [[0.247, 0.137], [0.289, 0.137], [0.31, 0.117], [0.31, 0.059]], 12);
  p.disc(INK, [0.314, 0, 0], 0.07, 0.022, 'x', 6);
  p.disc(CHROME, [0.323, 0, 0], 0.038, 0.018, 'x', 6);
  return p.bake();
}

function buildSprings() {
  const pair = [new Pieces(), new Pieces()];
  for (const s of [-1, 1]) {
    const p = pair[s > 0 ? 1 : 0];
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
  return pair[0].bake(pair[1]);
}

function attachment(kind: 'wing' | 'float' | 'turbo' | 'magnet') {
  const pair = [new Pieces(), new Pieces()];
  for (const s of [-1, 1]) {
    const p = pair[s > 0 ? 1 : 0];
    if (kind === 'wing') {
      p.box(INK, [s * 1.61, 0, 0], [2.94, 0.14, 1.02], 0.05, [0, -s * 0.24, s * 0.08]);
      p.box(LEMON, [s * 1.61, 0.085, 0], [2.88, 0.13, 0.94], 0.05, [0, -s * 0.24, s * 0.08]);
      p.box(RED, [s * 2.86, 0.33, 0.31], [0.16, 0.53, 0.91], 0.05, [0.27, 0, -s * 0.12]);
      p.box(IVORY, [s * 2.34, 0.22, 0.19], [0.32, 0.06, 0.94], 0.01, [0, -s * 0.24, s * 0.08]);
      for (let i = 1; i <= 6; i++)
        p.disc(GOLD, [s * (0.38 + i * 0.32), 0.095 + 0.027 * i, (i - 4) * 0.08], 0.1, 0.12);
    } else if (kind === 'float') {
      const x = s * 1.96;
      p.box(SLATE, [s * 0.706, 0.681, 0], [0.193, 0.746, 0.38]);
      p.box(INK, [s * 1.32, 0.32, 0], [1.38, 0.22, 0.51], 0.045);
      p.box(0x0774c8, [x, 0.39, 0], [0.59, 0.64, 3.75], 0.24);
      p.box(ICE, [x, 0.63, 0], [0.57, 0.27, 3.63], 0.11);
      for (const d of [-1, 1]) p.box(IVORY, [x, 0.5, d * 1.09], [0.61, 0.64, 0.24], 0.065);
      for (let j = -3; j <= 3; j++) p.disc(BLUE, [x, 0.8, j * 0.29], 0.105, 0.084);
    } else if (kind === 'turbo') {
      p.disc(SLATE, [s * 0.52, 0.6, 1.55], 0.35, 0.83, 'z');
      p.disc(GOLD, [s * 0.52, 0.6, 1.95], 0.38, 0.26, 'z');
      p.disc(INK, [s * 0.52, 0.6, 2.09], 0.3, 0.04, 'z');
      p.disc(0xff6510, [s * 0.52, 0.6, 2.12], 0.24, 0.04, 'z');
      p.disc(LEMON, [s * 0.52, 0.6, 2.15], 0.17, 0.04, 'z');
      p.disc(IVORY, [s * 0.52, 0.6, 2.18], 0.105, 0.04, 'z');
      for (const dir of [-1, 1]) {
        p.box(INK, [s * 0.52 + dir * 0.369, 0.6, 1.977], [0.052, 0.116, 0.22]);
        p.box(INK, [s * 0.52, 0.6 + dir * 0.369, 1.977], [0.116, 0.052, 0.22]);
      }
    } else {
      p.box(0xa12afb, [s * 0.49, 1.5, 1.43], [0.36, 0.87, 0.33], 0.055);
      p.box(IVORY, [s * 0.49, 2, 1.43], [0.37, 0.27, 0.34], 0.04);
      p.disc(ICE, [s * 0.49, 2.16, 1.43], 0.12, 0.08);
    }
  }
  if (kind === 'magnet') pair[0].box(0x7018d1, [0, 1.19, 1.43], [1.35, 0.34, 0.37], 0.06);
  return pair[0].bake(pair[1]);
}
function roof(design: string) {
  const p = new Pieces();
  for (let i = 0; i < 15; i++) {
    const x = ((i % 5) - 2) * 0.293,
      z = (Math.floor(i / 5) - 1) * 0.355 - 0.13;
    for (let k = 0; k < Number(design[i + 1]); k++) {
      const paint = [Number('0x' + paints[+design[0]].slice(1)), IVORY, GOLD][k];
      // Seat the bottom row on the roof even when no stud is directly underneath.
      const foot = k === 0 ? 0.025 : 0;
      p.box(paint, [x, 1.77 + k * 0.212 - foot, z], [0.29, 0.211 + 2 * foot, 0.35], 0.024);
      p.disc(paint, [x, 1.89 + k * 0.212, z], 0.09, 0.08);
    }
  }
  return p.bake();
}

// The medallion clips to the bonnet studs. Each metal earns another pair of
// feathers on the spoiler, outboard of the magnet and above the turbine ports.
function awardKit(level: number) {
  const [metal, edge, shade, stone] = [
    [0xe48542, 0xffca87, 0x7d3522, 0xffedb3],
    [0xcbe6ff, 0xffffff, 0x557cae, 0x19dafa],
    [0xffb00b, 0xffed76, 0xb35400, 0xee1148],
  ][level - 1];
  const p = new Pieces(),
    tail = [new Pieces(), new Pieces()];
  p.box(shade, [0, 1.07, -1.315], [1.12, 0.078, 0.232], 0.028);
  p.box(metal, [0, 1.122, -1.315], [1.15, 0.065, 0.226], 0.022);
  p.disc(shade, [0, 1.192, -1.397], 0.233, 0.114, 'z', 8);
  p.disc(metal, [0, 1.192, -1.46], 0.21, 0.059, 'z', 8);
  p.disc(INK, [0, 1.192, -1.498], 0.157, 0.039, 'z', 8);
  p.box(stone, [0, 1.192, -1.531], [0.15, 0.15, 0.05], 0.012, [0, 0, Math.PI / 4]);
  if (level === 3) {
    p.box(metal, [0, 1.426, -1.405], [0.12, 0.18, 0.131], 0.01, [0, 0, Math.PI / 4]);
    p.disc(edge, [0, 1.474, -1.414], 0.057, 0.077);
  }
  for (const s of [-1, 1]) {
    const rake: XYZ = [0, 0, s * 0.32];
    p.box(metal, [s * 0.383, 1.22, -1.332], [0.429, 0.095, 0.14], 0, rake);
    p.box(edge, [s * 0.402, 1.257, -1.334], [0.402, 0.027, 0.148], 0, rake);
    if (level === 3)
      p.box(metal, [s * 0.144, 1.378, -1.405], [0.083, 0.17, 0.129], 0, [0, 0, -s * 0.5]);
    p.box(metal, [s * 0.576, 0.484, -1.629], [0.34, 0.114, 0.06], 0.019);
    const fin = tail[s > 0 ? 1 : 0];
    fin.box(metal, [s * 0.712, 1.319, 1.301], [0.363, 0.068, 0.367], 0.014);
    fin.box(shade, [s * 0.929, 1.34, 1.411], [0.157, 0.277, 0.277], 0.027);
    fin.disc(stone, [s * 0.929, 1.394, 1.557], 0.059, 0.037, 'z', 6);
    for (let i = 0; i < level; i++) {
      const x = s * (1.095 + i * 0.044);
      const y = 1.318 + i * 0.137;
      const length = 0.38 + i * 0.122;
      fin.box(metal, [x, y, 1.408], [length, 0.11, 0.145], 0, rake);
      fin.box(edge, [x, y + 0.054, 1.408], [length, 0.026, 0.148], 0, rake);
    }
  }
  return p.bake(...tail);
}

// The mount points are on the chassis, not the breakaway mudguards. Keep the
// centre clear for the player's roof, the medal, and both rear modules.
function speedKit(p: Pieces, s: number) {
  const cyan = 0x00ebff, blue = 0x006adf;
  // A low intake with a dark throat and contrasting vanes on each shoulder.
  p.box(INK, [s * 1.12, 1.02, -0.02], [0.72, 0.3, 0.79], 0.048);
  p.box(blue, [s * 1.24, 1.155, -0.02], [0.79, 0.14, 0.88], 0.037);
  p.box(cyan, [s * 1.27, 1.238, -0.02], [0.72, 0.065, 0.87], 0.023);
  for (const z of [-0.24, 0, 0.24]) {
    p.box(ICE, [s * 1.505, 1.015, z], [0.072, 0.206, 0.063], 0, [-0.39, 0, 0]);
    p.box(INK, [s * 1.248, 1.275, z], [0.447, 0.04, 0.112], 0, [0, -s * 0.25, 0]);
  }
  // Splitter and swept rear winglets have the same white end stripes.
  p.box(INK, [s * 0.63, 0.297, -1.667], [1.26, 0.118, 0.284], 0.023);
  p.box(cyan, [s * 0.63, 0.368, -1.724], [1.26, 0.057, 0.208]);
  p.box(IVORY, [s * 1.04, 0.396, -1.727], [0.127, 0.031, 0.221]);
  p.box(blue, [s * 1.217, 0.416, -1.702], [0.12, 0.231, 0.246], 0.026, [0.22, 0, 0]);
  const sweep: XYZ = [0, -s * 0.27, s * 0.1];
  p.box(INK, [s * 0.93, 1.134, 1.543], [0.22, 0.22, 0.306]);
  p.box(blue, [s * 1.209, 1.15, 1.78], [0.879, 0.16, 0.359], 0, sweep);
  p.box(cyan, [s * 1.209, 1.227, 1.78], [0.879, 0.083, 0.362], 0.018, sweep);
  p.box(IVORY, [s * 1.414, 1.298, 1.838], [0.123, 0.024, 0.362], 0, sweep);
  p.box(cyan, [s * 1.608, 1.252, 1.889], [0.112, 0.42, 0.422], 0.03, [0.24, 0, -s * 0.18]);
}

function treasureKit(p: Pieces, s: number) {
  const brass = 0xbd5b0c, emerald = 0x00f599;
  // Twin brass lockboxes. The jewel on the latch faces outwards and another
  // faces the chase camera, so the silhouette reads from either direction.
  const x = s * 1.145, z = -1.15;
  p.box(INK, [s * 0.776, 1.025, z], [0.32, 0.31, 0.54]);
  p.box(INK, [x, 1.171, z], [0.905, 0.128, 0.822], 0.036);
  p.box(brass, [x, 1.413, z], [0.88, 0.392, 0.798], 0.04);
  p.box(INK, [x, 1.573, z], [0.911, 0.087, 0.841]);
  p.box(GOLD, [x, 1.719, z], [0.925, 0.238, 0.844], 0.057);
  for (const dir of [-1, 1]) {
    const band = x + dir * 0.313;
    p.box(LEMON, [band, 1.495, z], [0.117, 0.695, 0.873], 0.021);
    p.disc(GOLD, [band, 1.879, z], 0.1, 0.091, 'y', 10);
    p.box(INK, [x, 1.516, z + dir * 0.446], [0.252, 0.252, 0.07], 0, [0, 0, 0.785]);
    p.box(emerald, [x, 1.516, z + dir * 0.491], [0.154, 0.154, 0.036], 0, [0, 0, 0.785]);
  }
  p.box(INK, [s * 1.62, 1.523, z], [0.09, 0.299, 0.299], 0, [0.785, 0, 0]);
  p.box(emerald, [s * 1.675, 1.523, z], [0.05, 0.193, 0.193], 0, [0.785, 0, 0]);
}

function stuntKit(p: Pieces, s: number) {
  const lime = 0xadff19, violet = 0x7427cd;
  // Roll hoops run outside the roof studs, straddling the unfolded wings.
  const x = s * 0.829;
  for (const dir of [-1, 1]) {
    const z = -0.133 + dir * 0.988;
    p.box(INK, [s * 0.742, 1.036, z], [0.349, 0.258, 0.292]);
    p.box(lime, [x, 1.483, z], [0.156, 0.79, 0.168], 0.037);
    p.box(violet, [x, 1.231, z], [0.207, 0.202, 0.212]);
    p.box(lime, [x, 1.893, z - dir * 0.118], [0.156, 0.17, 0.385], 0, [dir * 0.695, 0, 0]);
  }
  p.box(lime, [x, 1.994, -0.133], [0.156, 0.171, 1.602], 0.042);
  p.box(INK, [x, 1.994, -0.133], [0.188, 0.201, 0.596], 0.026);
  for (const dir of [-1, 1]) p.disc(lime, [x, 2.108, -0.133 + dir * 0.164], 0.068, 0.066, 'y', 10);
  // Outboard jump jets leave the factory pipes and the upgrade ports open.
  const nozzle = s * 1.265;
  p.box(INK, [s * 0.979, 1.146, 1.564], [0.288, 0.233, 0.329]);
  p.disc(violet, [nozzle, 1.132, 1.704], 0.281, 0.378, 'z');
  p.disc(lime, [nozzle, 1.132, 1.853], 0.306, 0.129, 'z');
  p.disc(INK, [nozzle, 1.132, 1.928], 0.241, 0.053, 'z');
  p.disc(0xe055ff, [nozzle, 1.132, 1.957], 0.168, 0.044, 'z');
  p.disc(IVORY, [nozzle, 1.132, 1.986], 0.087, 0.035, 'z');
}

const chassisKits = [speedKit, treasureKit, stuntKit];

export class RallyCar {
  readonly root = new THREE.Group();
  private readonly plastic = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.3,
    metalness: 0.04,
    envMapIntensity: 0.58,
  });
  private readonly rubber = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.24,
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
  private badge?: THREE.Mesh;
  private badgeLevel = 0;
  private chassis = 0;
  private kit?: THREE.Mesh;
  private readonly kits = new Map<number, THREE.Mesh>();
  private design = STOCK;
  private wheelCount = 4;
  private snapTime = 1;
  private route = '';

  // The jets share the transform of the part they emerge from, including suspension travel.
  get exhaustMount() {
    return this.turbo.visible ? this.turbo : this.shell;
  }

  setBadge(level: number): void {
    const next = Number.isInteger(level) && level >= 1 && level <= 3 ? level : 0;
    if (next === this.badgeLevel) return;
    this.badgeLevel = next;
    this.badge?.removeFromParent();
    this.badge?.geometry.dispose();
    this.badge = next ? new THREE.Mesh(awardKit(next), this.plastic) : undefined;
    if (this.badge) {
      this.badge.castShadow = this.badge.receiveShadow = true;
      this.shell.add(this.badge);
    }
  }

  private setChassis(id: number) {
    if (this.chassis === id) return;
    this.chassis = id;
    this.kit?.removeFromParent();
    this.kit = undefined;
    const build = chassisKits[id - 1];
    if (!build) return;
    this.kit = this.kits.get(id);
    if (!this.kit) {
      const left = new Pieces(), right = new Pieces();
      build(left, -1);
      build(right, 1);
      this.kit = new THREE.Mesh(left.bake(right), this.plastic);
      this.kit.castShadow = this.kit.receiveShadow = true;
      this.kits.set(id, this.kit);
    }
    this.shell.add(this.kit);
  }

  private panels(wheels: number) {
    // The last surviving wheel moves to the centreline.
    return wheels ? this.shell.geometry.groups.length - 4 + (wheels === 1 ? 0 : wheels) : 0;
  }

  // Called before sync(). Hand out the exact previous world poses, including
  // suspension travel, steering, current paint, custom roof and fitted modules.
  lostParts(
    run: RallyRun,
    emit: (mesh: THREE.Mesh, wheel: boolean, panel?: { start: number; count: number }) => void,
  ) {
    if (!run.build || run.wheels >= this.wheelCount) return;
    this.root.updateWorldMatrix(true, true);
    for (let i = run.wheels; i < this.wheelCount; i++) emit(this.wheels[i], true);
    for (let i = this.panels(run.wheels); i < this.panels(this.wheelCount); i++)
      emit(this.shell, false, this.shell.geometry.groups[i]);
    if (!run.crashed) return;
    const modules = [
      this.suspension, this.springs, this.wing, this.floats,
      this.turbo, this.magnet, this.custom, this.badge, this.kit,
    ];
    for (const part of modules) {
      if (!part?.visible) continue;
      if (part.geometry.groups.length) {
        for (const group of part.geometry.groups) emit(part, false, group);
      } else emit(part, false);
    }
  }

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
    this.setChassis(run.build ? run.chassis : 0);
    const modern = !!run.build && !lobby;
    const route = modern ? run.route : '';
    if (route !== this.route) {
      this.snapTime = 0;
      this.route = route;
    }
    this.wheelCount = modern ? run.wheels : 4;
    const visible = this.panels(this.wheelCount);
    this.shell.geometry.setDrawRange(0, this.shell.geometry.groups[visible]?.start ?? Infinity);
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
  private landingAge = 1;
  private previousSpeed = 0;
  private pitch = 0;
  private roll = 0;
  private span = 0.76;

  constructor() {
    const axles = [new Pieces(), new Pieces()];
    for (const z of [-AXLE, AXLE]) {
      const p = axles[z > 0 ? 1 : 0];
      p.disc(SLATE, [0, 0.071, z], 0.072, 1.952, 'x');
      p.disc(INK, [0, 0.071, z], 0.147, 0.334, 'x');
      for (const s of [-1, 1]) {
        p.box(SLATE, [s * 0.33, 0.34, z], [0.115, 0.691, 0.162], 0, [0, 0, -s * 0.59]);
        p.disc(INK, [s * 0.561, 0.474, z], 0.137, 0.817);
        p.disc(CHROME, [s * 0.561, 0.835, z], 0.083, 0.472);
        for (const h of [0.281, 0.534]) p.disc(GOLD, [s * 0.561, h, z], 0.168, 0.128);
      }
    }
    this.suspension = new THREE.Mesh(axles[0].bake(axles[1]), this.plastic);
    for (const m of [
      this.shell,
      this.springs,
      this.suspension,
      this.wing,
      this.floats,
      this.turbo,
      this.magnet,
      this.custom,
      ...this.wheels,
    ]) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    this.wheels.forEach((w) => (w.rotation.order = 'YXZ'));
    this.wing.position.y = 1.44;
    this.shell.add(this.custom, this.turbo, this.magnet, this.wing);
    this.root.add(this.shell, this.floats, this.suspension, this.springs, ...this.wheels);
    this.wing.visible = this.floats.visible = this.turbo.visible = this.magnet.visible = false;
    this.update(0, 0, 0, 0, 0);
  }

  setPart(part: Part | null): void {
    this.part = part;
    this.elapsed = 0;
    if (!part) {
      this.lift = this.extension = this.roll = this.pitch = this.previousSpeed = 0;
      this.landingAge = 1;
      this.span = 0.76;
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
    this.span = THREE.MathUtils.damp(this.span, air > 0 ? 1 : 0.76, 12, dt);
    this.wing.scale.set(this.span * attach, attach, attach);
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
    // A landing first loads the tyres, then rebounds once through the dampers.
    if (this.wasAirborne && air < 0.01) this.landingAge = 0;
    else this.landingAge += dt;
    this.wasAirborne = air >= 0.01;
    const shock = Math.exp(-this.landingAge * 8) * Math.sin(this.landingAge * 20);
    const squash = Math.max(0, shock) * (wide ? 0.12 : 0.089);
    const accel = dt > 0 ? (speed - this.previousSpeed) / dt : 0;
    this.previousSpeed = speed;
    const load = THREE.MathUtils.clamp(accel * 0.003, -0.067, 0.067);
    this.pitch = THREE.MathUtils.damp(this.pitch, load, 11, dt);
    this.roll = THREE.MathUtils.damp(this.roll, steer * (wide ? 0.078 : 0.115), 14, dt);
    const wobble = missing ? 0.06 + 0.026 * Math.sin(time * 12) : 0;
    const compress = shock * (spring ? 0.32 : 0.186) - 0.012 * Math.sin(time * 9);
    this.shell.position.y = this.lift - compress + (this.wheelCount === 1 ? 0.35 : 0);
    this.shell.rotation.z = this.roll - wobble;
    this.shell.rotation.x = 0.61 * wobble + this.pitch - 0.064 * shock;

    const tireScale = (1 + 0.52 * this.extension) * (1 - squash);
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
      const scale = this.wheelCount === 1 ? 1.66 * (1 - squash) : tireScale;
      const radius = RADIUS * scale;
      if (this.wheelCount === 1) wheel.position.set(0, radius, 1.15);
      else wheel.position.set(side * width, radius, front ? -AXLE : AXLE);
      wheel.scale.set(side * scale * (1 + 0.16 * this.extension + 1.65 * squash), scale, scale);
      wheel.rotation.y = front ? -0.32 * steer : 0;
      wheel.rotation.x = (wheel.rotation.x - (speed * dt) / radius) % TAU;
    }
  }

  dispose(): void {
    this.setChassis(0);
    for (const kit of this.kits.values()) kit.geometry.dispose();
    this.kits.clear();
    this.setBadge(0);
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
