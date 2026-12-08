import * as THREE from 'three';

enum BrickState {
  INACTIVE = 0,
  BURST_BOUNCE = 1,
  IDLE_GROUND = 2,
  PUSH_BACK = 3,
  MAGNET_CURVE = 4,
}

interface PooledBrick {
  state: BrickState;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  angVel: THREE.Vector3;
  scale: number;
  bounces: number;
  xpValue: number;
  isGold: boolean;
  timer: number;
  duration: number;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  age: number;
}

const DEFAULT_BRICK_COLORS = [
  0xef4444, // Crimson
  0x2563eb, // Hero Blue
  0xfacc15, // Canary Yellow
  0x22c55e, // Emerald
  0xa855f7, // Electric Purple
  0xf97316, // Bright Orange
];
const GOLD_HEX = 0xffd700;

interface ShockRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
}

interface GroundDecal {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
}

/**
 * Zero-GC 300-Brick InstancedMesh Physical Shatter & Quadratic Bezier Magnet Tornado Pool
 * + Shockwave Blast Rings + Fading Ground Tread/Scorch Decals
 */
export class BrickParticlePool {
  public readonly capacity = 300;
  private _instancedBody: THREE.InstancedMesh;
  private _instancedStud: THREE.InstancedMesh;
  private _bricks: PooledBrick[] = [];
  private _dummy = new THREE.Object3D();
  private _color = new THREE.Color();
  private _scene: THREE.Scene;

  private _rings: ShockRing[] = [];
  private _decals: GroundDecal[] = [];
  private _ringGeo = new THREE.RingGeometry(0.65, 1.0, 24);
  private _decalGeo = new THREE.CircleGeometry(0.55, 14);
  private _activeCount = 0;
  private _rng: () => number;

  constructor(scene: THREE.Scene, rng: () => number = Math.random) {
    this._scene = scene;
    this._rng = rng;
    const brickGeo = new THREE.BoxGeometry(0.42, 0.24, 0.28);
    const studGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.08, 7);
    studGeo.translate(0, 0.14, 0);

    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.15,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });

    this._instancedBody = new THREE.InstancedMesh(brickGeo, mat, this.capacity);
    this._instancedStud = new THREE.InstancedMesh(studGeo, mat, this.capacity);
    this._instancedBody.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._instancedStud.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._instancedBody.frustumCulled = false;
    this._instancedStud.frustumCulled = false;

    this._dummy.position.set(0, -100, 0);
    this._dummy.scale.set(0, 0, 0);
    this._dummy.updateMatrix();

    for (let i = 0; i < this.capacity; i++) {
      this._instancedBody.setMatrixAt(i, this._dummy.matrix);
      this._instancedStud.setMatrixAt(i, this._dummy.matrix);
      this._instancedBody.setColorAt(i, this._color.setHex(0xffffff));
      this._instancedStud.setColorAt(i, this._color.setHex(0xffffff));
      this._bricks.push({
        state: BrickState.INACTIVE,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        angVel: new THREE.Vector3(),
        scale: 1,
        bounces: 0,
        xpValue: 1,
        isGold: false,
        timer: 0,
        duration: 0.28,
        p0: new THREE.Vector3(),
        p1: new THREE.Vector3(),
        age: 0,
      });
    }
    this._instancedBody.instanceMatrix.needsUpdate = true;
    this._instancedStud.instanceMatrix.needsUpdate = true;

    scene.add(this._instancedBody);
    scene.add(this._instancedStud);
  }

  public get activeBrickCount(): number {
    return this._activeCount;
  }

  public spawnBrickExplosion(
    center: THREE.Vector3,
    count = 24,
    isGold = false,
    palette: number[] = DEFAULT_BRICK_COLORS
  ): void {
    let spawned = 0;
    for (let pass = 0; pass < 2 && spawned < count; pass++) {
      for (let i = 0; i < this.capacity && spawned < count; i++) {
        const b = this._bricks[i];
        // Pass 0: pick inactive slots; Pass 1: gracefully recycle oldest idle ground bricks
        const canUse = pass === 0 ? b.state === BrickState.INACTIVE : b.state === BrickState.IDLE_GROUND;
        if (!canUse) continue;

        const angle = this._rng() * Math.PI * 2;
        const horiz = 2.6 + this._rng() * 5.2;
        const up = 6.5 + this._rng() * 7.2;

        b.state = BrickState.BURST_BOUNCE;
        b.pos.set(
          center.x + (this._rng() - 0.5) * 0.6,
          Math.max(0.4, center.y + 0.4),
          center.z + (this._rng() - 0.5) * 0.6
        );
        b.vel.set(Math.cos(angle) * horiz, up, Math.sin(angle) * horiz);
        b.rot.set(this._rng() * 6, this._rng() * 6, this._rng() * 6);
        b.angVel.set((this._rng() - 0.5) * 12, (this._rng() - 0.5) * 12, (this._rng() - 0.5) * 12);
        b.scale = isGold ? 1.15 : 0.85 + this._rng() * 0.4;
        b.bounces = 0;
        b.xpValue = isGold ? 5 : 1;
        b.isGold = isGold;
        b.timer = 0;
        b.age = 0;

        const hex = isGold ? GOLD_HEX : palette[Math.floor(this._rng() * palette.length)];
        this._color.setHex(hex);
        this._instancedBody.setColorAt(i, this._color);
        this._instancedStud.setColorAt(i, this._color);
        spawned++;
      }
    }
    if (this._instancedBody.instanceColor) this._instancedBody.instanceColor.needsUpdate = true;
    if (this._instancedStud.instanceColor) this._instancedStud.instanceColor.needsUpdate = true;
  }

  public spawnShockRing(
    pos: THREE.Vector3,
    colorHex: number,
    startScale = 0.5,
    endScale = 4.2,
    duration = 0.36
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this._ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.14, pos.z);
    mesh.scale.setScalar(startScale);
    this._scene.add(mesh);
    this._rings.push({ mesh, mat, age: 0, maxAge: duration, startScale, endScale });
  }

  public spawnGroundDecal(
    x: number,
    z: number,
    colorHex: number,
    radius = 0.7,
    maxAge = 5.5
  ): void {
    if (this._decals.length > 56) {
      const oldest = this._decals.shift()!;
      this._scene.remove(oldest.mesh);
      oldest.mat.dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this._decalGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.03, z);
    mesh.scale.setScalar(radius);
    this._scene.add(mesh);
    this._decals.push({ mesh, mat, age: 0, maxAge });
  }

  public update(
    dt: number,
    heroPos: THREE.Vector3,
    magnetRadius: number,
    arenaHalfSize: number,
    onAbsorb: (xp: number, isGold: boolean) => void
  ): void {
    const magnetSq = magnetRadius * magnetRadius;
    let active = 0;

    for (let i = 0; i < this.capacity; i++) {
      const b = this._bricks[i];
      if (b.state === BrickState.INACTIVE) continue;

      active++;
      b.age += dt;

      if (b.state === BrickState.BURST_BOUNCE) {
        b.vel.y -= 28.0 * dt;
        b.pos.x += b.vel.x * dt;
        b.pos.y += b.vel.y * dt;
        b.pos.z += b.vel.z * dt;
        // Keep inside diorama table
        const lim = arenaHalfSize - 0.6;
        if (b.pos.x > lim || b.pos.x < -lim) {
          b.pos.x = Math.max(-lim, Math.min(lim, b.pos.x));
          b.vel.x *= -0.5;
        }
        if (b.pos.z > lim || b.pos.z < -lim) {
          b.pos.z = Math.max(-lim, Math.min(lim, b.pos.z));
          b.vel.z *= -0.5;
        }

        b.rot.x += b.angVel.x * dt;
        b.rot.y += b.angVel.y * dt;
        b.rot.z += b.angVel.z * dt;

        if (b.pos.y <= 0.14) {
          b.pos.y = 0.14;
          b.bounces++;
          if (b.bounces >= 2) {
            b.state = BrickState.IDLE_GROUND;
            b.rot.x = 0;
            b.rot.z = 0;
          } else {
            b.vel.y = Math.abs(b.vel.y) * 0.45;
            b.vel.x *= 0.58;
            b.vel.z *= 0.58;
          }
        }
      } else if (b.state === BrickState.IDLE_GROUND) {
        // Gentle gold shimmer bob
        if (b.isGold) {
          b.rot.y += dt * 3.5;
        }
        const dx = b.pos.x - heroPos.x;
        const dz = b.pos.z - heroPos.z;
        if (dx * dx + dz * dz <= magnetSq) {
          // 0.10s outward push-back anticipation!
          b.state = BrickState.PUSH_BACK;
          b.timer = 0;
          const len = Math.sqrt(dx * dx + dz * dz) || 1;
          b.vel.set((dx / len) * 4.5, 3.2, (dz / len) * 4.5);
        } else if (b.age > 26) {
          // Gently expire very old uncollected bricks to keep scene clean
          b.state = BrickState.INACTIVE;
          this._hideInstance(i);
          continue;
        }
      } else if (b.state === BrickState.PUSH_BACK) {
        b.timer += dt;
        b.pos.x += b.vel.x * dt;
        b.pos.y += b.vel.y * dt;
        b.pos.z += b.vel.z * dt;
        b.rot.y += dt * 10;
        if (b.timer >= 0.1) {
          b.state = BrickState.MAGNET_CURVE;
          b.timer = 0;
          b.p0.copy(b.pos);
          // Tornado curve side control point P1
          const sideX = -(heroPos.z - b.p0.z) * 0.45;
          const sideZ = (heroPos.x - b.p0.x) * 0.45;
          b.p1.set(
            (b.p0.x + heroPos.x) * 0.5 + sideX,
            b.p0.y + 2.4,
            (b.p0.z + heroPos.z) * 0.5 + sideZ
          );
          const dist = b.p0.distanceTo(heroPos);
          b.duration = Math.max(0.16, Math.sqrt((2 * dist) / 28.0));
        }
      } else if (b.state === BrickState.MAGNET_CURVE) {
        b.timer += dt;
        const t = Math.min(1.0, b.timer / b.duration);
        const inv = 1.0 - t;
        b.pos.x = inv * inv * b.p0.x + 2 * inv * t * b.p1.x + t * t * heroPos.x;
        b.pos.y = inv * inv * b.p0.y + 2 * inv * t * b.p1.y + t * t * (heroPos.y + 0.7);
        b.pos.z = inv * inv * b.p0.z + 2 * inv * t * b.p1.z + t * t * heroPos.z;
        b.rot.y += dt * 15;
        if (t >= 1.0) {
          b.state = BrickState.INACTIVE;
          this._hideInstance(i);
          onAbsorb(b.xpValue, b.isGold);
          continue;
        }
      }

      this._dummy.position.copy(b.pos);
      this._dummy.rotation.copy(b.rot);
      this._dummy.scale.setScalar(b.scale);
      this._dummy.updateMatrix();
      this._instancedBody.setMatrixAt(i, this._dummy.matrix);
      this._instancedStud.setMatrixAt(i, this._dummy.matrix);
    }

    const prevActive = this._activeCount;
    this._activeCount = active;
    if (active > 0 || prevActive > 0) {
      this._instancedBody.instanceMatrix.needsUpdate = true;
      this._instancedStud.instanceMatrix.needsUpdate = true;
    }

    // Update shock rings
    for (let i = this._rings.length - 1; i >= 0; i--) {
      const r = this._rings[i];
      r.age += dt;
      const t = Math.min(1, r.age / r.maxAge);
      r.mesh.scale.setScalar(r.startScale + (r.endScale - r.startScale) * (1 - (1 - t) * (1 - t)));
      r.mat.opacity = (1 - t) * 0.9;
      if (r.age >= r.maxAge) {
        this._scene.remove(r.mesh);
        r.mat.dispose();
        this._rings.splice(i, 1);
      }
    }

    // Update fading ground decals
    for (let i = this._decals.length - 1; i >= 0; i--) {
      const d = this._decals[i];
      d.age += dt;
      d.mat.opacity = Math.max(0, (1 - d.age / d.maxAge) * 0.34);
      if (d.age >= d.maxAge) {
        this._scene.remove(d.mesh);
        d.mat.dispose();
        this._decals.splice(i, 1);
      }
    }
  }

  /** Pull ALL idle bricks on the map straight into the hero (e.g., on Magnet Pickup or Wave Victory!) */
  public magnetizeAll(heroPos: THREE.Vector3): void {
    for (let i = 0; i < this.capacity; i++) {
      const b = this._bricks[i];
      if (b.state === BrickState.IDLE_GROUND || b.state === BrickState.BURST_BOUNCE) {
        b.state = BrickState.PUSH_BACK;
        b.timer = 0;
        const dx = b.pos.x - heroPos.x;
        const dz = b.pos.z - heroPos.z;
        const len = Math.sqrt(dx * dx + dz * dz) || 1;
        b.vel.set((dx / len) * 4.0, 3.6, (dz / len) * 4.0);
      }
    }
  }

  private _hideInstance(i: number): void {
    this._dummy.position.set(0, -100, 0);
    this._dummy.scale.set(0, 0, 0);
    this._dummy.updateMatrix();
    this._instancedBody.setMatrixAt(i, this._dummy.matrix);
    this._instancedStud.setMatrixAt(i, this._dummy.matrix);
  }

  public dispose(): void {
    this._scene.remove(this._instancedBody);
    this._scene.remove(this._instancedStud);
    this._instancedBody.geometry.dispose();
    this._instancedStud.geometry.dispose();
    (this._instancedBody.material as THREE.Material).dispose();
    this._instancedBody.dispose();
    this._instancedStud.dispose();
    for (const r of this._rings) {
      this._scene.remove(r.mesh);
      r.mat.dispose();
    }
    for (const d of this._decals) {
      this._scene.remove(d.mesh);
      d.mat.dispose();
    }
    this._rings.length = 0;
    this._decals.length = 0;
    this._ringGeo.dispose();
    this._decalGeo.dispose();
  }
}
