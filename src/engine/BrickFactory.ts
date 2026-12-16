import * as THREE from 'three';
import {
  BossBlueprint,
  ChapterThemeId,
  EnemyArchetype,
  PlacedGarageModule,
  SkinDef,
} from '../data/types';
import { GARAGE_MODULES } from '../data/catalog';

// Shared geometry cache to minimize draw overhead and memory
const sharedBoxGeo = new THREE.BoxGeometry(1, 1, 1);
sharedBoxGeo.userData.shared = true;
const sharedStudGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10);
sharedStudGeo.userData.shared = true;
const sharedWheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12);
sharedWheelGeo.rotateZ(Math.PI / 2);
sharedWheelGeo.userData.shared = true;
const sharedBarrelGeo = new THREE.CylinderGeometry(0.11, 0.12, 1.15, 10);
sharedBarrelGeo.rotateX(Math.PI / 2);
sharedBarrelGeo.userData.shared = true;
const sharedConeGeo = new THREE.ConeGeometry(0.18, 0.65, 8);
sharedConeGeo.rotateX(-Math.PI / 2);
sharedConeGeo.userData.shared = true;

/** Safely dispose all non-shared GPU geometries, materials, and textures in a Three.js subtree */
export function disposeObject3D(root: THREE.Object3D | null | undefined): void {
  if (!root) return;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.shared) {
      mesh.geometry.dispose();
    }
    const matOrArr = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (matOrArr) {
      const mats = Array.isArray(matOrArr) ? matOrArr : [matOrArr];
      for (const m of mats) {
        if (!m || m.userData?.shared) continue;
        const anyMat = m as unknown as Record<string, unknown>;
        for (const key of ['map', 'roughnessMap', 'metalnessMap', 'normalMap', 'emissiveMap', 'alphaMap']) {
          const tex = anyMat[key] as THREE.Texture | undefined;
          if (tex && !tex.userData?.shared) {
            tex.dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

let cachedHexTexture: THREE.CanvasTexture | null = null;
const baseplateTextureCache = new Map<ChapterThemeId, THREE.CanvasTexture>();

export function createHexShieldTexture(canvas?: () => HTMLCanvasElement): THREE.CanvasTexture {
  if (cachedHexTexture) return cachedHexTexture;
  const c = canvas ? canvas() : document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Rich cyan honeycomb fill that stays razor-crisp on BOTH bright sunlit toyroom & dark volcano arenas
  const grad = ctx.createRadialGradient?.(128, 128, 16, 128, 128, 134) ?? ctx.createLinearGradient(0,0,0,256);
  grad.addColorStop(0, 'rgba(6, 182, 212, 0.24)');
  grad.addColorStop(0.65, 'rgba(14, 165, 233, 0.44)');
  grad.addColorStop(1, 'rgba(56, 189, 248, 0.88)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp honeycomb hexagon pattern with subtle dark-cyan contrast stroke
  ctx.strokeStyle = 'rgba(224, 247, 255, 0.92)';
  ctx.lineWidth = 2.6;
  const r = 18;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let row = -1; row < 12; row++) {
    for (let col = -1; col < 12; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = cx + r * Math.cos(a);
        const py = cy + r * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Luminous outer border frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 248);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.userData.shared = true;
  cachedHexTexture = tex;
  return tex;
}

export function createBaseplateTexture(theme: ChapterThemeId, canvas?: () => HTMLCanvasElement): THREE.CanvasTexture {
  const existing = baseplateTextureCache.get(theme);
  if (existing) return existing;

  const size = 256;
  const c = canvas ? canvas() : document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const palette: Record<
    ChapterThemeId,
    { bg: string; tileAlt: string; seam: string; studTop: string; studShadow: string; accent: string }
  > = {
    toyroom: {
      bg: '#f5e6c4',
      tileAlt: '#efe0b8',
      seam: '#d8c599',
      studTop: '#fff7e0',
      studShadow: '#ccb686',
      accent: '#38bdf8',
    },
    desert: {
      bg: '#e5be7e',
      tileAlt: '#dcaf6b',
      seam: '#b98b49',
      studTop: '#f5d7a3',
      studShadow: '#a87a3b',
      accent: '#d97706',
    },
    volcano: {
      bg: '#2b2d36',
      tileAlt: '#24262e',
      seam: '#181a20',
      studTop: '#404452',
      studShadow: '#121318',
      accent: '#f97316',
    },
    space: {
      bg: '#14203d',
      tileAlt: '#101a33',
      seam: '#1e3a5f',
      studTop: '#243b6b',
      studShadow: '#0a1022',
      accent: '#22d3ee',
    },
    atlantis: {
      bg: '#7fd1d8',
      tileAlt: '#6bc4cf',
      seam: '#4aa8b8',
      studTop: '#b0ebef',
      studShadow: '#3f95a5',
      accent: '#fde047',
    },
    dino: {
      bg: '#658c4d',
      tileAlt: '#5a7f43',
      seam: '#426130',
      studTop: '#80ad63',
      studShadow: '#385428',
      accent: '#f59e0b',
    },
  };

  const p = palette[theme];
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle checkerboard tile blocks (2x2 big baseplate tiles)
  ctx.fillStyle = p.tileAlt;
  ctx.fillRect(0, 0, size / 2, size / 2);
  ctx.fillRect(size / 2, size / 2, size / 2, size / 2);

  // Tile border seams (subtle matte recess for 70/25/5 calm ground hierarchy)
  ctx.strokeStyle = p.seam;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();
  ctx.globalAlpha = 1.0;

  // 8x8 embossed LEGO studs per tile
  const step = size / 8;
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 8; gy++) {
      const cx = (gx + 0.5) * step;
      const cy = (gy + 0.5) * step;
      const r = step * 0.29;
      // Drop shadow
      ctx.fillStyle = p.studShadow;
      ctx.beginPath();
      ctx.arc(cx + 2, cy + 2.4, r, 0, Math.PI * 2);
      ctx.fill();
      // Main stud body
      ctx.fillStyle = p.studTop;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      // Glossy top-left highlight crescent
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(cx - r * 0.25, cy - r * 0.25, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Space theme star accents / Volcano ember specks
  if (theme === 'space') {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
    ctx.fillRect(28, 92, 4, 4);
    ctx.fillRect(190, 44, 5, 5);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.7)';
    ctx.fillRect(140, 198, 4, 4);
  } else if (theme === 'volcano') {
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  baseplateTextureCache.set(theme, tex);
  return tex;
}

export function createPlasticMaterial(
  color: number,
  style: SkinDef['materialStyle'] = 'abs',
  emissive = 0x000000,
  emissiveIntensity = 0
): THREE.MeshPhysicalMaterial {
  if (style === 'crystal') {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.74,
      emissive: emissive || 0x38bdf8,
      emissiveIntensity: emissiveIntensity || 0.22,
    });
  }
  if (style === 'gold') {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.14,
      metalness: 0.9,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      emissive,
      emissiveIntensity,
    });
  }
  if (style === 'cyber') {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.2,
      metalness: 0.45,
      clearcoat: 0.7,
      emissive: emissive || (color === 0x181826 ? 0x06b6d4 : color),
      emissiveIntensity: emissiveIntensity || (color === 0x181826 ? 0.12 : 0.6),
    });
  }
  if (style === 'jelly') {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.84,
      emissive: emissive || color,
      emissiveIntensity: emissiveIntensity || 0.16,
    });
  }
  // Calibrated ABS Toy Brick (clean satin-gloss plastic without noisy wet glare)
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.34,
    metalness: 0.05,
    clearcoat: 0.48,
    clearcoatRoughness: 0.24,
    emissive,
    emissiveIntensity,
  });
}

/** Build a studded LEGO brick group with crisp cylindrical top studs */
export function createStuddedBrick(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  studsX = 2,
  studsZ = 2,
  castShadow = true
): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(sharedBoxGeo, mat);
  body.scale.set(w, h, d);
  body.castShadow = castShadow;
  body.receiveShadow = true;
  group.add(body);

  if (studsX > 0 && studsZ > 0) {
    const stepX = w / studsX;
    const stepZ = d / studsZ;
    const studScale = Math.min(1.0, Math.min(stepX, stepZ) * 1.45);
    for (let ix = 0; ix < studsX; ix++) {
      for (let iz = 0; iz < studsZ; iz++) {
        const stud = new THREE.Mesh(sharedStudGeo, mat);
        stud.position.set(
          (ix + 0.5) * stepX - w * 0.5,
          h * 0.5 + 0.055,
          (iz + 0.5) * stepZ - d * 0.5
        );
        stud.scale.set(studScale, 1, studScale);
        stud.castShadow = false;
        stud.receiveShadow = true;
        group.add(stud);
      }
    }
  }
  return group;
}

export interface HeroTankRig {
  root: THREE.Group;
  chassisTilt: THREE.Group;
  turretPivot: THREE.Group;
  barrelGroup: THREE.Group;
  hexShield: THREE.Mesh;
  thunderDome: THREE.Mesh;
  thrusterFlames: THREE.Mesh[];
  propellers: THREE.Group[];
  armorPlateVisuals: {
    front: THREE.Object3D[];
    left: THREE.Object3D[];
    right: THREE.Object3D[];
    rear: THREE.Object3D[];
  };
  evolutionPods: THREE.Object3D[];
  droneNodes: THREE.Group[];
  flashMaterials: THREE.MeshPhysicalMaterial[];
}

export function buildHeroTankRig(
  skin: SkinDef,
  garageLayout: PlacedGarageModule[],
  isP2 = false
): HeroTankRig {
  const root = new THREE.Group();
  const chassisTilt = new THREE.Group();
  root.add(chassisTilt);

  const primary = isP2 ? 0xdc2626 : skin.primaryColor;
  const secondary = isP2 ? 0xf8fafc : skin.secondaryColor;
  const accent = isP2 ? 0xfacc15 : skin.accentColor;
  const style = isP2 ? 'abs' : skin.materialStyle;

  const primaryMat = createPlasticMaterial(primary, style);
  const secondaryMat = createPlasticMaterial(secondary, style);
  const accentMat = createPlasticMaterial(accent, style);
  const darkTrackMat = createPlasticMaterial(0x1f2937, 'abs');
  const gunMetalMat = createPlasticMaterial(0x94a3b8, style === 'gold' ? 'gold' : 'abs');
  const flashMaterials = [primaryMat, secondaryMat, accentMat];

  // Left & right chunky LEGO treads with 4 wheels each
  for (const side of [-1, 1]) {
    const tread = createStuddedBrick(0.42, 0.42, 2.15, darkTrackMat, 1, 5);
    tread.position.set(side * 0.92, 0.28, 0);
    chassisTilt.add(tread);

    // Side white/accent studded armor skirt (iconic from img_00.jpg)
    const skirt = createStuddedBrick(0.18, 0.34, 1.85, accentMat, 1, 4);
    skirt.position.set(side * 1.12, 0.48, 0);
    chassisTilt.add(skirt);

    for (let w = 0; w < 4; w++) {
      const wheel = new THREE.Mesh(sharedWheelGeo, gunMetalMat);
      wheel.position.set(side * 1.02, 0.24, -0.72 + w * 0.48);
      chassisTilt.add(wheel);
    }
  }

  // Main studded lower hull
  const hull = createStuddedBrick(1.72, 0.44, 2.0, primaryMat, 4, 5);
  hull.position.set(0, 0.5, 0);
  chassisTilt.add(hull);

  // Front sloped bumper (yellow/secondary accent like img_00.jpg)
  const frontBumper = createStuddedBrick(1.56, 0.28, 0.48, secondaryMat, 4, 1);
  frontBumper.position.set(0, 0.46, 1.12);
  chassisTilt.add(frontBumper);

  // Glowing front headlights
  const lightMat = createPlasticMaterial(0x38bdf8, 'abs', 0x38bdf8, 1.4);
  for (const sx of [-0.52, 0.52]) {
    const lamp = new THREE.Mesh(sharedBoxGeo, lightMat);
    lamp.scale.set(0.24, 0.16, 0.12);
    lamp.position.set(sx, 0.56, 1.36);
    chassisTilt.add(lamp);
  }

  // Dual rear thruster nozzles + dynamic flames
  const thrusterFlames: THREE.Mesh[] = [];
  const flameColors = [0x38bdf8, 0xf97316];
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -0.44 : 0.44;
    const nozzle = new THREE.Mesh(sharedWheelGeo, darkTrackMat);
    nozzle.rotation.set(Math.PI / 2, 0, 0);
    nozzle.scale.set(0.85, 1.4, 0.85);
    nozzle.position.set(sx, 0.52, -1.08);
    chassisTilt.add(nozzle);

    const fMat = new THREE.MeshBasicMaterial({
      color: flameColors[i],
      transparent: true,
      opacity: 0.9,
    });
    const flame = new THREE.Mesh(sharedConeGeo, fMat);
    flame.position.set(sx, 0.52, -1.48);
    flame.scale.set(1.1, 1.1, 1.4);
    chassisTilt.add(flame);
    thrusterFlames.push(flame);
  }

  // Special season chassis cosmetics (S1 Atlantis Propellers / S2 Dino Crest)
  const propellers: THREE.Group[] = [];
  if (!isP2 && skin.chassisVariant === 'atlantis') {
    const goldPropMat = createPlasticMaterial(0xfacc15, 'gold');
    for (const sx of [-0.62, 0.62]) {
      const prop = new THREE.Group();
      prop.position.set(sx, 0.56, -1.16);
      const blade1 = new THREE.Mesh(sharedBoxGeo, goldPropMat);
      blade1.scale.set(0.46, 0.1, 0.06);
      const blade2 = new THREE.Mesh(sharedBoxGeo, goldPropMat);
      blade2.scale.set(0.1, 0.46, 0.06);
      prop.add(blade1, blade2);
      chassisTilt.add(prop);
      propellers.push(prop);
    }
  } else if (!isP2 && skin.chassisVariant === 'dino') {
    // Triceratops armored frill & twin glowing amber horns
    const frill = createStuddedBrick(1.85, 0.65, 0.24, primaryMat, 4, 1);
    frill.position.set(0, 0.82, 1.05);
    frill.rotation.x = 0.3;
    chassisTilt.add(frill);
    const hornMat = createPlasticMaterial(0xf59e0b, 'jelly', 0xf59e0b, 0.9);
    for (const sx of [-0.55, 0.55]) {
      const horn = new THREE.Mesh(sharedConeGeo, hornMat);
      horn.rotation.x = Math.PI / 2;
      horn.scale.set(0.85, 0.85, 1.35);
      horn.position.set(sx, 0.95, 1.48);
      chassisTilt.add(horn);
    }
  }

  // Visualize directional Garage Armor Plates & Utility Modules mounted on the 5x5 hull!
  const armorPlateVisuals: HeroTankRig['armorPlateVisuals'] = {
    front: [],
    left: [],
    right: [],
    rear: [],
  };
  for (const placed of garageLayout) {
    const def = GARAGE_MODULES[placed.moduleId];
    if (!def) continue;
    const cx = (placed.gx + def.gridW * 0.5 - 2.5) * 0.36;
    const cz = (2.5 - (placed.gz + def.gridH * 0.5)) * 0.38;
    if (def.category === 'armor') {
      const aMat = createPlasticMaterial(accent, style);
      const plate = createStuddedBrick(def.gridW * 0.35, 0.26, def.gridH * 0.35, aMat, def.gridW, def.gridH);
      plate.position.set(cx, 0.8, cz);
      chassisTilt.add(plate);
      const gcz = placed.gz + def.gridH * 0.5;
      const gcx = placed.gx + def.gridW * 0.5;
      if (gcz <= 1.6) armorPlateVisuals.front.push(plate);
      else if (gcz >= 3.4) armorPlateVisuals.rear.push(plate);
      else if (gcx <= 2.5) armorPlateVisuals.left.push(plate);
      else armorPlateVisuals.right.push(plate);
    } else if (def.category === 'utility') {
      const uMat = createPlasticMaterial(def.color, 'abs', def.color, 0.25);
      const mod = createStuddedBrick(0.32, 0.28, 0.32, uMat, 1, 1);
      mod.position.set(cx, 0.82, cz);
      chassisTilt.add(mod);
    }
  }

  // Independent 360° Turret Pivot
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 0.88, -0.05);
  chassisTilt.add(turretPivot);

  const turretHead = createStuddedBrick(1.22, 0.58, 1.32, primaryMat, 3, 3);
  turretHead.position.set(0, 0.28, 0);
  turretPivot.add(turretHead);

  // Iconic bright yellow cheek armor plates on turret (matching img_00.jpg)
  for (const sx of [-0.66, 0.66]) {
    const cheek = createStuddedBrick(0.24, 0.42, 0.85, secondaryMat, 1, 2);
    cheek.position.set(sx, 0.26, 0.08);
    turretPivot.add(cheek);
  }
  const topHatch = createStuddedBrick(0.7, 0.16, 0.72, secondaryMat, 2, 2);
  topHatch.position.set(0, 0.62, -0.1);
  turretPivot.add(topHatch);

  // Recoiling Twin Barrels
  const barrelGroup = new THREE.Group();
  barrelGroup.position.set(0, 0.34, 0.65);
  turretPivot.add(barrelGroup);

  for (const sx of [-0.26, 0.26]) {
    const barrel = new THREE.Mesh(sharedBarrelGeo, gunMetalMat);
    barrel.position.set(sx, 0, 0.55);
    barrel.castShadow = true;
    barrelGroup.add(barrel);

    // Glowing plasma muzzle collar
    const tipMat = createPlasticMaterial(skin.shieldColor, 'abs', skin.shieldColor, 1.2);
    const tip = new THREE.Mesh(sharedBoxGeo, tipMat);
    tip.scale.set(0.24, 0.24, 0.18);
    tip.position.set(sx, 0, 1.12);
    barrelGroup.add(tip);
  }

  // Visual Evolution Shoulder Pods (T2 -> T3 -> T4 unlocked as hero levels up!)
  const evolutionPods: THREE.Object3D[] = [];
  for (const sx of [-0.92, 0.92]) {
    const pod = createStuddedBrick(0.42, 0.42, 0.72, secondaryMat, 1, 2);
    pod.position.set(sx, 0.55, -0.2);
    pod.visible = false;
    turretPivot.add(pod);
    evolutionPods.push(pod);
  }
  // T4 Golden Crown Radar Pod
  const crownPod = createStuddedBrick(0.86, 0.32, 0.62, createPlasticMaterial(0xfacc15, 'gold'), 2, 2);
  crownPod.position.set(0, 0.88, -0.22);
  crownPod.visible = false;
  turretPivot.add(crownPod);
  evolutionPods.push(crownPod);

  // Curved Front Hexagonal Honeycomb Energy Shield (matching img_00.jpg — crisp NormalBlending over sunlit floors!)
  const shieldGeo = new THREE.CylinderGeometry(1.95, 1.95, 1.65, 20, 1, true, -Math.PI * 0.38, Math.PI * 0.76);
  const shieldMat = new THREE.MeshBasicMaterial({
    map: createHexShieldTexture(),
    color: skin.shieldColor,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const hexShield = new THREE.Mesh(shieldGeo, shieldMat);
  hexShield.position.set(0, 0.92, 0.35);
  hexShield.visible = false;
  turretPivot.add(hexShield);

  // 360° Spherical Thunder Dome (for Evolved Hex Shield!)
  const domeGeo = new THREE.SphereGeometry(2.35, 20, 14);
  const domeMat = new THREE.MeshBasicMaterial({
    map: createHexShieldTexture(),
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const thunderDome = new THREE.Mesh(domeGeo, domeMat);
  thunderDome.position.set(0, 0.9, 0);
  thunderDome.visible = false;
  root.add(thunderDome);

  // Pre-build 4 orbiting Attack Drone meshes (revealed dynamically by drone weapon level)
  const droneNodes: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const dg = new THREE.Group();
    const dBody = createStuddedBrick(0.45, 0.24, 0.45, secondaryMat, 2, 2, false);
    const dEye = new THREE.Mesh(sharedBoxGeo, lightMat);
    dEye.scale.set(0.2, 0.14, 0.15);
    dEye.position.set(0, 0, 0.25);
    dg.add(dBody, dEye);
    dg.visible = false;
    root.add(dg);
    droneNodes.push(dg);
  }

  return {
    root,
    chassisTilt,
    turretPivot,
    barrelGroup,
    hexShield,
    thunderDome,
    thrusterFlames,
    propellers,
    armorPlateVisuals,
    evolutionPods,
    droneNodes,
    flashMaterials,
  };
}

export interface EnemyMeshRig {
  root: THREE.Group;
  turret: THREE.Group;
  flashMaterials: THREE.MeshPhysicalMaterial[];
}

export function buildEnemyTankRig(archetype: EnemyArchetype): EnemyMeshRig {
  const root = new THREE.Group();
  const cfg: Record<
    EnemyArchetype,
    { body: number; accent: number; scale: number; twin: boolean; shieldFront?: boolean }
  > = {
    scout_red: { body: 0xef4444, accent: 0xfef08a, scale: 0.85, twin: false },
    striker_purple: { body: 0xa855f7, accent: 0x38bdf8, scale: 0.92, twin: true },
    heavy_orange: { body: 0xf97316, accent: 0x334155, scale: 1.15, twin: true, shieldFront: true },
    flanker_green: { body: 0x22c55e, accent: 0xef4444, scale: 0.82, twin: false },
    bomber_yellow: { body: 0xfacc15, accent: 0xdc2626, scale: 0.88, twin: false },
    elite_gold: { body: 0xf59e0b, accent: 0xffffff, scale: 1.28, twin: true, shieldFront: true },
    shark_cruiser: { body: 0xb91c1c, accent: 0x06b6d4, scale: 1.0, twin: true },
    dino_raptor: { body: 0x7e22ce, accent: 0x4ade80, scale: 0.95, twin: false },
  };
  const c = cfg[archetype];
  const bodyMat = createPlasticMaterial(c.body, archetype === 'elite_gold' ? 'gold' : 'abs');
  const accentMat = createPlasticMaterial(c.accent, 'abs');
  const trackMat = createPlasticMaterial(0x18181b, 'abs');
  const gunMat = createPlasticMaterial(0x94a3b8, 'abs');

  for (const sx of [-0.72, 0.72]) {
    const tr = createStuddedBrick(0.32, 0.34, 1.6, trackMat, 1, 4);
    tr.position.set(sx, 0.22, 0);
    root.add(tr);
  }

  const hull = createStuddedBrick(1.36, 0.4, 1.56, bodyMat, 3, 3);
  hull.position.set(0, 0.42, 0);
  root.add(hull);

  if (c.shieldFront) {
    const plow = createStuddedBrick(1.52, 0.48, 0.28, accentMat, 3, 1);
    plow.position.set(0, 0.48, 0.92);
    root.add(plow);
  }

  if (archetype === 'bomber_yellow') {
    const bombCore = createStuddedBrick(0.75, 0.6, 0.75, createPlasticMaterial(0xef4444, 'abs', 0xef4444, 0.75), 2, 2);
    bombCore.position.set(0, 0.85, 0);
    root.add(bombCore);
  }

  const turret = new THREE.Group();
  turret.position.set(0, 0.76, 0);
  root.add(turret);

  const head = createStuddedBrick(0.95, 0.46, 0.95, bodyMat, 2, 2);
  head.position.set(0, 0.2, 0);
  turret.add(head);

  const stripe = createStuddedBrick(0.6, 0.16, 0.6, accentMat, 2, 2);
  stripe.position.set(0, 0.48, 0);
  turret.add(stripe);

  if (c.twin) {
    for (const sx of [-0.2, 0.2]) {
      const b = new THREE.Mesh(sharedBarrelGeo, gunMat);
      b.scale.set(0.82, 0.82, 0.82);
      b.position.set(sx, 0.24, 0.76);
      turret.add(b);
    }
  } else {
    const b = new THREE.Mesh(sharedBarrelGeo, gunMat);
    b.scale.set(0.9, 0.9, 0.86);
    b.position.set(0, 0.24, 0.76);
    turret.add(b);
  }

  root.scale.setScalar(c.scale);
  return { root, turret, flashMaterials: [bodyMat, accentMat] };
}

export interface BossRig {
  root: THREE.Group;
  coreMesh: THREE.Object3D;
  coreMat: THREE.MeshPhysicalMaterial;
  invulnShieldMesh: THREE.Mesh | null;
  partMeshes: Array<{
    group: THREE.Group;
    flashMat: THREE.MeshPhysicalMaterial;
  }>;
  flashMaterials: THREE.MeshPhysicalMaterial[];
}

export function buildBossRig(bp: BossBlueprint): BossRig {
  const root = new THREE.Group();
  const bodyMat = createPlasticMaterial(bp.bodyColor, bp.style === 'frost_dragon' ? 'crystal' : 'abs');
  const accentMat = createPlasticMaterial(bp.accentColor, 'abs');
  const coreMat = createPlasticMaterial(bp.glowColor, 'abs', bp.glowColor, 1.35);
  const trackMat = createPlasticMaterial(0x18181b, 'abs');

  // Heavy lower chassis / base
  if (bp.style !== 'mothership') {
    for (const sx of [-1.45, 1.45]) {
      const track = createStuddedBrick(0.65, 0.7, 3.2, trackMat, 2, 6);
      track.position.set(sx, 0.42, 0);
      root.add(track);
    }
  }

  // Main fortified superstructure
  const bodyHeight = bp.style === 'lava_spider' || bp.style === 'mothership' ? 2.4 : 1.75;
  const bodyY = bp.style === 'lava_spider' || bp.style === 'mothership' ? 2.1 : 1.35;
  const mainBody = createStuddedBrick(2.6, bodyHeight, 2.7, bodyMat, 4, 4);
  mainBody.position.set(0, bodyY, 0);
  root.add(mainBody);

  // Upper turret / crown
  const crown = createStuddedBrick(1.9, 0.85, 1.9, accentMat, 3, 3);
  crown.position.set(0, bodyY + bodyHeight * 0.5 + 0.45, -0.15);
  root.add(crown);

  // Twin giant cannons
  const cannonMat = createPlasticMaterial(0x94a3b8, 'abs');
  for (const sx of [-0.46, 0.46]) {
    const barrel = new THREE.Mesh(sharedBarrelGeo, cannonMat);
    barrel.scale.set(1.9, 1.9, 1.7);
    barrel.position.set(sx, bodyY + bodyHeight * 0.45, 1.85);
    root.add(barrel);
  }

  // Glowing Weakpoint Energy Core (pulsates brightly when exposed/paralyzed!)
  const coreMesh = createStuddedBrick(1.25, 1.25, 0.65, coreMat, 2, 2);
  coreMesh.position.set(0, bodyY, 1.35);
  root.add(coreMesh);

  // Violet Invulnerable Dome for Mothership Boss
  let invulnShieldMesh: THREE.Mesh | null = null;
  if (bp.style === 'mothership') {
    const sGeo = new THREE.SphereGeometry(3.4, 24, 16);
    const sMat = new THREE.MeshBasicMaterial({
      map: createHexShieldTexture(),
      color: 0xc084fc,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    invulnShieldMesh = new THREE.Mesh(sGeo, sMat);
    invulnShieldMesh.position.set(0, 2.0, 0);
    root.add(invulnShieldMesh);
  }

  // Build each independent destructible part sub-assembly!
  const partMeshes: BossRig['partMeshes'] = [];
  for (const part of bp.parts) {
    const pMat = createPlasticMaterial(
      part.color,
      bp.style === 'frost_dragon' ? 'crystal' : 'abs',
      part.role === 'shield_turret' ? bp.glowColor : 0x000000,
      part.role === 'shield_turret' ? 0.55 : 0
    );
    const pAccMat = createPlasticMaterial(part.accentColor, 'abs');
    const pg = new THREE.Group();
    pg.position.set(part.offset[0], part.offset[1], part.offset[2]);

    const mainPart = createStuddedBrick(
      part.size[0],
      part.size[1],
      part.size[2],
      pMat,
      Math.max(1, Math.round(part.size[0] * 1.4)),
      Math.max(1, Math.round(part.size[2] * 1.4))
    );
    pg.add(mainPart);

    // Extra visual detail per role (spikes on plow, barrels on sub-weapons, glowing top on turrets)
    if (part.role === 'armor_plow') {
      for (let i = -2; i <= 2; i++) {
        const spike = new THREE.Mesh(sharedConeGeo, pAccMat);
        spike.rotation.x = Math.PI / 2;
        spike.scale.set(0.9, 0.9, 0.8);
        spike.position.set(i * 0.62, -0.1, part.size[2] * 0.62);
        pg.add(spike);
      }
    } else if (part.role === 'sub_weapon' || part.role === 'shield_turret') {
      const miniBarrel = new THREE.Mesh(sharedBarrelGeo, pAccMat);
      miniBarrel.scale.set(0.95, 0.95, 0.85);
      miniBarrel.position.set(0, 0.1, part.size[2] * 0.6);
      pg.add(miniBarrel);
    }

    root.add(pg);
    partMeshes.push({ group: pg, flashMat: pMat });
  }

  root.scale.setScalar(bp.scale * 0.78);
  return {
    root,
    coreMesh,
    coreMat,
    invulnShieldMesh,
    partMeshes,
    flashMaterials: [bodyMat, accentMat, coreMat],
  };
}

export interface BiomeVisualRefs {
  group: THREE.Group;
  skyColor: number;
  fogColor: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  toyTrainGroup?: THREE.Group;
  ambientFloaters: THREE.Object3D[];
}

/** Build the sunlit LEGO diorama arena table + colorful border + outer backdrop props */
export function buildBiomeArena(
  theme: ChapterThemeId,
  halfSize: number,
  hasToyTrain = false
): BiomeVisualRefs {
  const group = new THREE.Group();
  const ambientFloaters: THREE.Object3D[] = [];

  const envMap: Record<
    ChapterThemeId,
    {
      sky: number;
      fog: number;
      sun: number;
      sunI: number;
      hemiSky: number;
      hemiG: number;
      borderColors: number[];
      slabColor: number;
    }
  > = {
    toyroom: {
      sky: 0x93d5ff,
      fog: 0xbce3ff,
      sun: 0xfff8e7,
      sunI: 2.35,
      hemiSky: 0xdff2ff,
      hemiG: 0xf4d8a8,
      borderColors: [0x84cc16, 0xef4444, 0xfacc15, 0x3b82f6, 0xa855f7],
      slabColor: 0x84cc16,
    },
    desert: {
      sky: 0xfde68a,
      fog: 0xfef3c7,
      sun: 0xfff3d1,
      sunI: 2.45,
      hemiSky: 0xfffbeb,
      hemiG: 0xd97706,
      borderColors: [0xd97706, 0xb45309, 0xf59e0b, 0x78350f],
      slabColor: 0xb45309,
    },
    volcano: {
      sky: 0x1c1418,
      fog: 0x2b1815,
      sun: 0xffedd5,
      sunI: 1.9,
      hemiSky: 0xf97316,
      hemiG: 0x1c1917,
      borderColors: [0x292524, 0xf97316, 0x44403c, 0xef4444],
      slabColor: 0x1c1917,
    },
    space: {
      sky: 0x070d1f,
      fog: 0x0c1633,
      sun: 0xe0f2fe,
      sunI: 1.85,
      hemiSky: 0x38bdf8,
      hemiG: 0x1e1b4b,
      borderColors: [0x1e3a8a, 0x06b6d4, 0x7c3aed, 0x38bdf8],
      slabColor: 0x0f172a,
    },
    atlantis: {
      sky: 0x0e7490,
      fog: 0x155e75,
      sun: 0xccfbf1,
      sunI: 2.15,
      hemiSky: 0x67e8f9,
      hemiG: 0x0f766e,
      borderColors: [0x06b6d4, 0xfde047, 0xf472b6, 0x2dd4bf],
      slabColor: 0x0e7490,
    },
    dino: {
      sky: 0x86efac,
      fog: 0xbbf7d0,
      sun: 0xfffbeb,
      sunI: 2.25,
      hemiSky: 0xdcfce7,
      hemiG: 0x4d7c0f,
      borderColors: [0x15803d, 0xf59e0b, 0x78350f, 0x84cc16],
      slabColor: 0x3f6212,
    },
  };

  const e = envMap[theme];
  const fullSize = halfSize * 2;

  // Main studded baseplate floor (matte calm ground so projectiles & silhouettes pop)
  const baseTex = createBaseplateTexture(theme);
  baseTex.userData.shared = true;
  const floorTex = baseTex.clone();
  floorTex.needsUpdate = true;
  floorTex.repeat.set(fullSize / 5.2, fullSize / 5.2);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(fullSize, 0.8, fullSize), floorMat);
  floor.position.set(0, -0.4, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // Chunky diorama slab plinth underneath
  const slabMat = createPlasticMaterial(e.slabColor, 'abs');
  const slab = new THREE.Mesh(new THREE.BoxGeometry(fullSize + 1.8, 1.4, fullSize + 1.8), slabMat);
  slab.position.set(0, -1.25, 0);
  slab.receiveShadow = true;
  group.add(slab);

  // Rainbow / Biome studded border bricks around perimeter (iconic from img_00.jpg!)
  const segLen = 2.0;
  const countPerSide = Math.ceil(fullSize / segLen);
  const borderMats = e.borderColors.map((col) => createPlasticMaterial(col, 'abs'));
  for (let i = 0; i < countPerSide; i++) {
    const pos = -halfSize + (i + 0.5) * segLen;
    const matA = borderMats[i % borderMats.length];
    const matB = borderMats[(i + 2) % borderMats.length];

    const north = createStuddedBrick(segLen - 0.06, 0.65, 0.85, matA, 2, 1);
    north.position.set(pos, 0.32, -halfSize - 0.42);
    group.add(north);

    const south = createStuddedBrick(segLen - 0.06, 0.65, 0.85, matB, 2, 1);
    south.position.set(pos, 0.32, halfSize + 0.42);
    group.add(south);

    const west = createStuddedBrick(0.85, 0.65, segLen - 0.06, matB, 1, 2);
    west.position.set(-halfSize - 0.42, 0.32, pos);
    group.add(west);

    const east = createStuddedBrick(0.85, 0.65, segLen - 0.06, matA, 1, 2);
    east.position.set(halfSize + 0.42, 0.32, pos);
    group.add(east);
  }

  // Distant decorative LEGO skyline towers / coral / canyon mesas outside the table (depth richness like img_00.jpg!)
  const bgPalette = e.borderColors;
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + 0.15;
    const dist = halfSize + 6.5 + (i % 3) * 3.5;
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    const bh = 2.5 + ((i * 7) % 5) * 1.4;
    const bw = 2.2 + ((i * 3) % 3) * 1.1;
    const mat = createPlasticMaterial(bgPalette[i % bgPalette.length], theme === 'space' ? 'cyber' : 'abs');
    const tower = createStuddedBrick(bw, bh, bw, mat, 2, 2, false);
    tower.position.set(bx, bh * 0.5 - 2.2, bz);
    group.add(tower);
    if (theme === 'space' || theme === 'atlantis') {
      ambientFloaters.push(tower);
    }
  }

  // Ch.2 Desert Toy Train Track + Colorful LEGO Toy Train (matching img_16 top-right!)
  let toyTrainGroup: THREE.Group | undefined;
  if (hasToyTrain) {
    const railMat = createPlasticMaterial(0x57534e, 'abs');
    const tieMat = createPlasticMaterial(0x78350f, 'abs');
    const trackZ = -1.2;
    for (const offset of [-0.55, 0.55]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(fullSize, 0.1, 0.14), railMat);
      rail.position.set(0, 0.06, trackZ + offset);
      group.add(rail);
    }
    for (let tx = -halfSize + 0.5; tx <= halfSize - 0.5; tx += 1.0) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 1.5), tieMat);
      tie.position.set(tx, 0.03, trackZ);
      group.add(tie);
    }

    toyTrainGroup = new THREE.Group();
    const carColors = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e];
    for (let c = 0; c < 4; c++) {
      const carMat = createPlasticMaterial(carColors[c], 'abs');
      const car = createStuddedBrick(1.75, c === 0 ? 1.25 : 0.95, 1.25, carMat, 3, 2);
      car.position.set(-c * 2.1, c === 0 ? 0.68 : 0.54, 0);
      toyTrainGroup.add(car);
      if (c === 0) {
        // Train smokestack + bright golden lamp
        const stack = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.26, 0.65, 10),
          createPlasticMaterial(0x1f2937, 'abs')
        );
        stack.position.set(0.45, 1.5, 0);
        toyTrainGroup.add(stack);
        const lamp = new THREE.Mesh(
          sharedBoxGeo,
          createPlasticMaterial(0xfef08a, 'abs', 0xfacc15, 1.8)
        );
        lamp.scale.set(0.2, 0.35, 0.45);
        lamp.position.set(0.95, 0.85, 0);
        toyTrainGroup.add(lamp);
      }
    }
    toyTrainGroup.position.set(-halfSize - 8, 0.08, trackZ);
    group.add(toyTrainGroup);
  }

  return {
    group,
    skyColor: e.sky,
    fogColor: e.fog,
    sunColor: e.sun,
    sunIntensity: e.sunI,
    hemiSky: e.hemiSky,
    hemiGround: e.hemiG,
    toyTrainGroup,
    ambientFloaters,
  };
}

/** Build the glowing Red-White-Yellow Fortress Base Core (matching img_00.jpg & img_16 top-left!) */
export function buildBaseCoreMesh(): { group: THREE.Group; beacon: THREE.Mesh; ring: THREE.Mesh } {
  const group = new THREE.Group();
  const redMat = createPlasticMaterial(0xef4444, 'abs');
  const whiteMat = createPlasticMaterial(0xf8fafc, 'abs');
  const yellowMat = createPlasticMaterial(0xfacc15, 'abs');
  const beaconMat = createPlasticMaterial(0x22d3ee, 'jelly', 0x22d3ee, 1.6);

  const plinth = createStuddedBrick(3.1, 0.42, 3.1, redMat, 4, 4);
  plinth.position.y = 0.21;
  group.add(plinth);

  const mid = createStuddedBrick(2.2, 0.8, 2.2, whiteMat, 3, 3);
  mid.position.y = 0.82;
  group.add(mid);

  const collar = createStuddedBrick(1.85, 0.32, 1.85, redMat, 3, 3);
  collar.position.y = 1.38;
  group.add(collar);

  const crown = createStuddedBrick(1.45, 0.3, 1.45, yellowMat, 2, 2);
  crown.position.y = 1.68;
  group.add(crown);

  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.25, 12), beaconMat);
  beacon.position.y = 2.42;
  group.add(beacon);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.85, 2.15, 24),
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);

  return { group, beacon, ring };
}
