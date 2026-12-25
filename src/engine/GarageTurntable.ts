import * as THREE from 'three';
import { PlacedGarageModule, SkinDef } from '../data/types';
import {
  buildHeroTankRig,
  createPlasticMaterial,
  createStuddedBrick,
  disposeObject3D,
  HeroTankRig,
} from './BrickFactory';
import { createStudioEnv, type StudioEnv } from '../rally/StudioEnv';

/**
 * Live 3D Sunlit Holographic Turntable for Home Lobby, 5x5 Garage Builder, and Skin Boutique
 */
export class GarageTurntable {
  private _container: HTMLElement;
  private _renderer: THREE.WebGLRenderer;
  private _scene: THREE.Scene;
  private _camera: THREE.PerspectiveCamera;
  private _pedestal: THREE.Group;
  private _tankRig: HeroTankRig | null = null;
  private _holoRing: THREE.Mesh;
  private _rafId = 0;
  private _disposed = false;
  private _studioEnv: StudioEnv | null = null;
  private _clock = new THREE.Clock();
  private _bounceTimer = 0;
  private _dragYaw = 0.55;
  private _isDragging = false;
  private _lastX = 0;

  constructor(container: HTMLElement) {
    this._container = container;
    this._scene = new THREE.Scene();
    this._scene.background = null; // Transparent so warm workshop backdrop shines through!

    const w = Math.max(260, container.clientWidth || 640);
    const h = Math.max(220, container.clientHeight || 420);
    const aspect = w / h;
    this._camera = new THREE.PerspectiveCamera(34, aspect, 0.1, 100);
    this._applyCameraFraming(aspect);

    this._renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this._renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this._renderer.setSize(w, h);
    this._renderer.shadowMap.enabled = true;
    this._renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this._renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this._renderer.toneMappingExposure = 1.08;
    this._studioEnv = createStudioEnv(this._renderer);
    if (this._studioEnv) this._scene.environment = this._studioEnv.texture;
    container.innerHTML = '';
    container.appendChild(this._renderer.domElement);

    // Bright studio toy-workshop lighting
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0xfde68a, 1.35);
    this._scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 2.4);
    keyLight.position.set(5, 9, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    this._scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimLight.position.set(-6, 4, -5);
    this._scene.add(rimLight);

    // Pedestal rotating group
    this._pedestal = new THREE.Group();
    this._scene.add(this._pedestal);

    // LEGO Workshop Turntable Disc
    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.45, 2.7, 0.34, 32),
      createPlasticMaterial(0xe2e8f0, 'abs')
    );
    baseDisc.position.y = -0.17;
    baseDisc.receiveShadow = true;
    this._pedestal.add(baseDisc);

    // Glowing cyan holo ring
    this._holoRing = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.38, 36),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    this._holoRing.rotation.x = -Math.PI / 2;
    this._holoRing.position.y = 0.02;
    this._pedestal.add(this._holoRing);

    // Decorative loose workshop bricks around the base
    const decoColors = [0xef4444, 0xfacc15, 0x22c55e, 0x3b82f6];
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + 0.4;
      const b = createStuddedBrick(0.45, 0.24, 0.3, createPlasticMaterial(decoColors[i], 'abs'), 2, 1, false);
      b.position.set(Math.cos(a) * 1.95, 0.12, Math.sin(a) * 1.95);
      b.rotation.y = a;
      this._pedestal.add(b);
    }

    // Pointer drag-to-orbit support
    const dom = this._renderer.domElement;
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', (e) => {
      this._isDragging = true;
      this._lastX = e.clientX;
      dom.style.cursor = 'grabbing';
    });
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('resize', this._onResize);

    this._animate();
  }

  private _onPointerMove = (e: PointerEvent) => {
    if (!this._isDragging) return;
    const dx = e.clientX - this._lastX;
    this._lastX = e.clientX;
    this._dragYaw += dx * 0.012;
  };

  private _onPointerUp = () => {
    if (!this._isDragging) return;
    this._isDragging = false;
    this._renderer.domElement.style.cursor = 'grab';
  };

  private _applyCameraFraming(aspect: number): void {
    // Keep entire 3D tank + pedestal + hex shield cleanly framed across wide & narrow sidebars
    const scale = aspect < 1.25 ? 1.25 / Math.max(0.68, aspect) : 1.04;
    this._camera.position.set(0, 4.15 * scale, 7.6 * scale);
    this._camera.lookAt(0, 0.68, 0);
  }

  // A garage refresh replaces the surrounding controls and mount, not the WebGL scene.
  public remount(container: HTMLElement): void {
    this._container = container;
    container.appendChild(this._renderer.domElement);
    this._isDragging = false;
    this._onResize();
  }

  private _onResize = () => {
    if (this._disposed) return;
    const w = Math.max(260, this._container.clientWidth);
    const h = Math.max(220, this._container.clientHeight);
    const aspect = w / h;
    this._camera.aspect = aspect;
    this._applyCameraFraming(aspect);
    this._camera.updateProjectionMatrix();
    this._renderer.setSize(w, h);
  };

  public updateTank(skin: SkinDef, layout: PlacedGarageModule[], triggerSnapBounce = false): void {
    if (this._tankRig) {
      this._pedestal.remove(this._tankRig.root);
      disposeObject3D(this._tankRig.root);
    }
    this._tankRig = buildHeroTankRig(skin, layout, false);
    this._tankRig.hexShield.visible = true;
    (this._tankRig.hexShield.material as THREE.MeshBasicMaterial).opacity = 0.55;
    this._tankRig.root.scale.setScalar(1.08);
    this._pedestal.add(this._tankRig.root);
    if (triggerSnapBounce) {
      this._bounceTimer = 0.26;
    }
  }

  private _animate = () => {
    if (this._disposed) return;
    this._rafId = requestAnimationFrame(this._animate);
    const dt = Math.min(0.05, this._clock.getDelta());
    const t = this._clock.elapsedTime;

    if (!this._isDragging) {
      this._dragYaw += dt * 0.42;
    }
    this._pedestal.rotation.y = this._dragYaw;

    if (this._tankRig) {
      // Gentle turret sweep & hover snap bounce
      this._tankRig.turretPivot.rotation.y = Math.sin(t * 1.1) * 0.35;
      for (const p of this._tankRig.propellers) p.rotation.z += dt * 10;
      for (let i = 0; i < this._tankRig.thrusterFlames.length; i++) {
        this._tankRig.thrusterFlames[i].scale.z = 1.0 + Math.sin(t * 22 + i) * 0.3;
      }

      if (this._bounceTimer > 0) {
        this._bounceTimer = Math.max(0, this._bounceTimer - dt);
        const prog = 1 - this._bounceTimer / 0.26;
        // BackOut drop bounce!
        const dropY = Math.max(0, (1 - prog) * (1 - prog) * 0.85);
        const squash = 1 + Math.sin(prog * Math.PI) * 0.14;
        this._tankRig.root.position.y = dropY;
        this._tankRig.root.scale.set(1.08 * squash, 1.08 / squash, 1.08 * squash);
      } else {
        this._tankRig.root.position.y = Math.sin(t * 2.4) * 0.04;
        this._tankRig.root.scale.setScalar(1.08);
      }
    }

    (this._holoRing.material as THREE.MeshBasicMaterial).opacity = 0.65 + Math.sin(t * 4) * 0.2;
    this._renderer.render(this._scene, this._camera);
  };

  public dispose(): void {
    this._disposed = true;
    cancelAnimationFrame(this._rafId);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('resize', this._onResize);
    this._scene.traverse((obj) => {
      const dl = obj as THREE.DirectionalLight;
      if (dl.isDirectionalLight && dl.shadow?.map) {
        dl.shadow.map.dispose();
      }
    });
    disposeObject3D(this._scene);
    this._studioEnv?.dispose();
    this._studioEnv = null;
    this._tankRig = null;
    this._renderer.dispose();
    this._renderer.forceContextLoss();
    this._renderer.domElement.remove();
  }
}
