import type { RallyRun, Side } from './RallyRun';

export type Lane = Side | 0;
export interface Pad {
  leftEnd: number;
  rightStart: number;
}
interface Contact {
  id: number;
  start: number;
  origin: number;
  lane: Lane | null;
  pad?: Pad;
  gate: number;
  route: string;
  dragged: boolean;
}

// One steering intention at a time. A newer thumb takes control immediately.
// Releasing either thumb never restores a direction from an older contact.
export class RaceTouch {
  private contact?: Contact;

  begin(run: RallyRun, id: number, x: number, lane: Lane | null, pad?: Pad) {
    this.contact = {
      id,
      start: x,
      origin: run.x,
      lane,
      pad,
      gate: run.waitingGate,
      route: run.route,
      dragged: false,
    };
    if (lane !== null) {
      if (run.build) run.tapLane(lane);
      else run.steer(run.x + lane * 2.2);
    }
  }

  private current(run: RallyRun) {
    const p = this.contact;
    // Do not turn a held steering button into a choice at the next fork.
    if (p && (run.waitingGate !== p.gate || run.route !== p.route || run.over)) this.cancel();
    return this.contact;
  }

  held(run: RallyRun) {
    const lane = this.current(run)?.lane ?? null;
    // A sustained press is still a live request at the merge. A released
    // button has no contact to carry into the newly available exit.
    if (lane !== null && run.innerLine && run.targetLane !== null) run.tapLane(lane);
    return lane;
  }

  move(run: RallyRun, id: number, x: number, width: number, touch: boolean) {
    const p = this.current(run);
    if (!p || p.id !== id) return;
    if (p.lane !== null) {
      if (!p.pad) return;
      // A little hysteresis stops a thumb resting on a boundary from oscillating.
      const { leftEnd, rightStart } = p.pad;
      const lane =
        x < leftEnd + (p.lane === -1 ? 7 : -7) ? -1 : x > rightStart + (p.lane === 1 ? -7 : 7) ? 1 : 0;
      if (p.lane !== lane) {
        p.lane = lane;
        run.tapLane(lane);
      }
      return;
    }
    const dx = x - p.start;
    if (!p.dragged && Math.abs(dx) < (p.gate >= 0 ? 16 : touch ? 11 : 6)) return;
    p.dragged = true;
    if (p.gate >= 0) {
      if (Math.abs(dx) >= 16) run.choose(dx < 0 ? -1 : 1);
      return;
    }
    const range = touch && run.build ? Math.min(width * 0.8, 288) : Math.min(width, 700);
    run.steer(p.origin + (dx * 16) / range);
  }

  end(run: RallyRun, id: number, width: number) {
    const p = this.current(run);
    if (!p || p.id !== id) return;
    if (p.lane === null && !p.dragged) {
      const side = p.start < width / 2 ? -1 : 1;
      if (p.gate >= 0) run.choose(side);
      else run.tapLane(run.build && Math.abs(p.start / width - 0.5) < 1 / 6 ? 0 : side);
    }
    this.cancel();
  }
  cancel(id?: number) {
    if (id === undefined || this.contact?.id === id) this.contact = undefined;
  }
}
