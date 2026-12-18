import { spriteIndex, paints, STOCK } from '../rally/Workshop';
import { drawTrack, drawTrick, drawChassis } from '../rally/CanvasTrack';
import type { GhostFrame } from '../rally/TimeTrial';
import { Part, RallyRun, RunEvent, clamp } from '../rally/RallyRun';

// Only needed if the host rejects offscreen WebGL2 or cannot composite it.
// The pre-rendered views are generated from the very same RallyCar and RallyScene.
type Fragment = { x: number; y: number; vx: number; vy: number; age: number; color: string };
export class RallyFallback {
  private cars?: HTMLImageElement;
  private fleet?: HTMLImageElement;
  private landscape?: HTMLImageElement;
  private portrait?: HTMLImageElement;
  private pieces: Fragment[] = [];
  private snap = 0;
  private clock = 0;

  constructor(
    private c: CanvasRenderingContext2D,
    createImage?: () => HTMLImageElement,
  ) {
    if (!createImage || !c.drawImage) return;
    const load = (file: string, set: (art: HTMLImageElement) => void) => {
      try {
        const img = createImage();
        img.onload = () => set(img);
        img.src = 'atlas/' + file + '.webp';
      } catch {
        /* Procedural fallback remains playable without image decoders. */
      }
    };
    load('fleet', (art) => (this.fleet = art));
    load('cars', (art) => (this.cars = art));
    load('track', (art) => (this.landscape = art));
    load('vertical', (art) => (this.portrait = art));
  }
  reset() {
    this.pieces = [];
    this.snap = 0;
  }
  effect(event: RunEvent | 'finish') {
    const part = event === 'spring' || event === 'wide';
    const burst = part || event === 'hit' || event === 'trickLand';
    const n = event === 'finish' ? 80 : burst ? 20 : event === 'brick' ? 4 : 10;
    if (part) this.snap = 0.4;
    for (let i = 0; i < n && this.pieces.length < 90; i++) {
      this.pieces.push({
        x: 0,
        y: 0,
        vx: (Math.random() - 0.5) * 10,
        vy: -Math.random() * 7 - 1,
        age: 0,
        color:
          event === 'finish'
            ? ['#ffd302', '#04ebff', '#ff554e', '#87ff72'][i % 4]
            : i % 2
              ? '#fff'
              : event === 'wide' || event === 'boost'
                ? '#40dcff'
                : event === 'hit'
                  ? '#ff342a'
                  : '#ffda08',
      });
    }
  }

  render(
    w: number,
    h: number,
    run: RallyRun,
    lobby: boolean,
    preview: Part,
    angle: number,
    dt: number,
    ghost: GhostFrame | null = null,
  ) {
    const c = this.c;
    this.clock += dt;
    this.snap = Math.max(0, this.snap - dt);
    const wide = w >= h * 1.13,
      bg = wide ? this.landscape : this.portrait,
      fleet = !!run.build && !lobby,
      art = run.crashed
        ? undefined
        : fleet
          ? this.fleet
          : run.build && lobby && (run.build.design !== STOCK || run.chassis)
            ? undefined
            : this.cars;
    const center = wide ? w * 0.685 : w / 2;
    const size = Math.min(w / 16, h / 10);
    const x = lobby ? center : w / 2 + run.x * size;
    const y = lobby ? h * (wide ? 0.456 : 0.515) : h * 0.675 - run.air * size * 0.66;
    const sw = lobby ? Math.min(w * (wide ? 0.52 : 1.06), h * (wide ? 0.879 : 0.51)) : size * 3.97;
    const kick = Math.sin((this.snap * Math.PI) / 0.4);
    const frameLobby =
      (preview === 'spring' ? 20 : 0) +
      (((Math.round(((angle + 0.245 * Math.sin(this.clock * 0.63)) * 10) / Math.PI) % 20) + 20) % 20);
    const frameRace =
      40 +
      (run.part === 'wide' ? 8 : run.part === 'spring' ? 16 : 0) +
      clamp(4 - Math.round(run.yaw * 4), 0, 7);
    const frame = lobby ? frameLobby : frameRace;
    try {
      if (lobby && art && bg && !run.stage && !run.build?.course) {
        c.drawImage(bg, 0, 0, w, h);
        for (let i = 0; i < 12; i++) {
          const px = (((i * 101 + 0.8 * this.clock) % 139) / 139) * w,
            py = h * ((wide ? 0.074 : 0.37) + (0.12 * (i % 5)) / 5);
          c.fillStyle = 'rgba(228,255,255,' + (0.3 + 0.28 * Math.cos(this.clock * 3 + i)) + ')';
          c.fillRect(px, py, sw * 0.033, 1.7);
        }
      } else
        drawTrack(
          c,
          w,
          h,
          run,
          lobby,
          preview,
          0.08 * Math.sin(this.clock * 1.4 + angle),
          this.clock,
          !!art,
          false,
          false,
          ghost,
        );
      if (art) {
        c.save();
        try {
          c.translate(x, y + size * (0.039 * Math.sin(this.clock * (lobby ? 3 : 13)) - 0.36 * kick));
          if ((lobby || run.air <= 0.03) && c.arc) {
            c.save();
            c.translate(0, sw * 0.236);
            c.scale(sw, sw * 0.23);
            c.fillStyle = 'rgba(30,28,55,.26)';
            c.beginPath();
            c.arc(0, 0, 0.365, 0, Math.PI * 2);
            c.fill();
            c.restore();
          }
          c.rotate(lobby ? 0 : 0.073 * run.yaw);
          if (!lobby && run.trickArmed) drawTrick(c, run, size);
          if (fleet && run.build) {
            const paint = +run.build.design[0],
              id = spriteIndex(run.route, run.hits, paint);
            const scale = size / 27;
            c.scale(scale, scale);
            c.drawImage(art, (id % 14) * 192, Math.floor(id / 14) * 144, 192, 144, -96, -72, 192, 144);
            if (run.chassis) {
              c.save();
              c.scale(27, 27);
              drawChassis(c, run.chassis);
              c.restore();
            }
            const roof = run.route ? (run.wheels === 1 ? -44 : -36) : -22;
            for (let i = 0; i < 15; i++)
              for (let n = 0; n < +run.build.design[i + 1]; n++) {
                c.fillStyle = [paints[paint], '#fff', '#ffcd22'][n];
                const dx = ((i % 5) - 2) * 8 - 4,
                  dy = roof + Math.floor(i / 5) * 5 - n * 5;
                c.fillRect(dx, dy, 8, 6);
                c.fillStyle = '#ffffff80';
                c.fillRect(dx, dy, 8, 1);
              }
          } else
            c.drawImage(
              art,
              (frame % 8) * 256,
              Math.floor(frame / 8) * 224,
              256,
              224,
              -sw / 2,
              -sw * 0.4375,
              sw,
              sw * 0.875,
            );
        } finally {
          c.restore();
        }
      }
    } catch {
      if (fleet) this.fleet = undefined;
      else this.cars = undefined;
      drawTrack(
        c,
        w,
        h,
        run,
        lobby,
        preview,
        0.08 * Math.sin(this.clock * 1.4 + angle),
        this.clock,
        false,
        false,
        false,
        ghost,
      );
    }
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.age += dt;
      if (p.age > 0.84) {
        this.pieces.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.vy += 12 * dt;
      p.y += p.vy * dt;
      const s = size * (lobby ? 1.6 : 1);
      c.save();
      c.translate(x + p.x * s, y + p.y * s);
      c.rotate(p.age * 7 + i);
      c.fillStyle = p.color;
      c.fillRect(0, 0, s * 0.18, s * 0.13);
      c.restore();
    }
  }
}
