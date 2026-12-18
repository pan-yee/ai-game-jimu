import * as T from 'three';
import type { RallyCar } from './RallyCar';
import type { RallyRun } from './RallyRun';
import { roadX, roadYaw } from './Road';

type Fragment = {
  mesh: T.Mesh;
  ownsGeometry: boolean;
  centre: T.Vector3;
  offset: T.Vector3;
  scale: T.Vector3;
  half: T.Vector3;
  velocity: T.Vector3;
  axis: T.Vector3;
  radius: number;
  spin: number;
  age: number;
};

const up = new T.Vector3(0, 1, 0);
const axle = new T.Vector3();
const rotation = new T.Matrix4();
const lifetime = 1.9;

// Each panel is a contiguous range of the non-indexed, painted assembly.
// Reuse its CPU data, but give it its own GPU buffers and culling bounds.
function panelGeometry(source: T.BufferGeometry, start: number, count: number) {
  const part = new T.BufferGeometry();
  for (const key of ['position', 'normal', 'color']) {
    const attribute = source.getAttribute(key);
    const size = attribute.itemSize;
    const array = attribute.array.subarray(start * size, (start + count) * size);
    part.setAttribute(key, new T.BufferAttribute(array, size));
  }
  return part;
}

export class Wreckage {
  readonly root = new T.Group();
  private pieces: Fragment[] = [];
  private course?: number;

  hit(car: RallyCar, run: RallyRun): void {
    // The struck barrier has just been marked used by the swept collision test.
    const wall = run.items.find((i) => i.used && i.kind === 'barrier' && Math.abs(i.d - run.d) < 2);
    const impulse = T.MathUtils.clamp((run.x - (wall?.x ?? run.x)) * 1.8 + run.yaw * 1.4, -3, 3);
    this.course = run.build?.course;
    const tangent = Math.tan(roadYaw(run.d, this.course));
    let i = 0;
    car.lostParts(run, (source, wheel, panel) => {
      const geometry = panel
        ? panelGeometry(source.geometry, panel.start, panel.count)
        : source.geometry;
      const mesh = new T.Mesh(geometry, source.material);
      source.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const box = geometry.boundingBox!;
      const scale = mesh.scale.clone();
      // Rotate each part about its own centre. The wheel hub is off-centre, so
      // use the actual axle instead of the centre of its bounding box.
      const offset = wheel ? new T.Vector3() : box.getCenter(new T.Vector3()).multiply(scale);
      const centre = offset.clone().applyQuaternion(mesh.quaternion).add(mesh.position);
      const half = box.getSize(new T.Vector3()).multiply(scale).multiplyScalar(0.5);
      half.x = Math.abs(half.x);
      const radius = wheel ? 0.47 * scale.y : 0;
      const angle = (++i + run.hits * 3) * 2.4;
      const side = T.MathUtils.clamp(centre.x - car.root.matrixWorld.elements[12], -1, 1);
      const along = centre.z - car.root.matrixWorld.elements[14];
      // The final wheel is centred beneath the chassis. Give it a clear lateral
      // exit instead of letting the airborne floor pan pass through it.
      const lateral = wheel && Math.abs(side) < 0.45 ? Math.sign(impulse || 1) : side;
      // Inherit forward momentum. The contact normal deflects the whole spray,
      // while opposite sides of the chassis still separate from one another.
      const velocity = new T.Vector3(
        impulse + lateral * (wheel ? 4.1 : 3.6) + Math.cos(angle) * (wheel ? 1.1 : 1.85),
        wheel ? 5.9 : 4.5 + 1.55 * Math.sin(angle * 3),
        -run.speed * (wheel ? 0.51 : 0.28) + along * 1.7 + Math.sin(angle),
      );
      velocity.x += tangent * velocity.z;
      const axis = new T.Vector3(Math.cos(angle), 0.6, Math.sin(angle)).normalize();
      const spin = wheel ? -run.speed / radius : 6 + 3.8 * Math.sin(angle * 2);
      this.pieces.push({
        mesh, ownsGeometry: !!panel, centre, offset, scale, half, velocity, axis, radius, spin, age: 0,
      });
      this.root.add(mesh);
    });
  }

  private step(piece: Fragment, dt: number) {
    const { mesh, centre, velocity, half, radius } = piece;
    centre.addScaledVector(velocity, dt);
    centre.y -= 12 * dt * dt;
    velocity.y -= 24 * dt;
    let bottom: number;
    if (radius) {
      // Turn towards the new rolling direction without resetting the tyre's spin.
      axle.set(1, 0, 0).applyQuaternion(mesh.quaternion);
      const yaw = Math.atan2(-velocity.x, -velocity.z) - Math.atan2(-axle.z, axle.x);
      const turn = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      mesh.rotateOnWorldAxis(up, turn * (1 - Math.exp(-dt * 7)));
      mesh.rotateX(piece.spin * dt);
      bottom = radius * Math.sqrt(Math.max(0, 1 - axle.y * axle.y)) + half.x * Math.abs(axle.y);
    } else {
      mesh.rotateOnWorldAxis(piece.axis, dt * piece.spin);
      // Support the tumbling panel on its lowest corner, not its centre.
      const m = rotation.makeRotationFromQuaternion(mesh.quaternion).elements;
      bottom = Math.abs(m[1]) * half.x + Math.abs(m[5]) * half.y + Math.abs(m[9]) * half.z;
    }
    // A piece that clears the curb falls away from the raised road.
    if (centre.y > bottom + 0.025 || Math.abs(centre.x - roadX(-centre.z, this.course)) > 7.05) return;
    centre.y = bottom + 0.025;
    const rebound = velocity.y < -0.95;
    velocity.y = rebound ? -velocity.y * (radius ? 0.52 : 0.33) : Math.max(0, velocity.y);
    const drag = Math.exp(-dt * (radius ? 1.35 : 7)) * (rebound ? 0.83 : 1);
    velocity.x *= drag;
    velocity.z *= drag;
    piece.spin = radius ? -Math.hypot(velocity.x, velocity.z) / radius : piece.spin * drag;
  }

  update(dt: number): void {
    if (!(dt > 0)) return;
    const steps = Math.ceil(dt * 90);
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.age += dt;
      if (p.age >= lifetime) {
        this.remove(i);
        continue;
      }
      for (let k = 0; k < steps; k++) this.step(p, dt / steps);
      const size = Math.min(1, (lifetime - p.age) * 4);
      p.mesh.scale.copy(p.scale).multiplyScalar(size);
      p.mesh.position.copy(p.offset).applyQuaternion(p.mesh.quaternion).multiplyScalar(-size).add(p.centre);
    }
  }

  private remove(index: number) {
    const { mesh, ownsGeometry } = this.pieces[index];
    mesh.removeFromParent();
    if (ownsGeometry) mesh.geometry.dispose();
    this.pieces.splice(index, 1);
  }

  reset(): void {
    while (this.pieces.length) this.remove(this.pieces.length - 1);
  }

  dispose(): void {
    this.reset();
    this.root.removeFromParent();
  }
}
