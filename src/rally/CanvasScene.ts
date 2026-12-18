import { drawTrack } from './CanvasTrack';
import type { Part, RallyRun } from './RallyRun';
import type { GhostFrame } from './TimeTrial';

// The DOM controls, scoring and records are shared with the WebGL renderer.
export class CanvasScene {
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private width = 0;
  private height = 0;
  private part: Part = 'wide';
  private angle = 0;
  private clock = 0;
  private rival: GhostFrame | null = null;
  private badge = 0;
  private motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  constructor(private mount: HTMLElement) {
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.style.cssText = 'display:block;width:100%;height:100%';
    mount.replaceChildren(this.canvas);
    this.resize();
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = this.mount.clientWidth || innerWidth;
    this.height = this.mount.clientHeight || innerHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.scale(dpr, dpr);
  }
  preview(part: Part) {
    this.part = part;
  }
  turn(amount: number) {
    this.angle += amount;
  }
  reset() {
    this.angle = 0;
    this.rival = null;
  }
  setGhost(frame: GhostFrame | null) {
    this.rival = frame;
  }
  setBadge(level: number) {
    this.badge = level;
  }
  // The canvas track renders current part, boost, collision and jump state directly.
  effect() {}
  render(run: RallyRun, _dt: number, lobby: boolean, studio = false) {
    this.clock += _dt;
    drawTrack(
      this.ctx,
      this.width,
      this.height,
      run,
      lobby,
      this.part,
      this.angle,
      this.clock,
      false,
      studio,
      this.motion?.matches,
      this.rival,
      this.badge,
    );
  }
  dispose() {
    this.canvas.remove();
  }
}
