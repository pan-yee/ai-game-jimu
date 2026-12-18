import { LENGTH, RallyRun } from './RallyRun';

// Keep just the run-in to the castle. Replaying copies snapshots of the render
// state, never simulates input or calls scoring, storage or telemetry again.
export class FinishReplay {
  private frames: { run: RallyRun; used: Uint8Array }[] = [];
  private at = 0;
  private elapsed = 0;
  capture(run: RallyRun) {
    if (!run.build || run.d < LENGTH - 48) return;
    const last = this.frames[this.frames.length - 1];
    if (last && (run.time === last.run.time || (!run.finished && run.time - last.run.time < 1 / 40))) return;
    const copy = Object.assign(Object.create(RallyRun.prototype), run) as RallyRun;
    this.frames.push({ run: copy, used: Uint8Array.from(run.items, (i) => Number(i.used)) });
    if (this.frames.length > 280) this.frames.shift();
  }
  get ready() {
    return this.frames.length > 1 && this.frames[this.frames.length - 1]?.run.finished;
  }
  begin() {
    this.at = this.elapsed = 0;
  }
  advance(dt: number) {
    const origin = this.frames[0].run.time;
    const prev = this.frames[this.at].run;
    this.elapsed += dt * (prev.smashed ? 0.54 : 1);
    while (this.at < this.frames.length - 1 && this.frames[this.at + 1].run.time - origin <= this.elapsed)
      this.at++;
    const { run, used } = this.frames[this.at];
    const sample = Object.assign(Object.create(RallyRun.prototype), run) as RallyRun;
    const next = this.frames[this.at + 1]?.run;
    if (next) {
      const blend = Math.min(1, (origin + this.elapsed - run.time) / (next.time - run.time));
      for (const k of ['x', 'd', 'yaw', 'air', 'smashAge'] as const) sample[k] += (next[k] - run[k]) * blend;
    } else sample.smashAge += this.elapsed + origin - run.time;
    Object.assign(sample, { items: run.items.map((item, i) => ({ ...item, used: !!used[i] })) });
    return {
      sample,
      hit: prev.hits < run.hits,
      smash: !prev.smashed && !!run.smashed,
      done: this.elapsed + origin > run.time + 0.52,
    };
  }
}
