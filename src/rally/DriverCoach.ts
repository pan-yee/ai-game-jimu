import { FIT, LENGTH, type RallyRun, type TrackItem } from './RallyRun';
import { goalMet, stages, type TourStage } from './TourStages';

type Split = 'left' | 'right' | 'middle' | 'pass' | 'miss' | 'wait';
type Gate = { open: TrackItem; a: TrackItem; b: TrackItem };
const PACE = 0.55;
const WINDOW = 1.25;
const turn = (x: number) => (x < 0 ? '左转' : x > 0 ? '右转' : '中路');

// Read the exact objects that RallyRun marks on crossing. Neither remaining
// wheels nor the car's position after a long frame can identify a missed row.
function gatesFor(r: RallyRun): Gate[] {
  if (!r.build) return [];
  const gates: Gate[] = [];
  const posts = r.items.filter((it) => it.kind === 'barrier');
  for (const open of r.items) {
    if (open.kind !== 'boost') continue;
    const [a, b] = posts.filter((post) => post.d === open.d);
    gates.push({ open, a, b });
  }
  return gates;
}

function aimedAt(r: RallyRun, x: number) {
  const intent = r.queuedLane ?? (Math.abs(r.target) <= 2 ? 0 : Math.sign(r.target));
  return intent === Math.sign(x);
}

export class DriverCoach {
  private readonly gates: Gate[];
  private readonly stage?: TourStage;
  private readonly guided: boolean;
  private states: readonly Split[] = ['wait', 'wait', 'wait', 'wait', 'wait', 'wait'];
  private cursor = 0;
  private missed = -1;
  private late = false;
  private lesson = -1;
  private remaining = 0;
  private previousTime = 0;

  constructor(
    private readonly run: RallyRun,
    guided: boolean,
  ) {
    this.gates = gatesFor(run);
    // Weekly and relay free rides retain the route, but their bonus stars don't apply.
    const free = run.stage?.targets[0].kind === 'finish' && run.stage !== stages[run.stage.id];
    this.stage = free ? undefined : run.stage;
    this.guided =
      guided &&
      !!run.build &&
      !run.automatic &&
      !free &&
      !run.stage?.targets.some((t) => t.kind === 'time');
    this.update(0);
  }

  get splits(): readonly Split[] {
    return this.states;
  }
  private mark(value: Split) {
    if (this.states[this.cursor] === value) return;
    const next = this.states.slice();
    next[this.cursor] = value;
    this.states = next;
  }

  private get prompt() {
    const r = this.run;
    if (!this.guided || r.over || this.cursor >= 2) return -1;
    if (r.waitingGate === 0 && !r.pending && r.inWindow) return 0;
    if (r.currentTerrain === 0 && r.canTrick) return 1;
    const x = r.targetLane;
    return x !== null && !aimedAt(r, x) ? 2 + this.cursor : -1;
  }

  // Recheck inputs before advancing, so a tap resumes normal speed on this frame.
  rate(): number {
    return this.remaining > 0 && this.lesson === this.prompt ? PACE : 1;
  }

  // Called after advance. Each prompt owns one wall-clock window, even if
  // the driver changes their mind or the gate is approached very slowly.
  update(realSeconds?: number): void {
    const r = this.run;
    const elapsed = realSeconds ?? (r.time - this.previousTime) / PACE;
    this.previousTime = r.time;
    this.remaining = Math.max(0, this.remaining - Math.max(0, elapsed));
    while (this.cursor < this.gates.length) {
      const { open, a, b } = this.gates[this.cursor];
      if (!open.used && !a.used && !b.used) {
        const x = r.targetLane;
        this.mark(r.over || x === null ? 'wait' : x < 0 ? 'left' : x > 0 ? 'right' : 'middle');
        break;
      }
      this.mark(open.used ? 'pass' : 'miss');
      if (!open.used && this.missed < 0) {
        this.missed = this.cursor;
        this.late = aimedAt(r, open.x);
      }
      this.cursor++;
    }
    const prompt = this.prompt;
    if (prompt > this.lesson) {
      this.lesson = prompt;
      this.remaining = WINDOW;
    }
  }

  get hint(): string {
    const r = this.run;
    switch (this.prompt) {
      case 0:
        return this.stage ? `现在点${this.stage.tips[0]}，完美拼装` : '现在选零件，完美拼装';
      case 1:
        return `点金色键做${r.trickName}`;
      case 2:
      case 3:
        return `第${this.cursor + 1}道绿门，点${turn(this.gates[this.cursor].open.x)}`;
      default:
        return this.guided && !r.over && r.waitingGate === 0 && !r.pending && r.fitDistance < FIT.end
          ? '点一件零件继续'
          : '';
    }
  }

  get summary(): string {
    const r = this.run,
      stage = this.stage;
    if (!r.over || !r.build || r.automatic) return '';
    const gap = stage ? this.goalGap(stage) : null;
    if (this.missed >= 0) {
      const x = this.gates[this.missed].open.x;
      const action = this.late ? '提前点' : '亮起就点';
      return `${gap ? gap[0] + '，' : ''}第${this.missed + 1}道绿门${action}${turn(x)}`;
    }
    if (gap) return gap.join('，');
    if (!r.finished) return '';
    if (r.tricks < 3) return `六门全过，再做${3 - r.tricks}次特技能多拿分`;
    if (r.perfectCount < 3) return `还差${3 - r.perfectCount}次完美拼装，等指针进金区再选`;
    return `六门全过，试试把用时压到${r.time.toFixed(2)}秒以内`;
  }

  private goalGap(stage: TourStage): [string, string] | null {
    const r = this.run;
    const target = stage.targets.find((_, i) => !goalMet(stage, r, i));
    if (!target) return null;
    const n = target.value;
    switch (target.kind) {
      case 'time':
        return [
          r.finished ? `慢了${(r.time - n).toFixed(2)}秒` : `超时还差${Math.ceil(LENGTH - r.d)}米`,
          r.perfectCount < 3
            ? '指针进金区就选件加速'
            : r.tricks < 3
              ? '用特技加速冲线'
              : r.chassis !== 1
                ? '试试竞速底盘'
                : '第三次选涡轮冲刺',
        ];
      case 'parts': {
        const wrong = [...r.route].findIndex((p, i) => p !== stage.route[i]);
        const matched = [...r.route].filter((p, i) => p === stage.route[i]).length;
        const i = wrong < 0 ? r.route.length : wrong;
        return [`还差${n - matched}件推荐零件`, `第${i + 1}次选${stage.tips[i]}`];
      }
      case 'score':
        return [`还差${n - r.score}分`, '用推荐零件做特技'];
      case 'tricks':
        return [`还差${n - r.tricks}次特技`, '岔路上点金色键'];
      case 'perfect':
        return [`还差${n - r.perfectCount}次完美拼装`, '等指针进金区再选'];
      case 'bricks':
        return [
          `还差${n - r.bricks}块金砖`,
          r.chassis !== 2 ? '试试寻宝底盘' : r.magnet ? '贴着金砖路线走' : '第三次选磁铁',
        ];
      case 'streak':
        return [`连收还差${n - r.maxStreak}块`, '顺着金砖变道'];
      case 'boosts':
        return [`还差${n - r.boosts}道绿门`, '看箭头提前变道'];
      case 'hits':
        return [`多撞了${r.hits - n}次`, '看箭头提前变道'];
      case 'finish':
        return null;
    }
  }
}
