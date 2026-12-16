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
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class Track {
  readonly root = new T.Group();
  private sections: T.Group[] = [];
  private box = new T.BoxGeometry();
  private disc = new T.CylinderGeometry(0.5, 0.5, 1, 12);
  private mat = new T.MeshStandardMaterial({ roughness: 0.48 });
  private lit = new T.MeshBasicMaterial();
  private props = new Batch(this.root, this.box, this.mat, 600);
  private studs = new Batch(this.root, this.disc, this.mat, 600);
  private gleam = new Batch(this.root, this.box, this.lit, 400);
  private pad = new T.Group();

  constructor(readonly course?: number) {
    for (let start = -12; start < LENGTH + 16; start += 30) this.section(start);
    this.root.add(this.pad);
    if (this.course) {
      const backdrop = new Batch(this.root, this.box, this.mat, 500);
      for (const side of [-1, 1])
        for (let j = 0; j < 46; j++) {
          const d = -34 + j * 10;
          const size = 4 + 6 * Math.abs(Math.cos(21 * j));
          const x = side * (19 + 5 * Math.sin(36 * j));
          const ice = this.course === 1;
          backdrop.put(x, 0, d, 9, size, 8, ice ? 0x329feb : 0x492947, 0.74, side * 0.1);
          backdrop.put(
            x - (side * 0.1 * size) / 2,
            size * 0.5,
            d,
            9.16,
            1.1,
            8.14,
            ice ? white : 0xff5d13,
            0.74,
            side * 0.1,
          );
          backdrop.put(x * 1.6, 1, d, 10, size * 2.4, 10, ice ? 0x94edff : 0x773751, 0.8, -side * 0.24);
          backdrop.put(
            x * 1.6 + side * size * 0.27,
            1 + size * 1.18,
            d,
            10.2,
            1.4,
            10.2,
            ice ? white : 0xffbd3b,
            0.8,
            -side * 0.24,
          );
        }
    }
    // Showroom turntable, removed the moment the race starts.
    const stand = new Batch(this.pad, this.disc, this.mat, 6);
    stand.put(0, 0.12, 0, 6.35, 0.27, 6.35, navy);
    stand.put(0, 0.26, 0, 6.22, 0.1, 6.22, 0xffa403);
    stand.put(0, 0.37, 0, 6.18, 0.14, 6.18, yellow);
    stand.put(0, 0.44, 0, 5.73, 0.04, 5.73, 0xffec99);
    const line = new Batch(this.pad, this.box, this.mat, 64);
    for (let j = 0; j < 32; j++) {
      const a = (j * Math.PI) / 16;
      line.put(2.64 * Math.sin(a), 0.47, -2.64 * Math.cos(a), 0.21, 0.025, 0.27, j % 2 ? navy : white, a);
    }
    for (let i = -4; i <= 4; i++)
      for (const s of [-1, 1]) {
        line.put(s * 5, 0.04, i * 0.98, 1, 0.08, 0.98, i % 2 ? white : navy);
        line.put(s * 6, 0.04, i * 0.98, 1, 0.08, 0.98, i % 2 ? navy : white);
      }
  }

  private section(start: number) {
    const g = new T.Group();
    this.sections.push(g);
    this.root.add(g);
    g.userData.start = start;
    const boxes = new Batch(g, this.box, this.mat, 620);
    const dots = new Batch(g, this.disc, this.mat, 520);
    for (let d = start; d < start + 30; d += 2) {
      const mid = d + 1;
      const gate = GATES.findIndex((v) => mid >= v && mid < v + BRIDGE.merge);
      const delta = mid - GATES[gate];
      const split = gate >= 0 ? sideOfSpring(gate) : 0;
      for (const side of [-1, 1]) {
        const spring = side === split;
        const sand = side === -split && delta >= 12;
        const special = this.course !== undefined && sand && gate > 0;
        const road = courses[this.course ?? 0].road;
        const lane = special
          ? gate === 1
            ? [0x0abbde, 0x02a5dc]
            : [0xb58efa, 0x916ed2]
          : [0xf3ac44, 0xf8bd5b];
        if (spring && delta >= BRIDGE.near && delta < BRIDGE.far) continue;
        const stripe = (d / 2) % 2 === 0;
        const xx = 3.5 * side;
        // Cream moulded roadway, contrasting route markings and red toy curbs.
        boxes.put(xx, -0.26, mid, 6.995, 0.52, 1.995, (sand ? lane : road)[stripe ? 0 : 1]);
        boxes.put(side * 6.89, -0.52, mid, 0.46, 0.8, 2, blue);
        boxes.put(side * 6.88, 0.055, mid, 0.55, 0.18, 1.99, stripe ? red : white);
        boxes.put(side * 6.4, 0.012, mid, 0.13, 0.025, 2, white);
        for (let k = 0; k < 3; k++) {
          dots.put(side * 6.88, 0.162, d + 0.34 + 0.66 * k, 0.27, 0.07, 0.27, stripe ? red : white);
          dots.put(side * 6, 0.012, d + 0.34 + 0.66 * k, 0.37, 0.047, 0.37, sand ? 0xe29d38 : 0xd4ceb8);
        }
        if (gate >= 0) {
          const band = spring ? yellow : blue;
          boxes.put(side * 0.24, 0.08, mid, 0.48, 0.17, 2, band);
          boxes.put(side * 5.68, 0.016, mid, 0.13, 0.03, 2, band);
          if (stripe) dots.put(side * 0.24, 0.19, mid, 0.28, 0.08, 0.28, band);
        } else if (stripe && side === 1) {
          for (const x of [-1.85, 1.85]) boxes.put(x, 0.016, mid, 0.13, 0.03, 1.65, white);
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
          boxes.put(side * 6.9, 0.94, mid, 0.24, 0.3, 0.26, red);
        }
        if (this.course && d % 8 === 0) {
          const size = 1.1 + Math.abs(Math.sin(d * 17)) * 3;
          boxes.put(
            side * 8.55,
            0.1,
            d,
            1.5,
            size * 2,
            1.5,
            this.course === 1 ? 0x63cfff : 0x412c53,
            0.48,
            side * 0.16,
          );
          boxes.put(
            side * (8.55 - size * 0.16),
            size,
            d,
            1.53,
            0.44,
            1.53,
            this.course === 1 ? 0xeeffff : 0xff5c16,
            0.48,
            side * 0.16,
          );
        }
        if (d > 5 && d % 20 === 4) {
          boxes.put(side * 7, 0.99, mid, 0.1, 2.2, 0.1, navy);
          boxes.put(side * 7.56, 1.8, mid, 1.06, 0.58, 0.085, d % 40 === 4 ? red : blue);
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
          const y = item.y + 0.84 + 0.115 * Math.sin(time * 3 + d);
          const angle = time * 2.4 + d;
          if (!item.y) c.put(x, 0.036, d, 1.18, 0.02, 0.76, 0xc1a771);
          b.put(x, y, d, 0.92, 0.45, 0.52, 0xffae00, angle);
          b.put(x, y + 0.08, d, 0.93, 0.24, 0.53, 0xffdf12, angle);
          for (const dir of [-1, 1])
            c.put(
              x + dir * 0.22 * Math.cos(angle),
              y + 0.295,
              d + dir * 0.22 * Math.sin(angle),
              0.31,
              0.15,
              0.31,
              0xffdd27,
            );
          if (Math.sin(time * 5 + d) > 0.57) {
            light.put(x + 0.47, y + 0.55, d, 0.32, 0.052, 0.052, 0xfffcdc);
            light.put(x + 0.47, y + 0.55, d, 0.052, 0.42, 0.052, white);
          }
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
        } else {
          if (run.build) {
            for (const s of [-1, 1]) {
              b.put(x + 1.85 * s, 1.55, d, 0.19, 3.1, 0.23, 0x008b75);
              light.put(x + 1.85 * s, 1.58, d - 0.125, 0.11, 3.08, 0.02, 0x62ff9a);
              b.put(x + 0.46 * s, 3.45, d, 1.14, 0.25, 0.26, 0x009570, 0, s * 0.48);
              light.put(x + 0.46 * s, 3.48, d - 0.16, 1.06, 0.16, 0.13, 0x76ff95, 0, s * 0.48);
            }
          }
          b.put(x, 0.06, d, 3.1, 0.12, 4, 0x00979a);
          for (const s of [-1, 1])
            for (let j = -1; j <= 1; j++)
              light.put(x + s * 0.62, 0.14, d + j * 1.24, 1.46, 0.04, 0.42, 0x8bffda, -s * 0.52);
        }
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
    this.mat.dispose();
    this.lit.dispose();
  }
}
