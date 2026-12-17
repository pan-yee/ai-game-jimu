import * as T from 'three';
import { courses } from './Workshop';
import { CASTLE, BRIDGE, GATES, LENGTH, Part, RallyRun, sideOfSpring } from './RallyRun';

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
  constructor(parent: T.Group, geo: T.BufferGeometry, mat: T.Material, cap: number) {
    this.mesh = new T.InstancedMesh(geo, mat, cap);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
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
    matrix.position.set(x, y, -d);
    matrix.rotation.set(rx, ry, rz);
    matrix.scale.set(w, h, l);
    matrix.updateMatrix();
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

export class Track {
  readonly root = new T.Group();
  private sections: T.Group[] = [];
  private box = new T.BoxGeometry();
  private disc = new T.CylinderGeometry(0.5, 0.5, 1, 12);
  private podium = new T.CylinderGeometry(0.5, 0.5, 1, 48);
  private mat = new T.MeshStandardMaterial({ roughness: 0.48 });
  private lit = new T.MeshBasicMaterial();
  private props = new Batch(this.root, this.box, this.mat, 600);
  private studs = new Batch(this.root, this.disc, this.mat, 600);
  private gleam = new Batch(this.root, this.box, this.lit, 400);
  private pad = new T.Group();

  constructor(readonly course?: number) {
    for (let start = -12; start < LENGTH + 16; start += 30) this.section(start);
    this.root.add(this.pad);
    // A finer mould for the close-up rim only. Keep the 12-sided stud mould on the road.
    const stand = new Batch(this.pad, this.podium, this.mat, 8);
    const accent = [yellow, 0x28deff, 0xff671c][course ?? 0];
    const top = [0xffec99, 0xc9f8ff, 0xffbd64][course ?? 0];
    stand.put(0, 0.095, 0, 6.35, 0.19, 6.35, navy);
    stand.put(0, 0.2, 0, 6.22, 0.08, 6.22, accent);
    stand.put(0, 0.28, 0, 6.16, 0.09, 6.16, navy);
    stand.put(0, 0.359, 0, 6.28, 0.114, 6.28, accent);
    stand.put(0, 0.425, 0, 6.11, 0.032, 6.11, navy);
    stand.put(0, 0.444, 0, 5.52, 0.018, 5.52, accent);
    stand.put(0, 0.453, 0, 5.35, 0.014, 5.35, top);
    const line = new Batch(this.pad, this.box, this.mat, 48);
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

  private section(start: number) {
    const g = new T.Group();
    this.sections.push(g);
    this.root.add(g);
    g.userData.start = start;
    const boxes = new Batch(g, this.box, this.mat, 620);
    const dots = new Batch(g, this.disc, this.mat, 520);
    const biome = this.course ?? 0;
    const road = courses[biome].road;
    const trim = [blue, 0x3041ac, 0x341e54][biome];
    const rail = [red, 0x1468d6, 0xff581e][biome];
    const inset = [0xd4ceb8, 0x7bc9e7, 0x463856][biome];
    const laneMark = [white, 0x498ec7, 0xffdb93][biome];
    for (let d = start; d < start + 30; d += 2) {
      const mid = d + 1;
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
        boxes.put(xx, -0.26, mid, 6.995, 0.52, 1.995, (sand ? lane : road)[stripe ? 0 : 1]);
        boxes.put(side * 6.89, -0.52, mid, 0.46, 0.8, 2, trim);
        boxes.put(side * 6.88, 0.055, mid, 0.55, 0.18, 1.99, stripe ? rail : white);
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
        if (d === LENGTH) {
          for (const s of [-1, 1]) {
            boxes.put(s * 6.3, 2.65, d, 0.7, 5.3, 0.7, navy);
            for (let j = 0; j < 6; j++)
              boxes.put(s * 6.3, 0.55 + j * 0.8, d, 0.78, 0.77, 0.78, j % 2 ? white : red);
          }
          for (let i = 0; i < 20; i++)
            for (let j = 0; j < 2; j++)
              boxes.put((i - 9.5) * 0.69, 5.35 + j * 0.68, d, 0.69, 0.68, 0.52, (i + j) % 2 ? white : navy);
          boxes.put(0, 6.48, d, 14, 0.25, 0.75, yellow);
        }
      }
    }
  }

  update(run: RallyRun, time: number, showroom: boolean) {
    for (const g of this.sections) {
      const d = g.userData.start - run.d;
      g.visible = d > -48 && d < (showroom ? 28 : 74);
    }
    this.pad.visible = showroom;
    const b = this.props,
      c = this.studs,
      light = this.gleam;
    b.mesh.count = c.mesh.count = light.mesh.count = 0;
    if (!showroom) {
      if (run.build && run.d > CASTLE - 64) this.castle(run);
      for (const item of run.items) {
        if (item.d > run.d + 54) break;
        if (item.d < run.d - 6 || item.used) continue;
        const { d, kind } = item;
        let x = item.x;
        if (run.magnet && kind === 'brick' && Math.abs(run.x - x) < 3.7 && d >= run.d)
          x += (run.x - x) * Math.max(0, 1 - (d - run.d) / 5);
        if (kind === 'brick') {
          this.gold(x, d, item.y, time);
        } else if (kind === 'barrier') {
          if (run.build) {
            for (const side of [-1, 1]) b.put(x + side * 1.5, 0.6, d, 0.61, 1.18, 0.74, red);
          }
          b.put(x, 0.06, d, 2.78, 0.12, 1.3, 0xae8c71);
          b.put(x, 0.29, d, 2.64, 0.4, 1.19, navy);
          b.put(x, 0.83, d, 2.48, 0.92, 0.9, red);
          for (let i = -1; i < 2; i++) {
            b.put(x + i * 0.8, 0.85, d - 0.463, 0.35, 0.91, 0.036, white, 0, -0.42);
            c.put(x + i * 0.8, 1.37, d, 0.46, 0.18, 0.48, red);
          }
          for (const s of [-1, 1]) light.put(x + s * 1.15, 1.16, d - 0.48, 0.12, 0.2, 0.08, 0xffcf38);
        } else this.boostGate(x, d, time, !!run.build);
      }
      for (let i = run.route.length; i < GATES.length; i++) {
        if (GATES[i] - run.d > 55) break;
        const s = sideOfSpring(i);
        this.token(3.5 * s, GATES[i], 'spring', time, run.pending === s);
        this.token(-3.5 * s, GATES[i], 'wide', time, run.pending === -s);
      }
    }
    b.upload();
    c.upload();
    light.upload();
  }

  private gold(x: number, d: number, height: number, time: number) {
    // Oscillate without ever turning edge-on. The deeper amber lip stays distinct
    // against the yellow launch strip, even at the far end of the pickup trail.
    const phase = time * 3 - d * 0.58;
    const y = height + 0.84 + 0.115 * Math.sin(phase);
    const angle = Math.sin(phase * 0.72) * 0.6;
    if (!height) {
      const shadow = this.course === 2 ? 0x493456 : this.course === 1 ? 0x80c4dc : 0xc1a771;
      this.studs.put(x, 0.044, d, 1.25, 0.018, 0.74, shadow);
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
    const pulse = Math.floor(time * 5) % 3;
    b.put(x, 0.052, d, 3.4, 0.11, 4.2, 0x024459);
    b.put(x, 0.11, d, 3.14, 0.038, 4.02, 0x00b477);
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
  // Each brick tumbles on its own trajectory. A stronger impact flings the outer towers farther.
  private castle(run: RallyRun) {
    const t = run.smashAge;
    if (t > 1.8) return;
    const theme = [
      [0x1468db, 0x0e9cfc],
      [0x673ecc, 0x23bbef],
      [0xae1e44, 0xff6622],
    ][run.build!.course];
    for (let col = -6; col <= 6; col++) {
      const tower = Math.abs(col) >= 4;
      for (let row = 0; row < (tower ? 8 : 5); row++) {
        if (row === (tower ? 7 : 4) && col % 2 !== 0) continue;
        const id = (col + 7) * 31 + row * 7;
        const angle = Math.sin(id * 4.72);
        const v = (run.smashed + 2) * 1.65;
        const x = col + ((col > run.x ? 1 : -1) * 0.65 + angle * 0.46) * v * t;
        const y = 0.42 + row * 0.83 + (3 + v * (0.54 + 0.5 * Math.cos(id))) * t - 9.8 * t * t;
        const d = CASTLE + (1 + Math.sin(id * 7) * 0.7) * v * t;
        if (y < -0.5) continue;
        const tint =
          row === 3 || row === 6 || row === 0
            ? yellow
            : tower && row === 5 && Math.abs(col) === 5
              ? navy
              : theme[(col + row + 8) % 2];
        this.props.put(x, y, d, 0.985, 0.81, 1.35, tint, angle * t * 5, t * Math.sin(id) * 6, t * 4);
        if (!t) {
          for (const dx of [-0.24, 0.24]) this.studs.put(x + dx, y + 0.47, d, 0.29, 0.145, 0.32, tint);
          if (Math.abs(col) < 2 && row === 2)
            this.gleam.put(x, y, d - 0.695, 0.75, 0.5, 0.04, white, 0, col * 0.52);
        }
      }
    }
    if (!t)
      for (const s of [-1, 1]) {
        this.props.put(s * 5, 7.2, CASTLE, 0.1, 2.9, 0.1, navy);
        this.props.put(s * 5 + 0.74, 8.23, CASTLE, 1.39, 0.84, 0.12, red);
        this.gleam.put(s * 5 + 0.7, 8.23, CASTLE - 0.09, 0.44, 0.44, 0.04, yellow, 0, 0.79);
      }
  }
  dispose() {
    this.root.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose();
    });
    this.box.dispose();
    this.disc.dispose();
    this.podium.dispose();
    this.mat.dispose();
    this.lit.dispose();
  }
}
