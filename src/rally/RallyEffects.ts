import * as T from 'three';
import type { RallyRun } from './RallyRun';
import { roadX, roadYaw } from './Road';

// The sky follows only camera orientation. The same horizon tint drives distant fog.
export function makeSky() {
  const sky = new T.Mesh(
    new T.SphereGeometry(1, 24, 12),
    new T.ShaderMaterial({
      uniforms: {
        horizon: { value: new T.Color() },
        zenith: { value: new T.Color() },
        ice: { value: 0 },
        night: { value: 0 },
        clock: { value: 0 },
      },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.)).xyww;
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform vec3 horizon, zenith;
      uniform float ice, night, clock;
      void main() {
        vec3 r = normalize(ray);
        float h = max(r.y, 0.);
        vec3 sky = mix(horizon, zenith, 1. - exp(-h * 6.5));
        sky = mix(sky, horizon, exp(-h * 9.) * 0.08);
        float glow = max(dot(r, normalize(vec3(.36, .18, -.92))), 0.);
        if (night > .5) {
          // Fixed stars on a cube projection, independent of the chase camera's position.
          vec2 field = vec2(abs(r.x) > abs(r.z) ? r.z : r.x, r.y) * 45. / max(.1, max(abs(r.x), abs(r.z)));
          vec2 cell = floor(field);
          vec2 seed = fract(sin(vec2(dot(cell, vec2(39.7, 13.8)), dot(cell, vec2(15.1, 92.6)))) * 4375.1);
          float star = 1. - smoothstep(.015, .093, length(fract(field) - (.16 + seed * .68)));
          float twinkle = .78 + .22 * sin(clock * 2.4 + seed.x * 25.);
          sky += vec3(.69,.95,1.) * star * twinkle * step(.71, seed.y) * smoothstep(.01,.12,h);
          if (night > 1.5) {
            float ribbon = h - .13 - .19 * sin(r.x * 4. + r.z + .14 * clock);
            sky += vec3(.22,.014,.32) * exp(-abs(ribbon) * 16.);
            sky += vec3(.01,.16,.24) * exp(-abs(ribbon - .09) * 24.);
          } else {
            sky += vec3(.6,.91,1.) * (.24 * pow(glow, 64.) + .72 * smoothstep(.9989,.9993,glow));
          }
        } else {
          sky += vec3(1., .84, .52) * (.22 * pow(glow, 14.) + .36 * pow(glow, 85.));
          sky += vec3(1., .98, .92) * smoothstep(.9991, .9995, glow) * .65;
        }
        if (ice > .5) {
          float phase = r.x * 7. + r.z * 3. + clock * .29;
          float band = h - .18 - .052 * sin(phase) - .021 * sin(2.7 * phase);
          sky += vec3(.04,.49,.33) * exp(-abs(band) * 19.) * smoothstep(0., .15, h);
        }
        gl_FragColor = vec4(sky, 1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}

// All the moving wind dashes and tapered exhaust plasma cones fit in two instanced draws.
// Motion is in world units so streaks pass the car, rather than stick to the glass.
export class Slipstream {
  readonly group = new T.Group();
  readonly mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    36,
  );
  private readonly jetGeo: T.BufferGeometry;
  private readonly jetMat = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  private readonly jets: T.InstancedMesh;
  private readonly ringGeo: T.BufferGeometry;
  private readonly ringMat = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  });
  private readonly rings: T.InstancedMesh;
  private cursor = new T.Object3D();
  private color = new T.Color();
  private energy = 0;

  constructor() {
    this.jetGeo = new T.CylinderGeometry(0.02, 0.5, 1, 8);
    this.jetGeo.rotateX(Math.PI / 2);
    this.jets = new T.InstancedMesh(this.jetGeo, this.jetMat, 16);
    this.ringGeo = new T.RingGeometry(0.68, 1.0, 12);
    this.rings = new T.InstancedMesh(this.ringGeo, this.ringMat, 8);
    for (const m of [this.mesh, this.jets, this.rings]) {
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    this.group.add(this.mesh, this.jets, this.rings);
  }

  update(run: RallyRun, t: number, dt: number, enabled: boolean, exhaust: T.Object3D) {
    const mesh = this.mesh;
    const jets = this.jets;
    const rings = this.rings;
    const force = run.boost ? 1 : run.turbine ? 0.56 : run.air > 0 ? 0.38 : 0;
    if (!enabled || run.over) this.energy = 0;
    else this.energy += (force - this.energy) * (1 - Math.exp(-dt * 12));
    this.group.visible = this.energy > 0.03;
    if (!this.group.visible) return;
    const e = this.energy;
    const cursor = this.cursor;
    mesh.count = jets.count = rings.count = 0;
    mesh.material.opacity = 0.58 * e;
    this.jetMat.opacity = 0.72 * e;
    this.ringMat.opacity = 0.55 * e;
    cursor.rotation.set(0, 0, 0);
    const tint = run.turbine && !run.boost ? 0xff7a18 : 0x00d9ff;
    for (let j = 0; j < 32; j++) {
      const k = (run.d * 0.083 + j * 0.618) % 1;
      const x = (j % 2 ? 1 : -1) * (3.1 + (j % 7) * 0.55);
      const fade = Math.sin(k * Math.PI);
      const width = 0.021 * fade;
      const d = run.d + 13 - k * 20;
      cursor.rotation.y = roadYaw(d, run.build?.course);
      cursor.position.set(roadX(d, run.build?.course) + run.x * 0.65 + x, 0.35 + ((j * 7) % 13) * 0.38, -d);
      cursor.scale.set(width, width, (0.9 + (j % 4)) * e * (0.4 + 0.6 * fade));
      cursor.updateMatrix();
      mesh.setMatrixAt(mesh.count, cursor.matrix);
      mesh.setColorAt(mesh.count++, this.color.setHex(j % 3 ? 0xfffeef : tint));
    }
    if (run.turbine || run.boost) {
      cursor.rotation.set(0, 0, 0);
      exhaust.updateWorldMatrix(true, false);
      const baseZ = run.turbine ? 2.18 : 1.72;
      const baseY = run.turbine ? 0.6 : 0.36;
      const offX = run.turbine ? 0.52 : 0.549;
      const outerR = run.turbine ? 0.38 : 0.22;
      const lenScale = (run.turbine ? 2.15 : 1.6) * e;
      for (const side of [-1, 1]) {
        const flicker = 0.88 + 0.16 * Math.sin(t * 42 + side * 1.7);
        const len = lenScale * flicker;
        // Outer plasma sheath cone
        cursor.position.set(side * offX, baseY, baseZ + len * 0.5);
        cursor.scale.set(outerR, outerR, len);
        cursor.updateMatrix();
        jets.setMatrixAt(jets.count, cursor.matrix.premultiply(exhaust.matrixWorld));
        jets.setColorAt(jets.count++, this.color.setHex(tint));
        // Bright inner white-gold core cone
        cursor.position.set(side * offX, baseY, baseZ + len * 0.3);
        cursor.scale.set(outerR * 0.54, outerR * 0.54, len * 0.62);
        cursor.updateMatrix();
        jets.setMatrixAt(jets.count, cursor.matrix.premultiply(exhaust.matrixWorld));
        jets.setColorAt(jets.count++, this.color.setHex(0xfffbe0));
        // Two pulsing mach thrust rings per exhaust
        for (let r = 0; r < 2; r++) {
          const u = (t * 6.5 + r * 0.5 + (side > 0 ? 0.2 : 0)) % 1;
          const rad = outerR * (0.48 + u * 0.48) * (1 - u * 0.35);
          cursor.position.set(side * offX, baseY, baseZ + u * len * 0.9);
          cursor.rotation.set(0, 0, t * 4);
          cursor.scale.set(rad, rad, 1);
          cursor.updateMatrix();
          rings.setMatrixAt(rings.count, cursor.matrix.premultiply(exhaust.matrixWorld));
          rings.setColorAt(rings.count++, this.color.setHex(r ? 0xfffce0 : tint));
        }
        cursor.rotation.set(0, 0, 0);
      }
    }
    for (const m of [mesh, jets, rings]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.jets.dispose();
    this.jetGeo.dispose();
    this.jetMat.dispose();
    this.rings.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
  }
}

type Wave = {
  x: number;
  y: number;
  z: number;
  color: T.Color;
  maxRadius: number;
  age: number;
  duration: number;
  tiltX: number;
};

// Lightweight zero-GC expanding glowing ring pool for boosts, landings, fits, tricks, and smashes.
export class Shockwaves {
  private readonly geo: T.BufferGeometry;
  private readonly mat = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  });
  readonly mesh: T.InstancedMesh;
  private readonly waves: Wave[] = [];
  private readonly cursor = new T.Object3D();

  constructor(cap = 16) {
    this.geo = new T.RingGeometry(0.68, 1.0, 24);
    this.geo.rotateX(-Math.PI / 2);
    this.mesh = new T.InstancedMesh(this.geo, this.mat, cap);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }

  spawn(x: number, y: number, z: number, color: number, maxRadius: number, duration = 0.42, tiltX = 0) {
    if (this.waves.length >= this.mesh.instanceMatrix.count) this.waves.shift();
    this.waves.push({
      x,
      y,
      z,
      color: new T.Color(color),
      maxRadius,
      age: 0,
      duration,
      tiltX,
    });
  }

  update(dt: number) {
    const mesh = this.mesh;
    mesh.count = 0;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.age += dt;
      if (w.age >= w.duration) {
        this.waves.splice(i, 1);
        continue;
      }
      const p = w.age / w.duration;
      const ease = 1 - (1 - p) * (1 - p);
      const radius = 0.35 + ease * w.maxRadius;
      const fade = (1 - p) * (1 - p);
      this.cursor.position.set(w.x, w.y, w.z);
      this.cursor.rotation.set(w.tiltX, 0, 0);
      this.cursor.scale.setScalar(radius);
      this.cursor.updateMatrix();
      mesh.setMatrixAt(mesh.count, this.cursor.matrix);
      mesh.setColorAt(mesh.count++, w.color.clone().multiplyScalar(fade));
    }
    mesh.visible = mesh.count > 0;
    if (mesh.visible) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  reset() {
    this.waves.length = 0;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  dispose() {
    this.mesh.dispose();
    this.geo.dispose();
    this.mat.dispose();
  }
}
