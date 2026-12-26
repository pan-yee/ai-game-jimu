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
    const force = run.nitroActive ? 1.65 : run.boost ? 1 : run.turbine ? 0.56 : run.air > 0 ? 0.38 : 0;
    if (!enabled || run.over) this.energy = 0;
    else this.energy += (force - this.energy) * (1 - Math.exp(-dt * 12));
    this.group.visible = this.energy > 0.03;
    if (!this.group.visible) return;
    const e = this.energy;
    const cursor = this.cursor;
    mesh.count = jets.count = rings.count = 0;
    mesh.material.opacity = Math.min(0.82, 0.58 * e);
    this.jetMat.opacity = Math.min(0.92, 0.72 * e);
    this.ringMat.opacity = Math.min(0.76, 0.55 * e);
    cursor.rotation.set(0, 0, 0);
    const tint = run.nitroActive ? 0x00f0ff : run.turbine && !run.boost ? 0xff7a18 : 0x00d9ff;
    const coreTint = run.nitroActive ? 0xffef60 : 0xfffbe0;
    for (let j = 0; j < 32; j++) {
      const k = (run.d * 0.083 + j * 0.618) % 1;
      const x = (j % 2 ? 1 : -1) * (3.1 + (j % 7) * 0.55);
      const fade = Math.sin(k * Math.PI);
      const width = (run.nitroActive ? 0.032 : 0.021) * fade;
      const d = run.d + 13 - k * 20;
      cursor.rotation.y = roadYaw(d, run.build?.course);
      cursor.position.set(roadX(d, run.build?.course) + run.x * 0.65 + x, 0.35 + ((j * 7) % 13) * 0.38, -d);
      cursor.scale.set(width, width, (0.9 + (j % 4)) * e * (0.4 + 0.6 * fade));
      cursor.updateMatrix();
      mesh.setMatrixAt(mesh.count, cursor.matrix);
      mesh.setColorAt(mesh.count++, this.color.setHex(j % 3 === 0 ? tint : j % 3 === 1 ? coreTint : 0xfffeef));
    }
    if (run.nitroActive || run.turbine || run.boost) {
      cursor.rotation.set(0, 0, 0);
      exhaust.updateWorldMatrix(true, false);
      const baseZ = run.turbine ? 2.18 : 1.72;
      const baseY = run.turbine ? 0.6 : 0.36;
      const offX = run.turbine ? 0.52 : 0.549;
      const outerR = (run.turbine ? 0.38 : 0.24) * (run.nitroActive ? 1.48 : 1);
      const lenScale = (run.turbine ? 2.15 : 1.75) * e * (run.nitroActive ? 1.55 : 1);
      for (const side of [-1, 1]) {
        const flicker = 0.86 + 0.2 * Math.sin(t * 48 + side * 1.7);
        const len = lenScale * flicker;
        // Outer plasma sheath cone
        cursor.position.set(side * offX, baseY, baseZ + len * 0.5);
        cursor.scale.set(outerR, outerR, len);
        cursor.updateMatrix();
        jets.setMatrixAt(jets.count, cursor.matrix.premultiply(exhaust.matrixWorld));
        jets.setColorAt(jets.count++, this.color.setHex(run.nitroActive ? 0xff7b18 : tint));
        // Mid cyan plasma flame during Nitro Overdrive
        if (run.nitroActive) {
          cursor.position.set(side * offX, baseY, baseZ + len * 0.42);
          cursor.scale.set(outerR * 0.74, outerR * 0.74, len * 0.82);
          cursor.updateMatrix();
          jets.setMatrixAt(jets.count, cursor.matrix.premultiply(exhaust.matrixWorld));
          jets.setColorAt(jets.count++, this.color.setHex(0x18f5ff));
        }
        // Bright inner white-gold core cone
        cursor.position.set(side * offX, baseY, baseZ + len * 0.3);
        cursor.scale.set(outerR * 0.54, outerR * 0.54, len * 0.62);
        cursor.updateMatrix();
        jets.setMatrixAt(jets.count, cursor.matrix.premultiply(exhaust.matrixWorld));
        jets.setColorAt(jets.count++, this.color.setHex(coreTint));
        // Two pulsing mach thrust rings per exhaust
        for (let r = 0; r < 2; r++) {
          const u = (t * (run.nitroActive ? 9.5 : 6.5) + r * 0.5 + (side > 0 ? 0.2 : 0)) % 1;
          const rad = outerR * (0.48 + u * 0.52) * (1 - u * 0.3);
          cursor.position.set(side * offX, baseY, baseZ + u * len * 0.9);
          cursor.rotation.set(0, 0, t * 5);
          cursor.scale.set(rad, rad, 1);
          cursor.updateMatrix();
          rings.setMatrixAt(rings.count, cursor.matrix.premultiply(exhaust.matrixWorld));
          rings.setColorAt(rings.count++, this.color.setHex(r ? coreTint : tint));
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

// Batched 3D visuals for v4.0.0: Cyan-Gold Nitro Ramming Shield, 3 AI Rival Brick Trucks, and Glowing Rocket Missiles.
export class CombatVisuals {
  readonly root = new T.Group();
  private readonly boxGeo = new T.BoxGeometry();
  private readonly cylGeo = new T.CylinderGeometry(0.5, 0.5, 1, 14);
  private readonly shieldGeo = new T.CylinderGeometry(1.42, 1.56, 1.18, 16, 1, true, -Math.PI * 0.44, Math.PI * 0.88);
  private readonly bodyMat = new T.MeshStandardMaterial({ roughness: 0.34, metalness: 0.08, envMapIntensity: 0.55 });
  private readonly wheelMat = new T.MeshStandardMaterial({ roughness: 0.86, metalness: 0.04 });
  private readonly glowMat = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  private readonly shieldMat = new T.MeshBasicMaterial({
    color: 0x26f5ff,
    transparent: true,
    opacity: 0.46,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  private readonly shieldTrimMat = new T.MeshBasicMaterial({
    color: 0xffdf38,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  private readonly shieldGroup = new T.Group();
  private readonly shieldShell: T.Mesh;
  private readonly shieldArcs: T.Mesh[] = [];
  private readonly blocks: T.InstancedMesh;
  private readonly wheels: T.InstancedMesh;
  private readonly glows: T.InstancedMesh;
  private readonly cursor = new T.Object3D();
  private readonly parentMat = new T.Matrix4();
  private readonly localMat = new T.Matrix4();
  private readonly color = new T.Color();

  constructor() {
    this.shieldGeo.rotateY(Math.PI);
    this.shieldShell = new T.Mesh(this.shieldGeo, this.shieldMat);
    this.shieldShell.position.set(0, 0.82, -0.68);
    this.shieldGroup.add(this.shieldShell);
    // Glowing golden ramming chevron ribs framing the nose shield
    for (const [y, s] of [
      [0.42, 1.0],
      [0.86, 1.06],
      [1.26, 0.94],
    ] as const) {
      const rib = new T.Mesh(new T.BoxGeometry(2.38 * s, 0.09, 0.14), this.shieldTrimMat);
      rib.position.set(0, y, -2.18);
      this.shieldGroup.add(rib);
      this.shieldArcs.push(rib);
    }
    for (const side of [-1, 1]) {
      const blade = new T.Mesh(new T.BoxGeometry(0.14, 0.92, 1.1), this.shieldTrimMat);
      blade.position.set(side * 1.24, 0.84, -1.68);
      blade.rotation.y = side * 0.24;
      this.shieldGroup.add(blade);
      this.shieldArcs.push(blade);
    }
    this.shieldGroup.visible = false;

    this.blocks = new T.InstancedMesh(this.boxGeo, this.bodyMat, 96);
    this.wheels = new T.InstancedMesh(this.cylGeo, this.wheelMat, 24);
    this.glows = new T.InstancedMesh(this.boxGeo, this.glowMat, 64);
    this.blocks.castShadow = this.blocks.receiveShadow = true;
    this.wheels.castShadow = this.wheels.receiveShadow = true;
    for (const m of [this.blocks, this.wheels, this.glows]) {
      m.frustumCulled = false;
      m.count = 0;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    this.root.add(this.shieldGroup, this.blocks, this.wheels, this.glows);
  }

  private put(
    mesh: T.InstancedMesh,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    hex: number,
    rx = 0,
    ry = 0,
    rz = 0,
    worldTransform?: T.Matrix4,
  ) {
    const c = this.cursor;
    c.position.set(x, y, z);
    c.rotation.set(rx, ry, rz);
    c.scale.set(w, h, l);
    c.updateMatrix();
    if (worldTransform) {
      this.localMat.multiplyMatrices(worldTransform, c.matrix);
      mesh.setMatrixAt(mesh.count, this.localMat);
    } else {
      mesh.setMatrixAt(mesh.count, c.matrix);
    }
    mesh.setColorAt(mesh.count++, this.color.setHex(hex));
  }

  update(run: RallyRun, carRoot: T.Object3D, time: number, lobby: boolean, podium: boolean) {
    this.blocks.count = this.wheels.count = this.glows.count = 0;

    // 1. Nitro Overdrive Cyan-Gold Ramming Shield around player's truck nose
    const showShield = !lobby && !podium && !run.over && run.nitroActive;
    this.shieldGroup.visible = showShield;
    if (showShield) {
      this.shieldGroup.position.copy(carRoot.position);
      this.shieldGroup.rotation.copy(carRoot.rotation);
      const pulse = 1 + 0.045 * Math.sin(time * 24);
      this.shieldGroup.scale.set(pulse, 1, pulse);
      this.shieldMat.opacity = 0.36 + 0.16 * Math.sin(time * 28);
      this.shieldTrimMat.opacity = 0.72 + 0.24 * Math.cos(time * 32);
    }

    if (lobby || podium || !run.build) {
      this.upload();
      return;
    }

    const course = run.build.course;

    // 2. Render 3 Live AI Rival Brick Trucks
    for (const r of run.rivals) {
      if (r.wrecked && r.wreckAge > 1.55) continue;
      const gap = r.d - run.d;
      if (gap < -10 || gap > 72) continue;
      const wx = roadX(r.d, course) + r.x;
      const ry = roadYaw(r.d, course) - r.yaw * 0.34;
      const tumble = r.wrecked ? r.wreckAge : 0;
      const fade = r.wrecked ? Math.max(0.01, 1 - tumble / 1.55) : 1;
      const liftY = r.wrecked ? Math.max(0, 5.2 * tumble - 9.8 * tumble * tumble) : 0;
      const slideX = r.wrecked ? (r.id % 2 ? 1 : -1) * tumble * 4.8 : 0;
      this.cursor.position.set(wx + slideX, r.air + 0.06 + liftY, -r.d);
      this.cursor.rotation.set(
        r.wrecked ? tumble * 7.5 : 0,
        ry + (r.wrecked ? tumble * 5.2 : 0),
        r.wrecked ? tumble * 6.4 : r.yaw * 0.09,
        'YXZ',
      );
      this.cursor.scale.setScalar(fade);
      this.cursor.updateMatrix();
      this.parentMat.copy(this.cursor.matrix);
      const M = this.parentMat;
      const dark = 0x15223d;

      // Chassis, armored nose, cab, glass, roof studs, rear spoiler
      this.put(this.blocks, 0, 0.52, 0, 1.62, 0.44, 3.04, dark, 0, 0, 0, M);
      this.put(this.blocks, 0, 0.84, 0, 1.72, 0.36, 3.08, r.color, 0, 0, 0, M);
      this.put(this.blocks, 0, 1.06, -0.05, 0.36, 0.06, 2.95, 0xfff8e2, 0, 0, 0, M);
      this.put(this.blocks, 0, 1.32, -0.08, 1.46, 0.56, 1.38, dark, 0, 0, 0, M);
      this.put(this.blocks, 0, 1.36, -0.78, 1.32, 0.34, 0.06, 0x5ee8ff, -0.25, 0, 0, M);
      this.put(this.blocks, 0, 1.64, -0.08, 1.54, 0.16, 1.48, r.color, 0, 0, 0, M);
      this.put(this.blocks, 0, 1.82, -0.08, 0.72, 0.22, 0.56, r.accent, 0, 0, 0, M);
      // Spoiler & front ram bumper
      this.put(this.blocks, 0, 1.34, 1.32, 1.94, 0.14, 0.42, r.accent, 0, 0, 0, M);
      this.put(this.blocks, 0, 0.52, -1.58, 1.76, 0.24, 0.22, r.accent, 0, 0, 0, M);
      // Four brick wheels
      for (const sx of [-1, 1]) {
        for (const sz of [-0.96, 0.96]) {
          this.put(this.wheels, sx * 0.96, 0.46, sz, 0.92, 0.46, 0.92, 0x1b2740, 0, 0, Math.PI / 2, M);
        }
        // Bright glowing taillights & exhaust flame
        this.put(this.glows, sx * 0.54, 0.84, 1.56, 0.36, 0.18, 0.08, 0xff2b3d, 0, 0, 0, M);
        if (!r.wrecked) {
          const fl = 0.55 + 0.25 * Math.sin(time * 32 + r.id * 2 + sx);
          this.put(this.glows, sx * 0.46, 0.42, 1.68 + fl * 0.4, 0.18, 0.18, fl, r.accent, 0, 0, 0, M);
        }
      }
      // Roof beacon glow so rivals read cleanly at distance
      this.put(this.glows, 0, 2.02, -0.08, 0.52, 0.14, 0.28, r.accent, 0, 0, 0, M);
    }

    // 3. Render Live Glowing 3D Rocket Missiles
    for (const m of run.missiles) {
      if (!m.alive) continue;
      const wx = roadX(m.d, course) + m.x;
      const ry = roadYaw(m.d, course);
      this.cursor.position.set(wx, m.y, -m.d);
      this.cursor.rotation.set(0, ry, time * 10);
      this.cursor.scale.setScalar(1);
      this.cursor.updateMatrix();
      this.parentMat.copy(this.cursor.matrix);
      const M = this.parentMat;
      // Sleek brick rocket body, golden warhead nose, cross fins, fiery plasma trail
      this.put(this.blocks, 0, 0, 0, 0.34, 0.34, 1.45, 0xfff8eb, 0, 0, 0, M);
      this.put(this.blocks, 0, 0, -0.84, 0.24, 0.24, 0.36, 0xff3b2f, 0, 0, 0, M);
      this.put(this.blocks, 0, 0, 0.52, 0.72, 0.08, 0.38, 0xffc81a, 0, 0, 0, M);
      this.put(this.blocks, 0, 0, 0.52, 0.08, 0.72, 0.38, 0xffc81a, 0, 0, 0, M);
      const plume = 1.45 + 0.5 * Math.sin(time * 55 + m.id);
      this.put(this.glows, 0, 0, 0.8 + plume * 0.45, 0.3, 0.3, plume, 0xff8018, 0, 0, 0, M);
      this.put(this.glows, 0, 0, 0.8 + plume * 0.25, 0.16, 0.16, plume * 0.65, 0xfff89a, 0, 0, 0, M);
    }

    this.upload();
  }

  private upload() {
    for (const m of [this.blocks, this.wheels, this.glows]) {
      m.visible = m.count > 0;
      if (!m.visible) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    for (const rib of this.shieldArcs) rib.geometry.dispose();
    this.shieldGeo.dispose();
    this.shieldMat.dispose();
    this.shieldTrimMat.dispose();
    this.blocks.dispose();
    this.wheels.dispose();
    this.glows.dispose();
    this.boxGeo.dispose();
    this.cylGeo.dispose();
    this.bodyMat.dispose();
    this.wheelMat.dispose();
    this.glowMat.dispose();
    this.root.removeFromParent();
  }
}
