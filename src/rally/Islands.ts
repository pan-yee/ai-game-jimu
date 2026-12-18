import * as THREE from 'three';
import { roadX, SCENERY_SPAN as SECTION, VENTS } from './Road';

const SEA = -3;
const SHORE = -1.28;
const TAU = Math.PI * 2;
const WHITE = 0xfff8e4;
const RED = 0xf43d32;
const INK = 0x173e66;
const YELLOW = 0xffc62d;
const SAND = 0xffd37c;

// Water stays in world coordinates, so the small crests do not track the camera.
function makeSea(length: number) {
  const material = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { clock: { value: 0 }, biome: { value: 0 } },
    ]),
    vertexShader: `
      varying vec2 ocean;
      #include <fog_pars_vertex>
      void main() {
        ocean = (modelMatrix * vec4(position, 1.)).xz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      varying vec2 ocean;
      uniform float clock;
      uniform float biome;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = ocean;
        float drift = sin(p.x * .54 + clock) * .17 + sin(p.y * .95 - clock) * .15;
        float depth = smoothstep(7., 40., abs(p.x) + 5.0 * sin(p.y * .3 + drift));
        vec3 color = mix(vec3(.008,.66,.72), vec3(.012,.28,.73), depth);
        float bands = sin(.8 * p.y + .35 * p.x + drift * 1.7);
        color += vec3(.016,.066,.036) * smoothstep(.20,.38,bands);
        // Offset rows of short, softly lit glints, with a few bright tips.
        vec2 tile = vec2(.37 * p.x, .72 * p.y + drift * .32);
        tile.x += .61 * floor(tile.y);
        vec2 cell = floor(tile);
        float seed = fract(dot(cell, vec2(.61803, .3812)) + .14 * cell.y);
        float pulse = max(0., sin(clock * 1.65 + seed * 19. + cell.x));
        vec2 edge = abs(fract(tile) - vec2(.5, .2 + seed * .6));
        float spark = 1. - smoothstep(.11, .17, edge.x + edge.y * 4.1);
        color = mix(color, vec3(.87,1.,1.), spark * (.14 + .82 * pulse));
        if (biome > 1.5) {
          float cracks = abs(sin(.56 * p.x + drift + .65 * bands) + .85 * cos(p.y * .68 - drift));
          color = mix(vec3(.79,.052,.014),vec3(1.,.35,.014),.46+.34*bands+.2*drift);
          color = mix(color,vec3(1.,.79,.19),1.-smoothstep(.04,.19,cracks));
          color = mix(color,vec3(.21,.039,.068),smoothstep(1.27,1.42,cracks));
        } else if (biome > .5) {
          color = mix(vec3(.033,.24,.69),vec3(.11,.77,.95),.86-.65*depth+.19*bands);
          color = mix(color,vec3(.84,.99,1.),spark*(.34+.66*pulse)+.2*smoothstep(.94,.98,bands));
        }
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(210, length + 220), material);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, SEA, -length / 2);
  return sea;
}

function makeShapes() {
  const sail = new THREE.Shape();
  sail.moveTo(0, 0);
  sail.lineTo(1, 0);
  sail.lineTo(0, 1);
  sail.closePath();
  return {
    block: new THREE.BoxGeometry(),
    lit: new THREE.BoxGeometry(),
    round: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
    slope: new THREE.CylinderGeometry(0.41, 0.5, 1, 12),
    sail: new THREE.ExtrudeGeometry(sail, { depth: 0.04, bevelEnabled: false }),
  };
}

type Shapes = ReturnType<typeof makeShapes>;
type ShapeName = keyof Shapes;
type Piece = { matrix: THREE.Matrix4; color: number };

// Keep one instance buffer per mould per section. Only sections near the car
// need to be drawn. No per-frame rebuilding, even on a full-course restart.
class Scenery {
  constructor(private readonly course?: number) {}
  private readonly parts: Record<ShapeName, Piece[]> = {
    block: [],
    lit: [],
    round: [],
    slope: [],
    sail: [],
  };
  private readonly pose = new THREE.Object3D();

  build(shapes: Shapes, material: THREE.Material, lit: THREE.Material) {
    const group = new THREE.Group();
    for (const key of Object.keys(this.parts) as ShapeName[]) {
      const parts = this.parts[key];
      if (!parts.length) continue;
      const batch = new THREE.InstancedMesh(shapes[key], key === 'lit' ? lit : material, parts.length);
      const tint = new THREE.Color();
      parts.forEach(({ matrix, color }, i) => {
        batch.setMatrixAt(i, matrix);
        batch.setColorAt(i, tint.setHex(color));
      });
      group.add(batch);
    }
    return group;
  }

  private put(
    shape: ShapeName,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    pitch = 0,
    roll = 0,
  ) {
    this.pose.position.set(x, y, z);
    this.pose.rotation.set(pitch, yaw, roll, 'YXZ');
    this.pose.scale.set(w, h, d);
    this.pose.updateMatrix();
    this.parts[shape].push({ matrix: this.pose.matrix.clone(), color });
  }

  // Build a toy in local coordinates, then bake its pose into the section batches.
  private model(x: number, z: number, scale: number, facing = 0) {
    const s = Math.sin(facing),
      c = Math.cos(facing);
    return (
      shape: ShapeName,
      tint: number,
      u: number,
      y: number,
      v: number,
      w: number,
      h: number,
      d: number,
      yaw = 0,
      pitch = 0,
      roll = 0,
    ) =>
      this.put(
        shape,
        tint,
        x + scale * (c * u + s * v),
        SHORE + scale * y,
        z + scale * (c * v - s * u),
        w * scale,
        h * scale,
        d * scale,
        facing + yaw,
        pitch,
        roll,
      );
  }

  // Warm sandwich of surf, sandstone and sand plates, with stud rows along the rim.
  beach(x: number, z: number, diameter: number) {
    const r = diameter;
    this.put('round', 0x64eee5, x, SEA, z, r + 1.9, 0.07, r + 2.5);
    this.put('round', 0xe3fff4, x, SEA + 0.05, z, r + 1, 0.08, r + 1.6);
    this.put('round', 0xe99b4c, x, SEA + 0.32, z, r + 0.46, 0.62, r + 0.92);
    this.put('slope', 0xffbd58, x, SEA + 1.02, z, r + 0.24, 0.8, r + 0.67);
    this.put('round', SAND, x, SHORE - 0.15, z, r * 0.88, 0.32, r * 0.94);
    for (let i = 0; i < 18; i++) {
      const a = (i * TAU) / 18;
      this.put(
        'round',
        0xffdf94,
        x + r * 0.37 * Math.sin(a),
        SHORE + 0.06,
        z + r * 0.4 * Math.cos(a),
        0.42,
        0.15,
        0.42,
      );
    }
  }

  palm(x: number, z: number, lean: number, height: number) {
    this.put('round', 0xeab154, x + 0.5, SHORE + 0.025, z - 0.34, 2.35, 0.04, 1.7);
    const rise = height / 7;
    for (let i = 0; i < 7; i++) {
      const diameter = 0.83 - i * 0.046;
      this.put(
        'slope',
        i % 2 ? 0xb45a2d : 0xd87f36,
        x + (lean * i * i) / 49,
        SHORE + (i + 0.5) * rise,
        z,
        diameter,
        rise + 0.065,
        diameter,
        0,
        0,
        (-0.23 * lean * i) / 7,
      );
    }
    const cx = x + lean;
    const crown = SHORE + height;
    for (let i = 0; i < 7; i++) {
      const a = (TAU * i) / 7 + z;
      const dx = Math.sin(a),
        dz = Math.cos(a);
      const y = crown + (i % 2) * 0.22;
      const tint = [0x40b62c, 0x80da27, 0x1baf53][i % 3];
      this.put('block', tint, cx + dx * 0.65, y + 0.18, z + dz * 0.65, 0.88, 0.24, 1.46, a, -0.27);
      this.put('block', tint, cx + dx * 1.82, y + 0.15, z + dz * 1.82, 0.69, 0.22, 1.24, a, 0.34);
      this.put('block', tint, cx + dx * 2.61, y - 0.38, z + dz * 2.61, 0.44, 0.18, 0.86, a, 0.94);
      this.put('round', tint, cx + dx, y + 0.42, z + dz, 0.32, 0.13, 0.32, a, -0.27);
    }
    for (const side of [-1, 1]) {
      this.put('round', 0x8a4929, cx + side * 0.32, crown - 0.26, z + 0.31, 0.52, 0.48, 0.52);
    }
  }

  lighthouse(x: number, z: number, scale = 1) {
    x += roadX(-z, this.course);
    this.beach(x, z, 6 + scale * 3);
    const put = this.model(x, z, scale);
    put('round', 0xe6ab57, 0.5, 0.032, -0.32, 5.68, 0.04, 5);
    put('round', 0x5489ac, 0, 0.27, 0, 4.6, 0.52, 4.6);
    let y = 0.53;
    for (let i = 0; i < 4; i++) {
      const w = 3.86 * Math.pow(0.82, i);
      put('slope', i % 2 ? RED : WHITE, 0, y + 0.66, 0, w, 1.32, w);
      const yaw = -Math.sign(x) * (z > 0 ? 2.4 : 0.76);
      const offset = w * 0.451;
      put(
        'block',
        INK,
        Math.sin(yaw) * offset,
        y + 0.56,
        Math.cos(yaw) * offset,
        i === 0 ? 0.64 : 0.33,
        i === 0 ? 1.13 : 0.55,
        0.14,
        yaw,
        -0.2,
      );
      y += 1.32;
    }
    put('round', INK, 0, y, 0, 2.98, 0.26, 2.98);
    put('round', YELLOW, 0, y + 0.72, 0, 1.44, 1.26, 1.44);
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      put('round', INK, Math.sin(a) * 0.79, y + 0.76, Math.cos(a) * 0.79, 0.14, 1.3, 0.14);
      put('round', WHITE, Math.sin(a) * 1.34, y + 0.38, Math.cos(a) * 1.34, 0.11, 0.64, 0.11);
    }
    put('round', RED, 0, y + 1.45, 0, 2.29, 0.29, 2.29);
    put('slope', RED, 0, y + 1.79, 0, 1.6, 0.4, 1.6);
    put('round', WHITE, 0, y + 2.18, 0, 0.56, 0.41, 0.56);
  }

  parasol(x: number, z: number, tint: number) {
    this.put('round', 0xe3aa54, x + 0.57, SHORE + 0.027, z - 0.4, 3.2, 0.035, 2.4);
    this.put('round', WHITE, x, SHORE + 1.26, z, 0.18, 2.6, 0.18);
    for (let i = 0; i < 10; i++) {
      const a = (TAU * i) / 10;
      this.put(
        'block',
        i % 2 ? tint : WHITE,
        x + Math.sin(a) * 0.84,
        SHORE + 2.31,
        z + Math.cos(a) * 0.84,
        0.86,
        0.17,
        1.73,
        a,
        0.36,
      );
    }
    this.put('round', tint, x, SHORE + 2.68, z, 0.49, 0.2, 0.49);
    this.put('block', tint, x, SHORE + 0.09, z + 1.25, 2.26, 0.1, 0.98, -0.3);
  }

  boat(x: number, z: number, tint: number) {
    x += roadX(-z, this.course);
    this.put('round', 0x82f3f1, x, SEA, z, 5.54, 0.1, 2.61);
    this.put('block', tint, x, SEA + 0.38, z, 4.31, 0.74, 1.55);
    this.put('block', WHITE, x, SEA + 0.8, z, 4.62, 0.26, 1.76);
    this.put('round', INK, x, SEA + 3.17, z, 0.14, 4.65, 0.14);
    this.put('sail', WHITE, x + 0.1, SEA + 1.25, z, 2.02, 3.77, 2);
    this.put('sail', tint, x - 0.1, SEA + 1.25, z, 1.77, 3.45, 2, Math.PI);
    this.put('block', RED, x + 0.49, SEA + 5.36, z, 1, 0.48, 0.13);
    for (const side of [-1, 1]) {
      this.put('block', 0xb9ffff, x + side * 1.28, SEA + 0.04, z - 1.26, 2.2, 0.05, 0.22, side * 0.23);
      this.put('block', tint, x + 0.69, SEA + 2.35, z + side * 0.09, 0.51, 0.51, 0.04, 0, 0, 0.785);
    }
  }

  // Turquoise waterlines keep the floes separate from the blue sea and white caps.
  private floe(x: number, z: number, w: number) {
    this.put('round', 0x9af9ff, x, SEA, z, w + 1.8, 0.14, w);
    this.put('round', 0x419fe4, x, SEA + 0.52, z, w, 1.04, w * 0.79);
    this.put('round', 0x83ecff, x, SEA + 1.2, z, w + 0.18, 0.42, w * 0.8);
    this.put('round', 0xf3fcff, x, SHORE - 0.2, z, w + 0.4, 0.4, w * 0.83);
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      this.put(
        'round',
        0xd3f7ff,
        x + w * 0.435 * Math.sin(a),
        SHORE + 0.06,
        z + w * 0.36 * Math.cos(a),
        0.45,
        0.15,
        0.45,
      );
    }
  }

  private penguin(x: number, z: number, scale: number) {
    const put = this.model(x, z, scale, -Math.sign(x) * (z > 0 ? 2.29 : 0.69));
    const plumage = 0x172758,
      snow = 0xfffdf6;
    put('round', 0x9dcee5, 0.1, 0.016, -0.1, 2.56, 0.06, 2.12);
    put('block', plumage, 0, 1.09, 0, 1.82, 1.76, 1.46);
    put('block', snow, 0, 1.06, 0.72, 1.35, 1.36, 0.22);
    put('block', plumage, 0, 2.48, 0, 2, 1.35, 1.65);
    put('block', plumage, 0, 3.23, -0.04, 1.56, 0.22, 1.31);
    put('block', RED, 0, 1.85, 0, 2.04, 0.32, 1.84);
    put('block', RED, 0.53, 1.4, 0.94, 0.36, 0.91, 0.17, 0, 0, 0.25);
    for (const s of [-1, 1]) {
      put('block', 0xff9e19, s * 0.53, 0.17, 0.53, 0.83, 0.28, 1.04, s * 0.15);
      put(
        'block',
        plumage,
        s * 1.17,
        s < 0 ? 1.22 : 1.93,
        0,
        0.38,
        1.33,
        0.84,
        0,
        0,
        s < 0 ? -0.53 : -0.79,
      );
      put('block', snow, s * 0.37, 2.46, 0.83, 0.77, 0.91, 0.15);
      put('round', plumage, s * 0.43, 2.55, 0.91, 0.28, 0.08, 0.32, 0, Math.PI / 2);
      put('round', plumage, s * 0.44, 3.4, 0, 0.49, 0.17, 0.51);
    }
    put('block', YELLOW, 0, 2.27, 1.01, 0.5, 0.24, 0.42);
  }

  private fir(x: number, z: number, scale: number) {
    const put = this.model(x, z, scale);
    put('round', 0xadd8f1, 0.13, 0.015, -0.23, 3.53, 0.05, 2.52);
    put('round', 0x70416b, 0, 0.5, 0, 0.68, 1.05, 0.68);
    for (let i = 0; i < 4; i++) {
      const y = 1.25 + i * 1.03;
      const w = 4.1 - i * 0.9;
      put('slope', i % 2 ? 0x117f82 : 0x145978, 0, y, 0, w, 0.66, w);
      put('slope', 0xf1fcff, 0, y + 0.52, 0, w * 0.94, 0.46, w * 0.94);
    }
    put('round', 0xceefff, 0, 5.2, 0, 0.55, 0.28, 0.55);
  }

  private crystals(x: number, z: number, h: number) {
    x += roadX(-z, this.course);
    for (const s of [-1, 0, 1]) {
      const height = h * (s ? 0.68 : 1);
      const tilt = -0.24 * s;
      const cx = x + s * (2 + height * 0.1);
      this.put(
        'block',
        s ? 0x519aea : 0x73daff,
        cx,
        SEA + height * 0.46,
        z + s,
        2.6,
        height,
        2.6,
        0.65,
        0,
        tilt,
      );
      this.put(
        'block',
        0xcafaff,
        cx - Math.cos(0.65) * Math.sin(tilt) * height * 0.5,
        SEA + height * 0.46 + Math.cos(tilt) * height * 0.5,
        z + s + Math.sin(0.65) * Math.sin(tilt) * height * 0.5,
        2.68,
        0.69,
        2.68,
        0.65,
        0,
        tilt,
      );
    }
  }

  glacier(start: number, side: number) {
    const colony = (x: number, z: number) => {
      x += roadX(-z, this.course);
      this.floe(x, z, 9);
      this.penguin(x + 1.23, z - 0.35, 1.33);
      this.penguin(x - 1.55, z + 0.79, 0.85);
    };
    const forest = (x: number, z: number) => {
      x += roadX(-z, this.course);
      this.floe(x, z, 10);
      this.fir(x - 1.7, z - 0.58, 1.24);
      this.fir(x + 1.78, z + 1.21, 0.89);
    };
    if (start < 0) {
      colony(18.1, 11.4);
      forest(13.2, 27.4);
      this.crystals(14.1, 41, 8);
      this.crystals(30, 12, 10);
    } else {
      forest(-side * 13.6, -start - 9);
      this.crystals(side * 14.7, -start - 17, 7.8);
      colony(-side * 13.2, -start - 34);
      forest(side * 14.2, -start - 42);
      this.crystals(-side * 15, -start - 58, 10.7);
      this.crystals(side * 14.2, -start - 67, 6.5);
    }
  }

  // Match each tier to the taper of the slope mould, then lay staggered
  // channels of molten rock down the sides.
  private volcano(x: number, z: number, scale: number) {
    x += roadX(-z, this.course);
    const put = this.model(x, z, scale);
    this.put('round', 0xff9220, x, SEA + 0.04, z, scale * 18.4, 0.1, scale * 18.4);
    this.put('round', 0x442646, x, (SHORE + SEA) / 2, z, scale * 15, SHORE - SEA, scale * 15);
    let diameter = 14.8;
    for (let level = 0; level < 5; level++) {
      const y = 0.75 + level * 1.5;
      put(
        'slope',
        [0x462547, 0x603059, 0x462547, 0x703257, 0x502547][level],
        0,
        y,
        0,
        diameter,
        1.52,
        diameter,
      );
      for (let i = 0; i < 6; i++) {
        if (level < i % 3) continue;
        const a = (TAU * i) / 6 + 0.15;
        const width = i % 2 ? 0.63 : 1.19;
        const r = diameter * 0.45;
        const tilt = -Math.atan(diameter * 0.06);
        put(
          'block',
          0xff4914,
          r * Math.sin(a),
          y,
          r * Math.cos(a),
          width,
          1.55 / Math.cos(tilt),
          0.54,
          a,
          tilt,
        );
        if (level > 1)
          put(
            'lit',
            0xffce29,
            (r + 0.22) * Math.sin(a),
            y,
            (r + 0.22) * Math.cos(a),
            width * 0.52,
            1.55 / Math.cos(tilt),
            0.24,
            a,
            tilt,
          );
      }
      diameter *= 0.82;
    }
    put('round', 0xff490d, 0, 7.61, 0, diameter, 0.31, diameter);
    put('round', YELLOW, 0, 7.8, 0, diameter * 0.83, 0.16, diameter * 0.83);
    for (let i = 0; i < 8; i++) {
      const a = (TAU * i) / 8,
        r = diameter * 0.41;
      put('round', 0xff7613, r * Math.sin(a), 7.94, r * Math.cos(a), 0.66, 0.34, 0.66);
    }
    for (let i = 0; i < 4; i++) {
      put(
        'block',
        i % 2 ? 0xffbd2b : 0xff691a,
        Math.sin(i * 2) * 1.12,
        7.82,
        Math.cos(i * 2),
        0.81,
        1.62 + 1.4 * Math.sin(i),
        0.81,
        0.23,
        0,
        (i - 2) * 0.26,
      );
    }
  }

  private basalt(x: number, z: number, h: number) {
    x += roadX(-z, this.course);
    for (let i = -1; i <= 1; i++) {
      const height = h * (i ? 0.67 : 1);
      const cx = x + i * 1.7,
        cz = z + i * 1.96;
      this.put('round', 0x442644, cx, SEA + height / 2, cz, 2.93, height, 2.93);
      this.put('round', 0xff5a0d, cx, SEA + height, cz, 2.98, 0.32, 2.98);
      this.put('round', 0x783454, cx, SEA + height + 0.39, cz, 3.03, 0.52, 3.03);
      this.put('round', 0x9d4857, cx, SEA + height + 0.76, cz, 1.58, 0.31, 1.58);
    }
  }

  canyon(start: number, side: number) {
    if (start < 0) {
      this.volcano(18.8, 11.7, 0.59);
      this.basalt(12, 31, 5);
      this.volcano(13.1, 47.6, 0.72);
    } else {
      this.basalt(side * 12, -start - 10, 5.1);
      for (const v of VENTS) this.volcano(side * v.x, -start - v.distance, v.scale);
      this.basalt(side * 13, -start - 35, 7.2);
      this.basalt(-side * 12, -start - 47, 4);
      this.basalt(-side * 13, -start - 73, 6.3);
    }
  }

  ridge(x: number, z: number, height: number, ice: boolean) {
    let w = 16;
    const dy = height / 3;
    for (let i = 0; i < 3; i++) {
      const cx = x + i;
      this.put('block', ice ? 0x498cca : 0x7d344d, cx, SEA + (i + 0.5) * dy, z, w, dy + 0.05, w, 0.63);
      this.put('block', ice ? 0xcfedff : 0xc65345, cx, SEA + (i + 1) * dy, z, w + 0.4, 0.87, w + 0.4, 0.63);
      w *= 0.72;
    }
  }

  horizon(x: number, z: number, h: number) {
    const y = SEA;
    this.put('slope', 0x4289ab, x, y + h * 0.24, z, 18, h * 0.5, 21);
    this.put('slope', 0x75a7b8, x - Math.sign(x) * 6, y + h * 0.17, z + 6, 10, h * 0.38, 8);
    this.put('round', 0x57b748, x - Math.sign(x) * 6, y + h * 0.36, z + 6, 8.7, 0.68, 6.84);
    this.put('round', 0x1d926b, x, y + h * 0.51, z, 15, 0.92, 17.4);
    this.put('slope', 0x5eabbb, x, y + h * 0.72, z, 11.65, h * 0.43, 12.73);
    this.put('slope', 0x49889f, x + 6, y + h * 0.3, z - 5, 12, h * 0.69, 9);
    this.put('round', 0x5ac960, x + 6, y + h * 0.65, z - 5, 10.8, 0.62, 7.8);
    this.put('round', 0x81d844, x, y + h * 0.95, z, 9.89, 0.96, 10.82);
    for (let i = -1; i <= 1; i++) {
      this.put('round', 0x99e04c, x + 2.38 * i, y + h * 0.95 + 0.61, z + 1.65, 1.33, 0.43, 1.33);
    }
  }

  cloud(x: number, y: number, z: number, warm: boolean) {
    this.put('lit', warm ? 0xffbc8a : 0xc5eeff, x, y, z, 13, 1.8, 4, 0.44);
    this.put('lit', warm ? 0xffe3aa : 0xf4ffff, x - 1, y + 1.5, z, 5, 2.8, 3.79, 0.44);
    this.put('lit', warm ? 0xffd699 : 0xe3f9ff, x + 3, y + 0.6, z - 1, 4, 1.6, 3.86, 0.44);
  }

  coast(start: number, side: number) {
    const bay = (sign: number, distance: number, tint: number) => {
      const z = -start - distance;
      const center = roadX(-z, this.course);
      this.beach(center + sign * 13.8, z, 8.5);
      this.palm(center + sign * 12.8, z - 1.48, -0.61 * sign, 5.25);
      this.parasol(center + sign * 14.7, z + 0.74, tint);
    };
    // The garage view looks back at the islands behind the starting line.
    if (start < 0) {
      this.lighthouse(18, 11.5, 0.61);
      bay(1, 53, RED);
      bay(-1, 69, 0x0984e7);
      this.boat(23.5, 24, 0x168aed);
      this.boat(11.6, 39, YELLOW);
    } else {
      bay(-side, 9, RED);
      this.boat(side * 12, -start - 13, YELLOW);
      this.lighthouse(side * 13.6, -start - 31, side > 0 ? 1 : 0.77);
      this.boat(-side * 16, -start - 31, 0x1593ef);
      bay(side, 47, 0x148ceb);
      const center = roadX(start + 54, this.course);
      this.beach(center - side * 14, -start - 54, 8.3);
      this.palm(center - side * 13, -start - 54, 0.8 * side, 4.4);
      this.palm(center - side * 15.4, -start - 55.8, -0.62 * side, 5.76);
      this.boat(side * 12, -start - 69, RED);
    }
  }
}

/** One active course at a time. All three reuse the same moulds, lights and sea. */
export class Islands {
  readonly root = new THREE.Group();
  private readonly material = new THREE.MeshPhongMaterial({ shininess: 28, specular: 0x263545 });
  private readonly lit = new THREE.MeshBasicMaterial();
  private readonly shapes = makeShapes();
  private readonly sections: THREE.Group[] = [];
  private readonly sea: ReturnType<typeof makeSea>;
  private course: number | undefined = -1;

  constructor(private readonly length: number) {
    this.sea = makeSea(length);
    this.root.add(this.sea);
  }

  private assemble(course?: number): void {
    this.clearSections();
    this.course = course;
    const biome = course ?? 0;
    this.sea.material.uniforms.biome.value = biome;
    for (let start = -SECTION; start < this.length + SECTION; start += SECTION) {
      const scenery = new Scenery(course);
      const side = start % (SECTION * 2) === 0 ? 1 : -1;
      if (biome === 1) scenery.glacier(start, side);
      else if (biome === 2) scenery.canyon(start, side);
      else scenery.coast(start, side);
      for (const sign of [-1, 1]) {
        // The reverse showroom angle needs clear sky behind the low foreground toys.
        if (biome && start >= 0) {
          scenery.ridge(sign * 30, -start - 11, 9 + 3 * sign * side, biome === 1);
          scenery.ridge(sign * 41, -start - 33, 17 - 3 * sign * side, biome === 1);
          scenery.ridge(sign * 29, -start - 57, 11 - 2 * sign * side, biome === 1);
        } else if (!biome) {
          scenery.horizon(sign * 39, -start - 12, 8 + 2 * sign * side);
          scenery.horizon(sign * 50, -start - 33, start < 0 ? 9 : 13 - 3 * sign * side);
          scenery.horizon(sign * 36, -start - 59, start < 0 ? 6 : 8 - sign * side);
        }
        scenery.cloud(sign * 16, 13 + sign, -start - 24, biome === 2);
        scenery.cloud(sign * 31, 15 - 2 * sign, -start - 68, biome === 2);
      }
      const section = scenery.build(this.shapes, this.material, this.lit);
      this.root.add(section);
      this.sections.push(section);
    }
  }

  update(distance: number, time: number, course?: number): void {
    if (this.course !== course) this.assemble(course);
    this.sea.material.uniforms.clock.value = time;
    for (let i = 0; i < this.sections.length; i++) {
      const start = (i - 1) * SECTION;
      this.sections[i].visible = start - distance < 90 && distance - start < SECTION + 18;
    }
  }

  private clearSections(): void {
    for (const section of this.sections) {
      section.removeFromParent();
      for (const part of section.children) {
        if (part instanceof THREE.InstancedMesh) part.dispose();
      }
    }
    this.sections.length = 0;
  }

  dispose(): void {
    this.clearSections();
    this.root.clear();
    this.sea.geometry.dispose();
    this.sea.material.dispose();
    this.material.dispose();
    this.lit.dispose();
    for (const shape of Object.values(this.shapes)) shape.dispose();
  }
}
