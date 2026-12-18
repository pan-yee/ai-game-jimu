import * as T from 'three';
import { roadX, roadYaw } from './Road';
import { clamp, LENGTH, type RallyRun } from './RallyRun';
import type { GhostFrame } from './TimeTrial';

// A translucent, deliberately simpler silhouette. It never enters the collision list.
export class GhostCar {
  readonly root = new T.Group();
  private mat = new T.MeshBasicMaterial({ transparent: true, depthWrite: false });
  private blocks = new T.InstancedMesh(new T.BoxGeometry(), this.mat, 24);
  private wheels = new T.InstancedMesh(new T.CylinderGeometry(0.5, 0.5, 1, 16), this.mat, 4);
  private dummy = new T.Object3D();
  private tint = new T.Color();
  private model = '';
  constructor() {
    this.root.add(this.blocks, this.wheels);
    this.root.visible = false;
    this.blocks.frustumCulled = this.wheels.frustumCulled = false;
  }
  update(frame: GhostFrame | null, run: RallyRun) {
    this.root.visible = false;
    if (!frame || run.over || !run.build) return;
    const gap = frame.d - run.d;
    // Keep the player's own silhouette clear during a pass. Never cross the camera.
    if (gap < -2.4 || gap > 48 || frame.d >= LENGTH) return;
    const distance = Math.hypot(frame.x - run.x, gap, frame.air - run.air);
    const opacity = clamp((distance - 1.35) * 0.24, 0, 0.52) * clamp((gap + 2.4) / 2, 0, 1);
    if (opacity < 0.02) return;
    this.mat.opacity = opacity;
    this.root.visible = true;
    const { d, x, air, yaw, route, hits } = frame;
    this.root.position.set(x + roadX(d, run.build.course), air + 0.09, -d);
    this.root.rotation.set(0, roadYaw(d, run.build.course) - yaw * 0.32, yaw * 0.05, 'YXZ');
    const key = route + hits;
    if (key === this.model) return;
    this.model = key;
    const body = 0x148eff,
      light = 0x6fffff,
      dark = 0x005ac4;
    const base = route ? 0.55 : 0;
    const wide = route[0] === 'W';
    const part = (
      mesh: typeof this.blocks | typeof this.wheels,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      l: number,
      c: number,
      roll = 0,
    ) => {
      const m = this.dummy;
      m.position.set(x, y, z);
      m.scale.set(w, h, l);
      m.rotation.set(0, 0, roll);
      m.updateMatrix();
      mesh.setMatrixAt(mesh.count, m.matrix);
      mesh.setColorAt(mesh.count++, this.tint.setHex(c));
    };
    const b = this.blocks;
    b.count = this.wheels.count = 0;
    part(b, 0, 0.7 + base, 0, 1.65, 0.66, 3, body);
    part(b, 0, 1.25 + base, -0.1, 1.51, 0.57, 1.5, dark);
    part(b, 0, 1.61 + base, -0.1, 1.68, 0.16, 1.6, light);
    part(b, 0, 0.44 + base, 1.5, 1.64, 0.15, 0.15, light);
    part(b, 0, 1.34 + base, 1.25, 2, 0.14, 0.5, light);
    for (const side of [-1, 1]) {
      part(b, 0.53 * side, 0.83 + base, 1.53, 0.41, 0.19, 0.09, light);
      part(b, 0.23 * side, 2.62 + base, 0, 0.6, 0.12, 0.12, light, 0.5 * side);
      if (route[1] === 'S') part(b, 1.53 * side, 1.64 + base, 0, 2, 0.16, 0.78, light, 0.16 * side);
      if (route[1] === 'W') part(b, 1.92 * side, 0.46, 0, 0.5, 0.68, 3.55, light);
      if (route[2]) part(b, 0.55 * side, 0.61 + base, 1.8, 0.57, 0.57, 0.5, route[2] === 'S' ? light : dark);
    }
    const count = [4, 3, 1][hits];
    for (let i = 0; i < count; i++) {
      const size = count === 1 ? 1.55 : wide ? 1.45 : 1;
      part(
        this.wheels,
        count === 1 ? 0 : (i % 2 ? 1 : -1) * (wide ? 1.16 : 0.91),
        size / 2,
        count === 1 ? 1.15 : i < 2 ? -0.96 : 0.96,
        size,
        wide ? 0.72 : 0.46,
        size,
        dark,
        Math.PI / 2,
      );
    }
    for (const mesh of [b, this.wheels]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  dispose() {
    for (const m of [this.blocks, this.wheels]) {
      m.geometry.dispose();
      m.dispose();
    }
    this.mat.dispose();
  }
}
