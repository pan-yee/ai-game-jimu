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
        float glow = max(dot(r, normalize(vec3(.36, .18, -.92))), 0.);
        if (night > .5) {
          // Fixed stars on a cube projection, independent of the chase camera's position.
          vec2 field = vec2(abs(r.x) > abs(r.z) ? r.z : r.x, r.y) * 45. / max(.1, max(abs(r.x), abs(r.z)));
          vec2 cell = floor(field);
          vec2 seed = fract(sin(vec2(dot(cell, vec2(39.7, 13.8)), dot(cell, vec2(15.1, 92.6)))) * 4375.1);
          float star = 1. - smoothstep(.015, .093, length(fract(field) - (.16 + seed * .68)));
          sky += vec3(.69,.95,1.) * star * step(.71, seed.y) * smoothstep(.01,.12,h);
          if (night > 1.5) {
            float ribbon = h - .13 - .19 * sin(r.x * 4. + r.z + .14 * clock);
            sky += vec3(.22,.014,.32) * exp(-abs(ribbon) * 16.);
            sky += vec3(.01,.16,.24) * exp(-abs(ribbon - .09) * 24.);
          } else {
            sky += vec3(.6,.91,1.) * (.3 * pow(glow, 96.) + .83 * smoothstep(.998,.9985,glow));
          }
        } else {
          sky += vec3(1., .8, .4) * (.26 * pow(glow, 26.) + .48 * smoothstep(.9974, .9977, glow));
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

// All the moving wind dashes and exhaust jets fit in a single instanced draw.
// Motion is in world units so streaks pass the car, rather than stick to the glass.
export class Slipstream {
  readonly mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    42,
  );
  private cursor = new T.Object3D();
  private color = new T.Color();
  private energy = 0;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }

  update(run: RallyRun, t: number, dt: number, enabled: boolean, exhaust: T.Object3D) {
    const mesh = this.mesh;
    const force = run.boost ? 1 : run.turbine ? 0.56 : run.air > 0 ? 0.38 : 0;
    if (!enabled || run.over) this.energy = 0;
    else this.energy += (force - this.energy) * (1 - Math.exp(-dt * 12));
    mesh.visible = this.energy > 0.03;
    if (!mesh.visible) return;
    const e = this.energy;
    const cursor = this.cursor;
    mesh.count = 0;
    mesh.material.opacity = 0.85 * e;
    cursor.rotation.set(0, 0, 0);
    const tint = run.turbine && !run.boost ? 0xffab18 : 0x18f5ff;
    for (let j = 0; j < 32; j++) {
      const k = (run.d * 0.083 + j * 0.618) % 1;
      const x = (j % 2 ? 1 : -1) * (3.1 + (j % 7) * 0.55);
      const width = 0.029 * Math.sin(k * Math.PI);
      const d = run.d + 13 - k * 20;
      cursor.rotation.y = roadYaw(d, run.build?.course);
      cursor.position.set(roadX(d, run.build?.course) + run.x * 0.65 + x, 0.35 + ((j * 7) % 13) * 0.38, -d);
      cursor.scale.set(width, width, (0.8 + (j % 4)) * e);
      cursor.updateMatrix();
      mesh.setMatrixAt(mesh.count, cursor.matrix);
      mesh.setColorAt(mesh.count++, this.color.setHex(j % 3 ? 0xfffeef : tint));
    }
    if (run.turbine || run.boost) {
      cursor.rotation.y = 0;
      exhaust.updateWorldMatrix(true, false);
      for (const side of [-1, 1]) {
        const len = (0.82 + 0.16 * Math.sin(t * 37 + side)) * e;
        for (let j = 0; j < 5; j++) {
          const z = (run.turbine ? 2.16 : 1.69) + (0.5 + j) * len;
          const diameter = (run.turbine ? 0.26 : 0.14) * (1 - j * 0.18);
          cursor.position.set(side * (run.turbine ? 0.52 : 0.549), run.turbine ? 0.6 : 0.36, z);
          cursor.scale.set(diameter, diameter, len * (1 - j * 0.09));
          cursor.updateMatrix();
          mesh.setMatrixAt(mesh.count, cursor.matrix.premultiply(exhaust.matrixWorld));
          mesh.setColorAt(mesh.count++, this.color.setHex(j < 2 ? 0xfffbdc : tint));
        }
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
