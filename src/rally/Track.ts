import * as T from 'three';
import { courses } from './Workshop';
import { CASTLE, BRIDGE, GATES, LENGTH, Part, RallyRun, sideOfSpring } from './RallyRun';
import { roadX, roadYaw, SCENERY_SPAN, VENTS } from './Road';
import { tourWorld } from './TourWorlds';

const red = 0xef3946,
  white = 0xfffefa,
  blue = 0x0077fa,
  yellow = 0xffc20e,
  navy = 0x16284a;
const matrix = new T.Object3D();
const paint = new T.Color();

// Batches use forward distance, the same coordinate as the simulation. +Y is up.
class Batch {
  readonly mesh: T.InstancedMesh;
  private slope = 0;
  private intercept = 0;
  constructor(parent: T.Group, geo: T.BufferGeometry, mat: T.Material, cap: number) {
    this.mesh = new T.InstancedMesh(geo, mat, cap);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  // Use a shear instead of rotating road tiles. Every seam then shares both
  // endpoints exactly, and each lane is still the same width in world X.
  align(d: number, x: number, slope = 0) {
    this.slope = slope;
    this.intercept = x - d * slope;
  }
  put(
    x: number,
    y: number,
    d: number,
    w: number,
    h: number,
    l: number,
    color: number,
    ry = 0,
    rz = 0,
    rx = 0,
  ) {
    matrix.position.set(x + this.intercept + d * this.slope, y, -d);
    matrix.rotation.set(rx, ry, rz);
    matrix.scale.set(w, h, l);
    matrix.updateMatrix();
    if (this.slope) {
      const e = matrix.matrix.elements;
      e[0] -= this.slope * e[2];
      e[4] -= this.slope * e[6];
      e[8] -= this.slope * e[10];
    }
    this.mesh.setMatrixAt(this.mesh.count, matrix.matrix);
    this.mesh.setColorAt(this.mesh.count++, paint.setHex(color));
  }
  upload() {
    // Only the start of each pool is populated, especially away from the castle.
    // A zero instance count already suppresses drawing while in the showroom.
    const { count, instanceMatrix, instanceColor } = this.mesh;
    if (!count) return;
    instanceMatrix.clearUpdateRanges();
    instanceMatrix.addUpdateRange(0, count * instanceMatrix.itemSize);
    instanceMatrix.needsUpdate = true;
    if (instanceColor) {
      instanceColor.clearUpdateRanges();
      instanceColor.addUpdateRange(0, count * instanceColor.itemSize);
      instanceColor.needsUpdate = true;
    }
  }
}

function makeRoadBump(createCanvas?: () => HTMLCanvasElement): T.CanvasTexture | null {
  try {
    const make =
      createCanvas ??
      (typeof document !== 'undefined' ? () => document.createElement('canvas') : undefined);
    if (!make) return null;
    const c = make();
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    // Subtle molded tile seams + faint ABS micro-grain
    ctx.fillStyle = '#686868';
    for (let i = 0; i < 128; i += 32) {
      ctx.fillRect(i, 0, 1, 128);
      ctx.fillRect(0, i, 128, 1);
    }
    ctx.fillStyle = '#929292';
    for (let i = 0; i < 128; i += 32) {
      ctx.fillRect(i + 1, 0, 1, 128);
      ctx.fillRect(0, i + 1, 128, 1);
    }
    let seed = 1337;
    for (let j = 0; j < 260; j++) {
      seed = (seed * 16807) % 2147483647;
      const x = seed & 127;
      seed = (seed * 16807) % 2147483647;
      const y = seed & 127;
      ctx.fillStyle = j & 1 ? '#8c8c8c' : '#747474';
      ctx.fillRect(x, y, 2, 2);
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
  } catch {
    return null;
  }
}

export class Track {
  readonly root = new T.Group();
  private sections: T.Group[] = [];
  private finishArch = new T.Group();
  private box = new T.BoxGeometry();
  private disc = new T.CylinderGeometry(0.5, 0.5, 1, 12);
  private podium = new T.CylinderGeometry(0.5, 0.5, 1, 48);
  private bumpMap: T.CanvasTexture | null;
  private mat = new T.MeshStandardMaterial({ roughness: 0.36, metalness: 0.04, envMapIntensity: 0.55 });
  private roadMat: T.MeshStandardMaterial;
  private lit = new T.MeshBasicMaterial();
  private props = new Batch(this.root, this.box, this.mat, 600);
  private studs = new Batch(this.root, this.disc, this.mat, 600);
  private gleam = new Batch(this.root, this.box, this.lit, 400);
  private pad = new T.Group();
  private impactX?: number;
  private spin = new T.Quaternion();
  private angles = new T.Euler();
  private peg = new T.Vector3();
  private readonly theme: ReturnType<typeof tourWorld>;
  private readonly pickupShadow: number;

  constructor(readonly course?: number, readonly world?: number, createCanvas?: () => HTMLCanvasElement) {
    this.bumpMap = makeRoadBump(createCanvas);
    this.roadMat = new T.MeshStandardMaterial({
      roughness: 0.78,
      metalness: 0.01,
      envMapIntensity: 0.28,
      ...(this.bumpMap ? { bumpMap: this.bumpMap, bumpScale: 0.018 } : {}),
    });
    this.props.mesh.castShadow = this.props.mesh.receiveShadow = true;
    this.studs.mesh.castShadow = this.studs.mesh.receiveShadow = true;
    this.theme = tourWorld(world);
    const roadHex = this.theme?.road[1] ?? courses[course ?? 0].road[1];
    const skyTint = this.theme?.sky[1] ?? [0x128ee6, 0x355cca, 0xd53f68][course ?? 0];
    this.pickupShadow = paint.setHex(roadHex).multiplyScalar(0.68).lerp(new T.Color(skyTint), 0.18).getHex();
    for (let start = -12; start < LENGTH + 16; start += 30) this.section(start);
    this.buildFinishArch();
    this.root.add(this.finishArch);
    this.root.add(this.pad);
    // A finer mould for the close-up rim only. Keep the 12-sided stud mould on the road.
    const stand = new Batch(this.pad, this.podium, this.roadMat, 8);
    stand.mesh.receiveShadow = true;
    const accent = this.theme?.rail ?? [yellow, 0x28deff, 0xff671c][course ?? 0];
    const top = this.theme?.road[0] ?? [0xffec99, 0xc9f8ff, 0xffbd64][course ?? 0];
    stand.put(0, 0.095, 0, 6.35, 0.19, 6.35, navy);
    stand.put(0, 0.2, 0, 6.22, 0.08, 6.22, accent);
    stand.put(0, 0.28, 0, 6.16, 0.09, 6.16, navy);
    stand.put(0, 0.359, 0, 6.28, 0.114, 6.28, accent);
    stand.put(0, 0.425, 0, 6.11, 0.032, 6.11, navy);
    stand.put(0, 0.444, 0, 5.52, 0.018, 5.52, accent);
    stand.put(0, 0.453, 0, 5.35, 0.014, 5.35, top);
    const line = new Batch(this.pad, this.box, this.mat, 48);
    line.mesh.receiveShadow = true;
    for (let j = 0; j < 48; j++) {
      const a = (j * Math.PI) / 24;
      const mark = j % 6 === 0;
      line.put(
        2.9 * Math.sin(a),
        0.445,
        -2.9 * Math.cos(a),
        mark ? 0.27 : 0.11,
        0.018,
        mark ? 0.23 : 0.15,
        mark ? accent : white,
        a,
      );
    }
  }

  private buildFinishArch() {
    const boxes = new Batch(this.finishArch, this.box, this.mat, 60);
    boxes.mesh.castShadow = boxes.mesh.receiveShadow = true;
    const d = LENGTH;
    for (const s of [-1, 1]) {
      boxes.put(s * 6.3, 2.65, d, 0.7, 5.3, 0.7, navy);
      for (let j = 0; j < 6; j++)
        boxes.put(s * 6.3, 0.55 + j * 0.8, d, 0.78, 0.77, 0.78, j % 2 ? white : red);
    }
    for (let i = 0; i < 20; i++)
      for (let j = 0; j < 2; j++)
        boxes.put((i - 9.5) * 0.69, 5.35 + j * 0.68, d, 0.69, 0.68, 0.52, (i + j) % 2 ? white : navy);
    boxes.put(0, 6.48, d, 14, 0.25, 0.75, yellow);
    boxes.upload();
  }

  private section(start: number) {
    const g = new T.Group();
    this.sections.push(g);
    this.root.add(g);
    g.userData.start = start;
    const boxes = new Batch(g, this.box, this.roadMat, 620);
    const dots = new Batch(g, this.disc, this.roadMat, 520);
    boxes.mesh.receiveShadow = true;
    dots.mesh.receiveShadow = true;
    const biome = this.course ?? 0;
    const road = this.theme?.road ?? courses[biome].road;
    const trim = this.theme?.castle[0] ?? [blue, 0x3041ac, 0x341e54][biome];
    const rail = this.theme?.rail ?? [red, 0x1468d6, 0xff581e][biome];
    const inset = this.theme?.road[1] ?? [0xd4ceb8, 0x7bc9e7, 0x463856][biome];
    const laneMark = this.theme?.mark ?? [white, 0x498ec7, 0xffdb93][biome];
    for (let d = start; d < start + 30; d += 2) {
      const mid = d + 1;
      const from = roadX(d, this.course);
      const slope = (roadX(d + 2, this.course) - from) / 2;
      boxes.align(d, from, slope);
      dots.align(d, from, slope);
      const gate = GATES.findIndex((v) => mid >= v && mid < v + BRIDGE.merge);
      const delta = mid - GATES[gate];
      const split = gate >= 0 ? sideOfSpring(gate) : 0;
      for (const side of [-1, 1]) {
        const spring = side === split;
        const sand = side === -split && delta >= 12;
        const special = this.course !== undefined && sand && gate > 0;
        const lane = special
          ? gate === 1
            ? [0x0abbde, 0x02a5dc]
            : [0xb58efa, 0x916ed2]
          : [0xf3ac44, 0xf8bd5b];
        if (spring && delta >= BRIDGE.near && delta < BRIDGE.far) continue;
        const stripe = (d / 2) % 2 === 0;
        const xx = 3.5 * side;
        // The curbs pick up the course colours. Forks keep their fixed yellow/blue coding.
        boxes.put(xx, -0.26, mid, 7, 0.52, 2, (sand ? lane : road)[stripe ? 0 : 1]);
        boxes.put(side * 6.89, -0.52, mid, 0.46, 0.8, 2, trim);
        boxes.put(side * 6.88, 0.055, mid, 0.55, 0.18, 2, stripe ? rail : white);
        boxes.put(side * 6.4, 0.012, mid, 0.13, 0.025, 2, laneMark);
        const edge = !sand ? inset : !special ? 0xe29d38 : gate === 1 ? 0x008acc : 0x7944c9;
        for (let k = 0; k < 3; k++) {
          dots.put(side * 6.88, 0.162, d + 0.34 + 0.66 * k, 0.27, 0.07, 0.27, stripe ? rail : white);
          dots.put(side * 6, 0.012, d + 0.34 + 0.66 * k, 0.37, 0.047, 0.37, edge);
        }
        if (gate >= 0) {
          const band = spring ? yellow : blue;
          boxes.put(side * 0.24, 0.08, mid, 0.48, 0.17, 2, band);
          boxes.put(side * 5.68, 0.016, mid, 0.13, 0.03, 2, band);
          if (stripe) dots.put(side * 0.24, 0.19, mid, 0.28, 0.08, 0.28, band);
        } else if (stripe && side === 1 && d !== 0) {
          for (const x of [-2, 2]) boxes.put(x, 0.016, mid, 0.17, 0.03, 1.83, laneMark);
        }
        if (sand) {
          for (let j = 0; j < 6; j++) {
            const x = side * (0.65 + ((d * 157 + j * 41) % 96) / 20);
            dots.put(
              x,
              0.02,
              d + 0.2 + (j % 3) * 0.78,
              0.22,
              0.05,
              0.25,
              special ? (j % 2 ? 0xffffff : 0x84faff) : j % 2 ? 0xf8d882 : 0xd99030,
            );
          }
        }
        if (spring && delta >= 12 && delta < 20) {
          boxes.put(xx, 0.025, mid, 5.7, 0.055, 1.999, yellow);
          for (const dir of [-1, 1])
            boxes.put(xx + dir * 1.17, 0.063, mid, 2.65, 0.02, 0.56, white, -dir * 0.4);
        }
        if (d % 8 === 0) {
          boxes.put(side * 6.55, -2, mid, 0.82, 3.7, 1.16, 0x24548c);
          boxes.put(side * 6.9, 0.46, mid, 0.21, 0.86, 0.22, white);
          boxes.put(side * 6.9, 0.94, mid, 0.24, 0.3, 0.26, rail);
        }
        if (d > 5 && d % 20 === 4) {
          boxes.put(side * 7, 0.99, mid, 0.1, 2.2, 0.1, navy);
          boxes.put(side * 7.56, 1.8, mid, 1.06, 0.58, 0.085, d % 40 === 4 ? rail : trim);
          boxes.put(side * 7.4, 1.82, mid, 0.14, 0.6, 0.1, white);
        }
      }
      if (d === LENGTH || d === 0) {
        for (let row = 0; row < 2; row++)
          for (let k = -7; k < 7; k++)
            boxes.put(k + 0.5, 0.029, d + 0.5 + row, 1, 0.05, 1, (row + k) % 2 ? navy : white);
      }
    }
  }

  update(run: RallyRun, time: number, showroom: boolean, reduced = false, podium = false) {
    if (!run.smashed) this.impactX = undefined;
    for (const g of this.sections) {
      const d = g.userData.start - run.d;
      g.visible = d > -48 && d < (showroom ? 28 : 74);
    }
    this.finishArch.visible = !showroom && !podium && Math.abs(LENGTH - run.d) < 76;
    this.pad.visible = showroom;
    const b = this.props,
      c = this.studs,
      light = this.gleam;
    b.mesh.count = c.mesh.count = light.mesh.count = 0;
    if (!showroom) {
      if (run.build) {
        this.landmarks(run.d, reduced ? 0 : time);
        if (run.d > CASTLE - 64) this.castle(run, time, reduced);
      }
      for (const item of run.items) {
        if (item.d > run.d + 54) break;
        if (item.d < run.d - 6 || item.used) continue;
        const { d, kind } = item;
        let x = item.x;
        if (run.magnet && kind === 'brick' && Math.abs(run.x - x) < 3.7 && d >= run.d)
          x += (run.x - x) * Math.max(0, 1 - (d - run.d) / 5);
        const worldX = x + roadX(d, this.course);
        if (kind === 'brick') {
          this.gold(worldX, x, d, item.y, time);
        } else if (kind === 'barrier') {
          if (run.build) {
            for (const side of [-1, 1]) b.put(worldX + side * 1.5, 0.6, d, 0.61, 1.18, 0.74, red);
          }
          b.put(worldX, 0.06, d, 2.78, 0.12, 1.3, 0xae8c71);
          b.put(worldX, 0.29, d, 2.64, 0.4, 1.19, navy);
          b.put(worldX, 0.83, d, 2.48, 0.92, 0.9, red);
          for (let i = -1; i < 2; i++) {
            b.put(worldX + i * 0.8, 0.85, d - 0.463, 0.35, 0.91, 0.036, white, 0, -0.42);
            c.put(worldX + i * 0.8, 1.37, d, 0.46, 0.18, 0.48, red);
          }
          const lamp = Math.sin(time * 8 + d) > 0 ? 0xffe45e : 0xff7b29;
          for (const s of [-1, 1]) light.put(worldX + s * 1.15, 1.16, d - 0.48, 0.15, 0.22, 0.09, lamp);
        } else this.boostGate(worldX, d, time, !!run.build);
      }
      for (let i = run.route.length; i < GATES.length; i++) {
        if (GATES[i] - run.d > 55) break;
        const s = sideOfSpring(i);
        const center = roadX(GATES[i], this.course);
        this.token(center + 3.5 * s, GATES[i], 'spring', time, run.pending === s);
        this.token(center - 3.5 * s, GATES[i], 'wide', time, run.pending === -s);
      }
    }
    b.upload();
    c.upload();
    light.upload();
  }

  // Reuse the same three instance buffers as the collectibles. These landmarks
  // stay on the shores or above the camera, clear of all three driving lanes.
  private landmarks(distance: number, time: number) {
    const world = this.world;
    if (world !== undefined && world !== 0 && world !== 1 && world !== 3) {
      // Signature animated ambience strictly off-road (|x - roadX| >= 8.8) for all tour worlds.
      const start = Math.floor(distance / 3);
      for (let i = start; i < start + 24; i++) {
        const d = i * 3;
        const u = (i * 0.618 + time * 0.23) % 1;
        const side = i % 2 ? 1 : -1;
        const cx = roadX(d, this.course);
        if (world === 2) {
          // Amber Dunes: swirling golden sand motes rising and curling along the dune rim
          const swirl = cx + side * (9.4 + 1.4 * Math.sin(u * 6.28 + i));
          const s = 0.22 * Math.sin(Math.PI * u);
          this.gleam.put(swirl, 0.5 + u * 5.2, d, s * 1.4, s * 0.65, s, i % 3 ? 0xffdf7e : 0xffb347, u * 5, u * 4);
        } else if (world === 4) {
          // Sakura Coast: fluttering two-tone petals + soft lantern halos
          const px = cx + side * (9.1 + 1.7 * Math.sin(u * 6.28 + i));
          const s = 0.28 * Math.sin(Math.PI * u);
          this.gleam.put(px, (1 - u) * 7.5 + 0.4, d, s * 1.2, s * 0.35, s * 0.9, i % 2 ? 0xffc0d4 : 0xfff0f5, u * 7, u * 11);
          if (i % 6 === 0) {
            const sway = 0.14 * Math.sin(time * 2.2 + i);
            this.gleam.put(cx + side * 9.8 + sway, 3.2, d, 0.36, 0.46, 0.36, 0xffd26a);
          }
        } else if (world === 5) {
          // Polar Night: falling crisp ice crystals + sweeping polar radar beacon pulses
          const ix = cx + side * (9.2 + Math.sin(u * 6.28 + i));
          const s = 0.18 * Math.sin(Math.PI * u);
          this.gleam.put(ix, (1 - u) * 8 + 0.5, d, s, s * 1.3, s, i % 3 ? 0xaaf7ff : 0xffffff, u * 6, u * 9);
          if (i % 7 === 0) {
            const a = time * 1.4 + i;
            this.gleam.put(cx + side * 12.2 + Math.sin(a) * 1.8, 5.2, d, 0.28, 0.28, 2.2, i % 2 ? 0x45f5ff : 0xff62b2, a);
          }
        } else if (world === 6) {
          // Emerald Rainforest: rising mist droplets + drifting warm fireflies
          const gx = cx + side * (9.2 + 1.2 * Math.cos(u * 6.28 + i));
          const s = 0.19 * Math.sin(Math.PI * u);
          const firefly = i % 3 === 0;
          this.gleam.put(gx, (firefly ? 2.2 + 2.4 * Math.sin(time * 1.8 + i) : u * 6.2), d, s, s, s, firefly ? 0xeeff66 : 0x74ffe0);
        } else {
          // Nebula Peak: orbiting star shards + pulsing plasma rocket plumes
          const nx = cx + side * (9.6 + 1.6 * Math.sin(u * 6.28 + i));
          const s = 0.2 * Math.sin(Math.PI * u);
          this.gleam.put(nx, u * 7.8 + 0.5, d, s, s, s * 1.5, i % 3 ? 0x80faff : 0xea85ff, u * 8, u * 10);
          if (i % 6 === 0) {
            const p = 0.7 + 0.45 * Math.sin(time * 7 + i);
            this.gleam.put(cx + side * 12.8, 1.4, d, 0.52 * p, 1.5 * p, 0.52 * p, i % 2 ? 0x49f5ff : 0xff72f4);
          }
        }
      }
      if (world === 2) {
        // Oasis desert windmill vanes turning beside the track
        for (let start = 0; start < LENGTH; start += SCENERY_SPAN) {
          const at = start + 28;
          if (at < distance - 16 || at > distance + 80) continue;
          const sign = start % (2 * SCENERY_SPAN) ? -1 : 1;
          this.pinwheel(roadX(at, this.course) - sign * 12.8, at, time * 0.85, sign);
        }
      }
      return;
    }
    for (let start = 0; start < LENGTH; start += SCENERY_SPAN) {
      if (start + SCENERY_SPAN < distance - 16 || start > distance + 80) continue;
      const sign = start % (2 * SCENERY_SPAN) ? -1 : 1;
      const d = start + (this.course === 1 ? 50 : 23);
      if (this.course === 2) {
        for (const vent of VENTS) {
          const at = start + vent.distance;
          if (at < distance - 16 || at > distance + 80) continue;
          this.erupt(roadX(at, this.course) + sign * vent.x, at, vent.scale, time);
        }
      } else if (d >= distance - 16 && d <= distance + 80) {
        const center = roadX(d, this.course);
        if (this.course === 1) this.cableCar(center, d, time);
        else this.pinwheel(center - sign * 12.4, d, time, sign);
      }
    }
  }

  private pinwheel(x: number, d: number, time: number, sign: number) {
    const b = this.props,
      c = this.studs;
    const y = 4.12 + 0.12 * Math.sin(d + time * 1.7);
    c.put(x, -2.95, d, 4.7, 0.16, 4.7, 0x95ffff);
    c.put(x, -2.57, d, 3.88, 0.7, 3.88, navy);
    c.put(x, -2.19, d, 3.45, 0.37, 3.45, yellow);
    c.put(x, (y - 2) / 2, d, 0.59, y + 2, 0.59, white);
    for (let k = 0; k < 3; k++) c.put(x, -1.45 + k * 1.35, d, 0.63, 0.55, 0.63, red);
    for (let i = 0; i < 4; i++) {
      const a = sign * time * 1.49 + d + (i * Math.PI) / 2;
      const u = Math.cos(a),
        v = Math.sin(a);
      const color = i % 2 ? 0x05cbef : 0xff4d41;
      b.put(x + u * 1.72, y + v * 1.72, d - 0.52, 3.13, 0.76, 0.27, color, 0, a);
      b.put(x + u * 2.89, y + v * 2.89, d - 0.53, 0.26, 0.78, 0.3, white, 0, a);
      b.put(x + u * 2.14 - v * 0.51, y + v * 2.14 + u * 0.51, d - 0.5, 1.78, 0.33, 0.22, color, 0, a);
      c.put(x + u * 2.35, y + v * 2.35, d - 0.69, 0.37, 0.16, 0.37, color, 0, 0, Math.PI / 2);
    }
    c.put(x, y, d - 0.53, 1.45, 0.96, 1.45, white, 0, 0, Math.PI / 2);
    c.put(x, y, d - 1.06, 1, 0.25, 1, yellow, 0, 0, Math.PI / 2);
  }

  private cableCar(x: number, d: number, time: number) {
    const b = this.props,
      c = this.studs;
    // The underside is higher than the maximum chase camera, even during a jump.
    b.put(x, 13.25, d, 26, 0.14, 0.15, navy);
    for (const s of [-1, 1]) {
      const tower = x + s * 13;
      c.put(tower, 5.21, d, 0.63, 16.44, 0.63, 0x335488);
      c.put(tower, 13.27, d, 1.43, 0.58, 1.43, white);
      c.put(tower, 13.73, d, 0.87, 0.35, 0.87, red);
      c.put(tower, -2.45, d, 3.44, 1.11, 3.44, 0x87efff);
      c.put(tower, -1.8, d, 3.58, 0.36, 3.58, white);
    }
    const cabin = x + Math.sin(time * 0.43 + d) * 10.4;
    b.put(cabin, 12.96, d, 0.18, 0.96, 0.18, navy);
    b.put(cabin, 12.56, d, 3.56, 0.34, 2.3, white);
    b.put(cabin, 11.65, d, 3.23, 1.55, 2, 0x123f68);
    b.put(cabin, 10.52, d, 3.42, 0.88, 2.24, 0xff4735);
    b.put(cabin, 10.12, d, 2.93, 0.26, 1.94, navy);
    for (const s of [-1, 1]) {
      b.put(cabin + 0.78 * s, 11.71, d - 1.04, 1.31, 1.11, 0.12, 0x63dfff);
      b.put(cabin + 0.78 * s, 12.02, d - 1.11, 1.3, 0.16, 0.04, white);
      c.put(cabin + 1.03 * s, 12.79, d, 0.61, 0.21, 0.61, white);
      this.gleam.put(cabin + 1.23 * s, 10.5, d - 1.14, 0.41, 0.26, 0.12, yellow);
    }
  }

  private erupt(x: number, d: number, scale: number, time: number) {
    // Ballistic embers rise from the actual crater and land back on the cone.
    const lip = -1.28 + 7.86 * scale;
    for (let i = 0; i < 19; i++) {
      const phase = (time * 0.58 + d * 0.13 + i * 0.618) % 1;
      const angle = i * 2.4;
      const r = phase * (2.26 + (i % 4) * 0.65) * scale;
      const h = (4 * phase * (1 - phase) * (2.2 + (i % 5)) - phase * 3.4) * scale;
      const size = (0.36 + (i % 3) * 0.15) * scale * (1 - phase * 0.56);
      this.gleam.put(
        x + r * Math.sin(angle),
        lip + h,
        d + r * Math.cos(angle),
        size,
        size * 1.42,
        size,
        phase < 0.42 ? 0xffec54 : 0xff6313,
        i + phase * 4,
        phase * 8,
      );
    }
  }

  private gold(x: number, localX: number, d: number, height: number, time: number) {
    // Oscillate without ever turning edge-on. Match the ground shadow tint to the surface
    // underneath (sand, water, mine, or road) so pickups feel physically grounded.
    const phase = time * 3 - d * 0.58;
    const y = height + 0.84 + 0.115 * Math.sin(phase);
    const angle = Math.sin(phase * 0.72) * 0.6;
    if (!height) {
      let shadowTint = this.pickupShadow;
      const gate = GATES.findIndex((v) => d >= v && d < v + BRIDGE.merge);
      if (gate >= 0 && localX * -sideOfSpring(gate) > 0 && d - GATES[gate] >= 12) {
        shadowTint =
          this.course === undefined || gate === 0 ? 0xb87624 : gate === 1 ? 0x04749c : 0x5b3b96;
      }
      this.studs.put(x, 0.044, d, 1.25, 0.018, 0.74, shadowTint);
    }
    this.props.put(x, y, d, 1.09, 0.48, 0.61, 0xf47c00, angle);
    this.props.put(x, y + 0.063, d, 1.1, 0.3, 0.62, 0xffc400, angle);
    this.gleam.put(x, y + 0.212, d, 1.11, 0.065, 0.63, 0xfff58d, angle);
    for (const dir of [-1, 1]) {
      this.studs.put(
        x + dir * 0.27 * Math.cos(angle),
        y + 0.315,
        d + dir * 0.27 * Math.sin(angle),
        0.36,
        0.16,
        0.36,
        0xffd321,
      );
    }
    const sparkle = Math.sin(time * 5 + d);
    if (sparkle > 0.55) {
      const length = sparkle - 0.55;
      this.gleam.put(x + 0.51, y + 0.54, d, length, 0.059, 0.06, 0xfffbd6);
      this.gleam.put(x + 0.51, y + 0.54, d, 0.059, length * 1.3, 0.06, white);
    }
  }

  private boostGate(x: number, d: number, time: number, posts: boolean) {
    const b = this.props,
      glow = this.gleam;
    const slope = -Math.tan(roadYaw(d, this.course));
    b.align(d, 0, slope);
    glow.align(d, 0, slope);
    const pulse = Math.floor(time * 5) % 3;
    b.put(x, 0.052, d, 3.4, 0.11, 4.2, 0x024459);
    b.put(x, 0.11, d, 3.14, 0.038, 4.02, 0x00b477);
    // Bright runway lead-in chevrons improve lane readability in bright & dark worlds.
    for (let k = 0; k < 2; k++) {
      const leadD = d - 3.0 - k * 1.45;
      const lit = Math.floor(time * 6 - k) % 2 === 0 ? 0xf2fff6 : 0x57ffaa;
      for (const s of [-1, 1]) {
        glow.put(x + s * 0.56, 0.095, leadD, 1.18, 0.03, 0.28, lit, -s * 0.52);
      }
    }
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        glow.put(
          x + s * 0.62,
          0.144,
          d + (j - 1) * 1.24,
          1.46,
          0.04,
          0.45,
          pulse === j ? 0xf4fff3 : 0x68ffab,
          -s * 0.52,
        );
      }
      if (!posts) continue;
      const post = x + 1.84 * s;
      b.put(post, 1.56, d, 0.29, 3.12, 0.46, 0x00675c);
      b.put(post, 0.27, d, 0.44, 0.54, 0.82, 0x005154);
      b.put(post, 3.07, d, 0.45, 0.36, 0.53, 0x00d778);
      this.studs.put(post, 3.31, d, 0.31, 0.16, 0.31, 0x13ff99);
      glow.put(post, 1.72, d - 0.24, 0.17, 2.42, 0.038, 0x44ff97);
      glow.put(post, 1.72, d + 0.04, 0.305, 2.42, 0.17, 0x44ff97);
      const y = 3.66 + 0.13 * Math.sin(time * 5);
      b.put(x + 0.51 * s, y, d, 1.28, 0.41, 0.34, 0x006257, 0, s * 0.48);
      glow.put(x + 0.51 * s, y + 0.02, d - 0.19, 1.19, 0.24, 0.1, 0x68ff9c, 0, s * 0.48);
    }
    b.align(0, 0);
    glow.align(0, 0);
  }

  private token(x: number, d: number, part: Part, t: number, selected: boolean) {
    const b = this.props,
      c = this.studs;
    const spring = part === 'spring';
    const color = spring ? yellow : blue;
    const y = 1.85 + 0.18 * Math.sin(t * 3);
    c.put(x, 0.105, d, 4.7, 0.2, 4.7, color);
    c.put(x, 0.22, d, 4.15, 0.07, 4.15, selected ? white : navy);
    c.put(x, 0.29, d, 3.65, 0.09, 3.65, color);
    for (const side of [-1, 1]) {
      b.put(x + side * 2.66, 1.65, d, 0.28, 3.3, 0.29, color);
      b.put(x + side * 2.66, 3.34, d, 0.39, 0.21, 0.39, white);
    }
    const stage = this.course === undefined ? 0 : GATES.indexOf(d);
    if (stage === 1) {
      for (const s of [-1, 1]) {
        if (spring) {
          b.put(x + s * 0.9, y, d, 2.08, 0.46, 0.74, yellow, 0, s * 0.25);
          b.put(x + s * 1.8, y + 0.37, d, 0.3, 0.69, 0.73, red);
          b.put(x + s * 0.85, y + 0.02, d - 0.39, 0.26, 0.45, 0.06, white, 0, s * 0.25);
        } else {
          b.put(x + s * 0.76, y, d, 0.86, 0.83, 2.12, blue, 0, 0, 0.46);
          for (const k of [-1, 1])
            b.put(x + s * 0.76, y + 0.26 * k, d - 0.56 * k, 0.88, 0.85, 0.3, white, 0, 0, 0.46);
        }
      }
      b.put(x, y - 0.07, d, 0.84, 0.81, 1.26, spring ? red : 0x00d7ff);
    } else if (stage === 2) {
      if (spring) {
        for (let k = -1; k <= 1; k++)
          for (const s of [-1, 1])
            b.put(x + s * 0.55, y + 0.69 * k, d, 1.45, 0.35, 0.45, k === 0 ? white : yellow, 0, -s * 0.47);
      } else {
        for (const s of [-1, 1]) {
          b.put(x + s * 0.89, y, d, 0.62, 2, 0.59, 0x8b21e6);
          b.put(x + s * 0.89, y + 0.93, d, 0.63, 0.6, 0.6, white);
        }
        b.put(x, y - 1, d, 2.4, 0.6, 0.59, 0xa335f3);
      }
    } else if (spring) {
      for (const dir of [-1, 1]) {
        b.put(x, y + dir * 1.05, d, 2.4, 0.33, 1.52, 0xf2780d);
        b.put(x, y + dir * 1.05 + 0.09, d, 2.4, 0.24, 1.53, yellow);
        for (const sx of [-0.72, 0, 0.72])
          c.put(x + sx, y + dir * 1.05 + 0.27, d, 0.42, 0.13, 0.44, yellow);
      }
      for (let j = 0; j < 3; j++) {
        b.put(x, y - 0.6 + j * 0.61, d, 1.85, 0.26, 0.38, yellow, 0, 0.28);
        b.put(x, y - 0.32 + j * 0.61, d + 0.37, 1.85, 0.23, 0.32, 0xf5860d, 0, -0.28);
      }
    } else {
      c.put(x, y, d, 2.56, 0.92, 2.56, navy, 0, 0, Math.PI / 2);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6 + t * 0.9;
        b.put(x + Math.cos(a) * 1.21, y + Math.sin(a) * 1.21, d, 0.28, 0.48, 1.03, 0x223555, 0, a);
      }
      c.put(x, y, d - 0.49, 1.93, 0.12, 1.93, 0x00cbff, 0, 0, Math.PI / 2);
      c.put(x, y, d - 0.58, 1.54, 0.12, 1.54, blue, 0, 0, Math.PI / 2);
      c.put(x, y, d - 0.66, 0.87, 0.14, 0.87, white, 0, 0, Math.PI / 2);
    }
  }
  // The shock travels out from the actual strike point, detaching the closest
  // bricks first. Lock the impact position so steering cannot redirect debris.
  private castle(run: RallyRun, time: number, reduced: boolean) {
    const age = run.smashAge;
    const lifetime = reduced ? 0.23 : 1.8;
    if (age >= lifetime) return;
    if (run.smashed) this.impactX ??= run.x;
    const strike = this.impactX ?? run.x;
    const scale = Math.min(1, (lifetime - age) / (reduced ? lifetime : 0.32));
    const v = (run.smashed + 2) * 1.78 - run.hits * 0.44;
    const theme = this.theme?.castle ?? [
      [0x1468db, 0x0e9cfc],
      [0x673ecc, 0x23bbef],
      [0xae1e44, 0xff6622],
    ][run.build!.course];
    if (!reduced && run.smashed && age < 0.38) {
      // A ring of hot pieces skims the road, expanding from the struck lane.
      const r = 1 + age * (12 + v);
      const width = (1 - age / 0.38) * 0.23;
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const x = strike + Math.sin(a) * r;
        if (Math.abs(x) > 6.55) continue;
        this.gleam.put(x, 0.16, CASTLE + Math.cos(a) * r, r * 0.17, width, width,
          i % 2 ? white : run.hits ? 0xff812a : 0xffea56, -a);
      }
    }
    for (let col = -6; col <= 6; col++) {
      const side = Math.abs(col);
      const tower = side >= 4;
      for (let row = 0; row < (tower ? 8 : 5); row++) {
        if (row === (tower ? 7 : 4) && col % 2 !== 0) continue;
        const id = (col + 7) * 31 + row * 7;
        const angle = Math.sin(id * 4.72);
        const radius = Math.hypot(col - strike, row * 0.76);
        const t = reduced ? 0 : Math.max(0, age - radius * 0.017);
        const band = row === 3 || row === 6 || row === 0;
        const gate = side < 2 && row < 3;
        const slit = tower && side === 5 && (row === 5 || row === 4);
        const depth = (tower ? 1.86 : gate ? 0.89 : 1.24) + (band ? 0.26 : 0);
        // Resolve the first deck contact analytically so the bounce and damping
        // are independent of frame rate, including slow motion at the gate.
        const vx = ((col > strike ? 1 : -1) * 0.88 + angle * 0.4) * v;
        const vy = 2.6 + v * (0.59 + 0.42 * Math.cos(id));
        const vz = (0.44 + Math.sin(id * 7) * 0.58 + 1.2 / (1 + radius)) * v;
        const fall = Math.sqrt(vy * vy + 39.2 * row * 0.83);
        const first = (vy + fall) / 19.6;
        const bounce = t > first && Math.abs(col + vx * first) < 6.65 ? t - first : 0;
        const travel = t - 0.56 * bounce;
        const x = col + vx * travel;
        const y = 0.42 + (bounce ? Math.max(0, bounce * (fall * 0.36 - 9.8 * bounce))
          : row * 0.83 + (vy - 9.8 * t) * t);
        const d = CASTLE + 1.15 - depth / 2 + vz * travel;
        if (y < -2.5 || (bounce && Math.abs(x) > 7.1)) continue;
        const tint = slit || gate ? navy : band ? yellow : theme[(col + row + 8) % 2];
        const spin = travel * (0.6 + v * 0.07);
        const yaw = angle * spin * 5,
          pitch = Math.cos(id) * spin * 7,
          roll = spin * Math.sin(id) * 6;
        this.props.put(x, y, d, 0.985 * scale, 0.81 * scale, depth * scale, tint, yaw, roll, pitch);
        // Studs are children of each tumbling brick, not a second cloud of particles.
        this.spin.setFromEuler(this.angles.set(pitch, yaw, roll));
        for (const dx of [-0.24, 0.24]) {
          const p = this.peg.set(dx, 0.47, 0).applyQuaternion(this.spin).multiplyScalar(scale);
          this.studs.put(
            x + p.x,
            y + p.y,
            d - p.z,
            0.29 * scale,
            0.145 * scale,
            0.32 * scale,
            tint,
            yaw,
            roll,
            pitch,
          );
        }
        if (!t && !age) {
          if (gate) {
            // A rising chevron marks the breakable gate.
            for (const s of [-1, 1]) {
              if (col === s && row === 1)
                this.gleam.put(x, y, d - 0.49, 1.02, 0.43, 0.11, yellow, 0, -s * 0.6);
              if (!col && row === 2)
                this.gleam.put(x + s * 0.25, y - 0.32, d - 0.48, 0.66, 0.42, 0.09, white, 0, -s * 0.6);
            }
          }
          if (slit) this.gleam.put(x, y, d - 0.95, 0.29, 0.69, 0.09, 0xffda52);
        }
      }
    }
    for (const s of [-1, 1]) {
      const t = reduced ? 0 : Math.max(0, age - Math.hypot(s * 5 - strike, 5.32) * 0.017);
      const x = s * (5 + v * t);
      const y = 7.2 + (v - 8.3 * t) * t;
      const d = CASTLE + t * v;
      this.props.put(x, y, d, 0.12 * scale, 2.9 * scale, 0.12 * scale, navy);
      for (let i = 0; i < 5; i++) {
        const flutter = reduced ? 0 : 0.12 * Math.sin(time * 6 - i * 0.85);
        this.props.put(
          x + (0.22 + i * 0.36) * scale,
          y + (0.9 + flutter) * scale,
          d,
          0.361 * scale,
          0.98 * scale,
          0.12 * scale,
          i === 1 ? white : red,
        );
      }
    }
  }
  dispose() {
    this.root.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose();
    });
    this.box.dispose();
    this.disc.dispose();
    this.podium.dispose();
    this.bumpMap?.dispose();
    this.roadMat.dispose();
    this.mat.dispose();
    this.lit.dispose();
  }
}
