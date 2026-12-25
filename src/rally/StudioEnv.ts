import * as THREE from 'three';

export interface StudioEnv {
  texture: THREE.Texture;
  dispose: () => void;
}

/**
 * Generates a compact procedural studio-sky equirectangular PMREM environment map
 * so glossy ABS plastic, glazed accents, and matte rubber respond to realistic sky/ground bounce
 * with zero network download cost. Returns null gracefully in headless/limited contexts.
 */
export function createStudioEnv(
  renderer: THREE.WebGLRenderer,
  createCanvas?: () => HTMLCanvasElement,
): StudioEnv | null {
  try {
    const makeCanvas =
      createCanvas ??
      (typeof document !== 'undefined' ? () => document.createElement('canvas') : undefined);
    if (!makeCanvas || typeof THREE.PMREMGenerator !== 'function') return null;

    const canvas = makeCanvas();
    canvas.width = 64;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Sky-to-horizon-to-bounce vertical gradient
    const base = ctx.createLinearGradient(0, 0, 0, 32);
    base.addColorStop(0.0, '#78ccff');
    base.addColorStop(0.28, '#d4f3ff');
    base.addColorStop(0.49, '#fff7e4');
    base.addColorStop(0.55, '#eadbc2');
    base.addColorStop(0.78, '#b8b0a6');
    base.addColorStop(1.0, '#7c9cb8');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 64, 32);

    // Warm solar key-light softbox hotspot (upper-left sky)
    if (typeof ctx.createRadialGradient === 'function') {
      const sun = ctx.createRadialGradient(18, 8, 1, 18, 8, 11);
      sun.addColorStop(0, 'rgba(255, 252, 232, 0.96)');
      sun.addColorStop(0.45, 'rgba(255, 234, 186, 0.45)');
      sun.addColorStop(1, 'rgba(255, 234, 186, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, 38, 22);

      // Cool sky rim reflection band opposite
      const rim = ctx.createRadialGradient(48, 10, 1, 48, 10, 14);
      rim.addColorStop(0, 'rgba(210, 248, 255, 0.72)');
      rim.addColorStop(0.5, 'rgba(130, 220, 255, 0.25)');
      rim.addColorStop(1, 'rgba(130, 220, 255, 0)');
      ctx.fillStyle = rim;
      ctx.fillRect(30, 0, 34, 24);
    }

    const equirect = new THREE.CanvasTexture(canvas);
    equirect.mapping = THREE.EquirectangularReflectionMapping;
    equirect.colorSpace = THREE.SRGBColorSpace;
    equirect.needsUpdate = true;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader?.();
    const rt = pmrem.fromEquirectangular(equirect);
    equirect.dispose();
    pmrem.dispose();

    return {
      texture: rt.texture,
      dispose: () => {
        rt.dispose();
      },
    };
  } catch {
    return null;
  }
}
