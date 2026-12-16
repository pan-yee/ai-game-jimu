import * as THREE from 'three';

const SEA = -3;
const SHORE = -1.28;
const SECTION = 80;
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
        if(biome>1.5) color=mix(vec3(.65,.035,.008),vec3(1.,.58,.025),.45+.33*bands+.2*drift);
        else if(biome>.5)color=mix(vec3(.1,.42,.79),vec3(.73,.99,1.),.47+.32*bands+spark*.18);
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
    cloud: new THREE.BoxGeometry(),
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
  private readonly parts: Record<ShapeName, Piece[]> = {
    block: [],
    cloud: [],
    round: [],
    slope: [],
    sail: [],
  };
  private readonly pose = new THREE.Object3D();

  build(shapes: Shapes, material: THREE.Material, cloud: THREE.Material) {
    const group = new THREE.Group();
    for (const key of Object.keys(this.parts) as ShapeName[]) {
      const parts = this.parts[key];
      if (!parts.length) continue;
      const batch = new THREE.InstancedMesh(shapes[key], key === 'cloud' ? cloud : material, parts.length);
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

  lighthouse(x: number, z: number) {
    this.beach(x, z, 9);
    this.put('round', 0xe6ab57, x + 0.5, SHORE + 0.025, z - 0.32, 5.68, 0.04, 5);
    this.put('round', 0x5489ac, x, SHORE + 0.27, z, 4.6, 0.52, 4.6);
    let y = SHORE + 0.53;
    for (let i = 0; i < 4; i++) {
      const w = 3.86 * Math.pow(0.82, i);
      this.put('slope', i % 2 ? RED : WHITE, x, y + 0.66, z, w, 1.32, w);
      const yaw = -Math.sign(x) * (z > 0 ? 2.4 : 0.76);
      const offset = w * 0.451;
      this.put(
        'block',
        INK,
        x + Math.sin(yaw) * offset,
        y + 0.56,
        z + Math.cos(yaw) * offset,
        i === 0 ? 0.64 : 0.33,
        i === 0 ? 1.13 : 0.55,
        0.14,
        yaw,
        -0.2,
      );
      y += 1.32;
    }
    this.put('round', INK, x, y, z, 2.98, 0.26, 2.98);
    this.put('round', YELLOW, x, y + 0.72, z, 1.44, 1.26, 1.44);
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      this.put('round', INK, x + Math.sin(a) * 0.79, y + 0.76, z + Math.cos(a) * 0.79, 0.14, 1.3, 0.14);
      this.put('round', WHITE, x + Math.sin(a) * 1.34, y + 0.38, z + Math.cos(a) * 1.34, 0.11, 0.64, 0.11);
    }
    this.put('round', RED, x, y + 1.45, z, 2.29, 0.29, 2.29);
    this.put('slope', RED, x, y + 1.79, z, 1.6, 0.4, 1.6);
    this.put('round', WHITE, x, y + 2.18, z, 0.56, 0.41, 0.56);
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
    this.put('round', 0x82f3f1, x, SEA, z, 5.54, 0.1, 2.61);
    this.put('block', tint, x, SEA + 0.38, z, 4.31, 0.74, 1.55);
    this.put('block', WHITE, x, SEA + 0.8, z, 4.62, 0.26, 1.76);
    this.put('round', INK, x, SEA + 3.17, z, 0.14, 4.65, 0.14);
    this.put('sail', WHITE, x + 0.1, SEA + 1.25, z, 2.02, 3.77, 2);
    this.put('sail', tint, x - 0.1, SEA + 1.25, z, 1.77, 3.45, 2, Math.PI);
    this.put('block', RED, x + 0.49, SEA + 5.36, z, 1, 0.48, 0.13);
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

  cloud(x: number, y: number, z: number) {
    this.put('cloud', 0xc5eeff, x, y, z, 13, 1.8, 4, 0.44);
    this.put('cloud', 0xf4ffff, x - 1, y + 1.5, z, 5, 2.8, 3.79, 0.44);
    this.put('cloud', 0xe3f9ff, x + 3, y + 0.6, z - 1, 4, 1.6, 3.86, 0.44);
  }
}

/** A shoreline built from four reusable toy moulds and one animated sea plane. */
export class Islands {
  readonly root = new THREE.Group();
  private readonly material = new THREE.MeshPhongMaterial({ shininess: 28, specular: 0x263545 });
  private readonly cloud = new THREE.MeshBasicMaterial();
  private readonly shapes = makeShapes();
  private readonly sections: THREE.Group[] = [];
  private readonly sea: ReturnType<typeof makeSea>;

  constructor(length: number) {
    this.sea = makeSea(length);
    this.root.add(this.sea);
    for (let start = -SECTION; start < length + SECTION; start += SECTION) {
      const scenery = new Scenery();
      const side = start % (SECTION * 2) === 0 ? 1 : -1;
      const bay = (sign: number, distance: number, tint: number) => {
        const z = -start - distance;
        scenery.beach(sign * 13.8, z, 8.5);
        scenery.palm(sign * 12.8, z - 1.48, -0.61 * sign, 5.25);
        scenery.parasol(sign * 14.7, z + 0.74, tint);
      };
      // The garage view looks back at the islands behind the starting line.
      if (start < 0) {
        scenery.lighthouse(17.2, 12.5);
        bay(1, 55, RED);
        bay(-1, 69, 0x0984e7);
        scenery.boat(23.5, 24, 0x168aed);
        scenery.boat(11.6, 39, YELLOW);
      } else {
        bay(-side, 9, RED);
        scenery.boat(side * 12, -start - 13, YELLOW);
        scenery.lighthouse(side * 13.6, -start - 31);
        scenery.boat(-side * 16, -start - 31, 0x1593ef);
        bay(side, 47, 0x148ceb);
        scenery.beach(-side * 14, -start - 54, 8.3);
        scenery.palm(-side * 13, -start - 54, 0.8 * side, 4.4);
        scenery.palm(-side * 15.4, -start - 55.8, -0.62 * side, 5.76);
        scenery.boat(side * 12, -start - 69, RED);
      }
      for (const sign of [-1, 1]) {
        scenery.horizon(sign * 39, -start - 12, 8 + 2 * sign * side);
        scenery.horizon(sign * 50, -start - 33, start < 0 ? 9 : 13 - 3 * sign * side);
        scenery.horizon(sign * 36, -start - 59, start < 0 ? 6 : 8 - sign * side);
        scenery.cloud(sign * 16, 13 + sign, -start - 24);
        scenery.cloud(sign * 31, 15 - 2 * sign, -start - 68);
      }
      const section = scenery.build(this.shapes, this.material, this.cloud);
      this.root.add(section);
      this.sections.push(section);
    }
    this.update(0, 0);
  }

  update(distance: number, time: number, biome = 0): void {
    this.sea.material.uniforms.biome.value = biome;
    this.sea.material.uniforms.clock.value = time;
    for (let i = 0; i < this.sections.length; i++) {
      const start = (i - 1) * SECTION;
      this.sections[i].visible = !biome && start - distance < 95 && distance - start < SECTION + 24;
    }
  }

  dispose(): void {
    for (const section of this.sections) {
      for (const part of section.children) {
        if (part instanceof THREE.InstancedMesh) part.dispose();
      }
    }
    this.sections.length = 0;
    this.root.clear();
    this.sea.geometry.dispose();
    this.sea.material.dispose();
    this.material.dispose();
    this.cloud.dispose();
    for (const shape of Object.values(this.shapes)) shape.dispose();
  }
}
