import * as T from 'three';
import { courses, STOCK } from './Workshop';
import { RallyCar } from './RallyCar';
import { Islands } from './Islands';
import { Track } from './Track';
import { LENGTH, clamp, RallyRun, Part, RunEvent } from './RallyRun';
import { saveManager } from '../systems/SaveManager';

export interface NativeSurface {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  createCanvas: () => HTMLCanvasElement;
  clientWidth: number;
  clientHeight: number;
  pixelRatio: number;
}

function contactShadow(canvas: HTMLCanvasElement) {
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  if (c.createRadialGradient) {
    const pen = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    pen.addColorStop(0, 'rgba(31,24,36,.85)');
    pen.addColorStop(0.52, 'rgba(29,25,40,.62)');
    pen.addColorStop(1, 'rgba(21,22,35,0)');
    c.fillStyle = pen;
    c.fillRect(0, 0, 128, 128);
  } else {
    for (let radius = 64; radius > 8; radius -= 3) {
      c.fillStyle = 'rgba(29,25,40,.08)';
      c.beginPath();
      c.arc(64, 64, radius, 0, 2 * Math.PI);
      c.fill();
    }
  }
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

type Chip = { pos: T.Vector3; v: T.Vector3; color: T.Color; life: number; size: number };
const props = new T.Object3D();
const palette = [0xff5041, 0x23dcf6, 0xffcc0c, 0x50e298, 0xfffbdb];

export class RallyScene {
  private renderer: T.WebGLRenderer;
  private world = new T.Scene();
  private camera = new T.PerspectiveCamera(54, 1, 0.1, 125);
  private view = new T.Vector3();
  private car = new RallyCar();
  private islands = new Islands(LENGTH);
  private track = new Track(0);
  private shadow: ReturnType<typeof contactShadow>;
  private flecks = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 130);
  private chips: Chip[] = [];
  private snap = 0;
  private impact = 0;
  private clock = 0;
  private broken: { mesh: T.Mesh; age: number; side: number; spin: number }[] = [];
  private detached = new T.CylinderGeometry(0.52, 0.52, 0.45, 16);
  private tread = new T.MeshStandardMaterial({ color: 0x142442 });
  private angle = 0;
  private dust = 0;
  private portrait = false;
  private aspect = 1;
  private quality = true;

  get nativeRenderer() {
    return this.renderer;
  }

  constructor(private parent: HTMLElement | NativeSurface) {
    const scene = this.world;
    if ('gl' in parent) {
      this.shadow = contactShadow(parent.createCanvas());
      this.renderer = new T.WebGLRenderer({ canvas: parent.canvas, context: parent.gl });
    } else {
      this.shadow = contactShadow(document.createElement('canvas'));
      this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      this.renderer.domElement.setAttribute('aria-hidden', 'true');
      parent.appendChild(this.renderer.domElement);
    }
    scene.background = new T.Color(0x61cafa);
    scene.fog = new T.Fog(0xbcecff, 32, 84);
    const key = new T.DirectionalLight(0xfff3de, 2.03);
    key.position.set(-6, 10, 5);
    const rim = new T.DirectionalLight(0xeefbff, 1.06);
    rim.position.set(4, 5, -6);
    this.flecks.frustumCulled = false;
    this.flecks.count = 0;
    scene.add(
      new T.HemisphereLight(0xf7fcff, 0xffdcad, 1.53),
      key,
      rim,
      this.islands.root,
      this.track.root,
      this.car.root,
      this.shadow,
      this.flecks,
    );
    this.resize();
    this.preview('wide');
  }
  resize() {
    const w = this.parent.clientWidth || innerWidth,
      h = this.parent.clientHeight || innerHeight;
    this.aspect = this.camera.aspect = w / h;
    this.portrait = w / h < 1.13;
    this.quality = saveManager.profile.settings.highGraphics;
    const parent = this.parent;
    const native = 'gl' in parent;
    const ratio = native ? parent.pixelRatio : window.devicePixelRatio;
    this.renderer.setPixelRatio(Math.min(ratio || 1, this.quality ? 2 : 1.25));
    this.renderer.setSize(w, h, !native);
  }
  preview(part: Part | null) {
    this.car.setPart(part);
  }
  turn(amount: number) {
    this.angle += amount;
  }
  reset() {
    this.chips.length = 0;
    for (const wheel of this.broken) wheel.mesh.removeFromParent();
    this.broken = [];
    this.angle = this.dust = this.snap = this.impact = 0;
    this.car.setPart(null);
    this.car.update(0.45, 0, 0, 0, 0);
  }
  effect(type: RunEvent | 'finish', run: RallyRun) {
    const toss = (colors: number[], n: number, energy: number) => this.burst(run, colors, n, energy);
    if (type === 'hit') {
      toss([0xff3020, 0xfff4be, 0x2d3758], 25, 6);
      this.impact = 0.3;
      if (run.build)
        for (let i = 0; i < (run.hits === 2 ? 2 : 1); i++) {
          const mesh = new T.Mesh(this.detached, this.tread);
          const side = (run.hits + i) % 2 ? 1 : -1;
          mesh.position.set(run.x + side, 0.68, -run.d);
          this.broken.push({ mesh, side, age: 0, spin: Math.random() * 6 });
          this.world.add(mesh);
        }
      if (run.crashed) toss(palette, 75, 7);
    } else if (type === 'smash') {
      this.impact = 0.38;
      toss(palette, 60, 8);
    } else if (type === 'spring' || type === 'wide') {
      if (!run.build || run.route.length === 1) this.car.setPart(type);
      this.snap = 0.45;
      toss([type === 'spring' ? 0xffca00 : 0x149aff, 0xffffff], 23, 5);
    } else if (type === 'finish') toss(palette, 95, 8);
    else if (type === 'land' || type === 'jump') toss([0xffffff, 0xffb000], 15, 3);
    else if (type === 'brick' || type === 'bank') toss([0xffc000, 0xffff88], type === 'bank' ? 12 : 4, 2.1);
    else if (type === 'boost') toss([0x11ffff, 0xffffff], 17, 3);
  }
  private burst(run: RallyRun, colors: number[], count: number, energy: number) {
    for (let j = 0; j < count && this.chips.length < 130; j++) {
      const a = Math.random() * Math.PI * 2;
      const v = energy * (0.4 + 0.6 * Math.random());
      this.chips.push({
        pos: new T.Vector3(run.x + Math.cos(a), run.air + 0.7, -run.d + Math.sin(a)),
        v: new T.Vector3(Math.cos(a) * v, v * (1 + Math.random()), Math.sin(a) * v - run.speed * 0.7),
        color: new T.Color(colors[j % colors.length]),
        life: energy * 0.12 + 0.24,
        size: 0.08 + energy * 0.025,
      });
    }
  }
  private particles(run: RallyRun, dt: number) {
    for (let i = this.broken.length - 1; i >= 0; i--) {
      const w = this.broken[i];
      w.age += dt;
      w.mesh.position.x += w.side * dt * 4.8;
      w.mesh.position.z -= dt * 2.2;
      w.mesh.position.y = 0.54 + Math.abs(Math.sin(w.age * 5)) * (2.9 - w.age * 1.95);
      w.mesh.rotation.set(w.age * 11, w.spin + w.age * 3, Math.PI / 2 + w.age);
      if (w.age > 1.5) {
        w.mesh.removeFromParent();
        this.broken.splice(i, 1);
      }
    }
    if (run.turbine && !run.over) this.burst(run, [0xff5623, 0xffef33], 2, 2);
    if ((run.onSand || run.boost > 0) && !run.over) {
      this.dust += dt;
      if (this.dust > 0.04) {
        this.dust = 0;
        this.burst(run, run.boost ? [0x42ffdf, 0xf9ffff] : [0xfad184, 0xffeeb2], 3, 1.6);
      }
    }
    const mesh = this.flecks;
    mesh.count = 0;
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const p = this.chips[i];
      p.life -= dt;
      p.pos.addScaledVector(p.v, dt);
      p.v.y -= 18 * dt;
      if (p.life <= 0 || p.pos.y < -0.2) {
        this.chips.splice(i, 1);
        continue;
      }
      props.position.copy(p.pos);
      props.rotation.set(i + p.life * 6, p.life * 9, i);
      props.scale.setScalar(p.size * Math.min(1, p.life * 6));
      props.updateMatrix();
      mesh.setMatrixAt(mesh.count, props.matrix);
      mesh.setColorAt(mesh.count++, p.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  render(run: RallyRun, dt: number, lobby: boolean, studio = false) {
    if (this.quality !== saveManager.profile.settings.highGraphics) this.resize();
    this.clock += dt;
    const t = this.clock,
      x = run.x,
      d = run.d,
      y = run.air;
    this.snap = Math.max(0, this.snap - dt);
    this.impact = Math.max(0, this.impact - dt);
    const shake = saveManager.profile.settings.screenShake ? this.impact : 0;
    const kick = Math.sin(Math.PI * (this.snap / 0.45));
    const car = this.car.root;
    const cam = this.camera;
    if (this.track.course !== run.build?.course) {
      this.track.root.removeFromParent();
      this.track.dispose();
      this.track = new Track(run.build?.course);
      this.world.add(this.track.root);
    }
    const world = courses[run.build?.course ?? 0];
    (this.world.background as T.Color).setHex(world.sky);

    this.world.fog!.color.setHex(world === courses[0] ? 0xbcecff : world.sky);
    this.car.configure(run.build?.design ?? STOCK);
    this.car.sync(run, lobby);
    this.track.update(run, t, lobby);
    this.islands.update(d, t, run.build?.course);
    this.particles(run, dt);
    this.car.update(dt, run.over ? 0 : run.speed, run.yaw, y, t);
    car.position.set(x, lobby ? 0.47 : y + 0.045, -d);
    car.rotation.set(
      y > 0 ? (27.5 - run.offset) * 0.039 : 0,
      lobby ? this.angle + 0.18 * Math.sin(t * 0.56) : -run.yaw * 0.32,
      kick * 0.04,
    );
    this.shadow.position.set(x, lobby ? 0.495 : 0.09, -d);
    this.shadow.scale.set(4.35 + y * 0.2, 5.45, 1);
    this.shadow.material.opacity = y > 0.4 ? 0 : 0.86;
    if (lobby) {
      cam.fov = this.portrait ? clamp(40 / this.aspect, 55, 78) : clamp(69 / this.aspect, 40, 58);
      const r = this.portrait ? (studio ? 7.95 : 7.42) : 6.78;
      cam.position.set(-r * 0.61, 3.9 + Math.sin(t * 0.66) * 0.09, -r * 0.79);
      this.view.set(0, this.portrait ? 1.69 : 1.28, 0);
      cam.clearViewOffset();
      if (this.portrait && studio) {
        cam.setViewOffset(cam.aspect, 1, 0, 0.245, cam.aspect, 1);
      } else if (!this.portrait) {
        const a = cam.aspect;
        cam.setViewOffset(a, 1, -a * 0.185, 0, a, 1);
      }
    } else {
      if (cam.view?.enabled) cam.clearViewOffset();
      cam.fov =
        (this.portrait ? clamp(40 / this.aspect, 55, 70) : 49) +
        (run.boost ? Math.min(1, run.boost * 3) * 4 : 0) -
        kick * 2.6;
      const depth = this.portrait ? clamp(5.75 / this.aspect, 9.25, 13.1) : 9.75;
      const height = (this.portrait ? 7.2 : 5.9) + y * 0.43;
      cam.position.set(
        x * (this.portrait && run.wings ? 0.82 : 0.68) + Math.sin(t * 74) * shake,
        height + Math.sin(t * 54) * shake,
        -d + depth,
      );
      // Keep the horizon stable. Moving the aim point independently lets the car
      // lift off the surface without bringing the whole bridge up with it.
      const pitch = Math.atan2(height - y * 0.42 - 1, depth) - T.MathUtils.degToRad(cam.fov) * 0.16;
      this.view.set(
        x * (this.portrait && run.wings ? 0.58 : 0.38),
        height - Math.tan(pitch) * (depth + 9),
        -d - 9,
      );
    }
    cam.updateProjectionMatrix();
    cam.lookAt(this.view);
    this.renderer.render(this.world, this.camera);
  }
  dispose() {
    this.detached.dispose();
    this.tread.dispose();
    this.car.dispose();
    this.track.dispose();
    this.islands.dispose();
    this.shadow.material.map?.dispose();
    this.shadow.material.dispose();
    this.shadow.geometry.dispose();
    this.flecks.dispose();
    this.flecks.geometry.dispose();
    this.flecks.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    if (!('gl' in this.parent)) this.renderer.domElement.remove();
  }
}
