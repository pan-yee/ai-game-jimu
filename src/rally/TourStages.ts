import type { RallyRun } from './RallyRun';
import { moduleAt } from './Workshop';

type GoalKind =
  | 'finish'
  | 'bricks'
  | 'streak'
  | 'boosts'
  | 'hits'
  | 'perfect'
  | 'parts'
  | 'tricks'
  | 'time'
  | 'score';
export type TourTarget = { kind: GoalKind; value: number };
type Three<T> = [T, T, T];
export type TourStage = {
  id: number;
  world: number;
  title: string;
  course: number;
  goals: Three<string>;
  tips: Three<string>;
  route: string;
  speed: number;
  lanes: number[];
  targets: Three<TourTarget>;
};

export const chassisNames: string[] = ['标准', '竞速', '寻宝', '特技'];
export const chassisHints: string[] = [
  '均衡操控，适合初次挑战',
  '岔路提速，收集范围略窄',
  '岔路多金砖，车速略慢',
  '特技前略慢，落地加速更久',
];
export const moduleNames: string[][] = [
  ['弹簧', '宽胎', '滑翔翼', '浮筒', '涡轮', '磁铁'],
  ['火箭弹簧', '疾风宽胎', '破风滑翔翼', '快艇浮筒', '氮气涡轮', '轻量磁铁'],
  ['探宝弹簧', '淘金宽胎', '寻宝滑翔翼', '捞金浮筒', '采矿涡轮', '聚宝磁铁'],
  ['翻腾弹簧', '漂移宽胎', '旋风滑翔翼', '浪花浮筒', '螺旋涡轮', '回旋磁铁'],
];
// Each fork has an airborne and a ground module. Keep the garage and physics on the same figures.
export const raceSpeed = [1.8, 1.2, 2.1, 1.5, 2.5, 1.4];
export const treasureBricks = [3, 4, 4, 5, 3, 5];
export const trickSeconds = [1.4, 1.5, 1.6, 1.5, 1.8, 1.6];
export const moduleHints: string[][] = [
  ['断桥起跳', '沙地抓地', '空中提速', '水道提速', '冲线加速', '自动吸金'],
  raceSpeed.map((v) => `岔路 +${v} m/s`),
  treasureBricks.map((v) => `沿途多 ${v} 块金砖`),
  trickSeconds.map((v) => `特技加速 +${v} 秒`),
];

const finish: TourTarget = { kind: 'finish', value: 1 };
const bricks = (value: number): TourTarget => ({ kind: 'bricks', value });
const streak = (value: number): TourTarget => ({ kind: 'streak', value });
const gates = (value: number): TourTarget => ({ kind: 'boosts', value });
const hits = (value: number): TourTarget => ({ kind: 'hits', value });
const perfect = (value: number): TourTarget => ({ kind: 'perfect', value });
const parts = (value: number): TourTarget => ({ kind: 'parts', value });
const tricks = (value: number): TourTarget => ({ kind: 'tricks', value });
const time = (value: number): TourTarget => ({ kind: 'time', value });
const score = (value: number): TourTarget => ({ kind: 'score', value });

function goalLabel({ kind, value }: TourTarget) {
  switch (kind) {
    case 'finish':
      return '抵达终点';
    case 'bricks':
      return `收集${value}块金砖`;
    case 'streak':
      return `连收${value}块金砖`;
    case 'boosts':
      return `穿过${value}道绿门`;
    case 'hits':
      return value ? `最多碰撞${value}次` : '全程无伤';
    case 'perfect':
      return `完美拼装${value}次`;
    case 'parts':
      return `按推荐装配${value}次`;
    case 'tricks':
      return `完成${value}次特技`;
    case 'time':
      return `${value}秒内冲线`;
    case 'score':
      return `拿到${value}分`;
  }
}

function progress(stage: TourStage, run: RallyRun, kind: GoalKind) {
  switch (kind) {
    case 'finish':
      return Number(run.finished);
    case 'streak':
      return run.maxStreak;
    case 'perfect':
      return run.perfectCount;
    case 'parts':
      return [...run.route].filter((p, i) => p === stage.route[i]).length;
    case 'time':
      return Math.round(run.time * 100) / 100;
    default:
      return run[kind];
  }
}

export function goalMet(stage: TourStage, run: RallyRun, index: number): boolean {
  const { kind, value } = stage.targets[index];
  const n = progress(stage, run, kind);
  return kind === 'time' || kind === 'hits' ? n <= value : n >= value;
}

export function goalProgress(stage: TourStage, run: RallyRun, index: number): string {
  const { kind, value } = stage.targets[index];
  const n = progress(stage, run, kind);
  if (kind === 'finish') return run.finished ? '已冲线' : '未冲线';
  if (kind === 'hits' && !value) return n ? '已碰撞' : '无伤';
  if (kind === 'time') return `${n.toFixed(run.over ? 2 : 1)}/${value}秒`;
  return `${n}/${value}`;
}

export function starsFor(stage: TourStage, run: RallyRun): number {
  if (!run.finished || run.crashed || !goalMet(stage, run, 0)) return 0;
  return 1 + Number(goalMet(stage, run, 1)) + Number(goalMet(stage, run, 2));
}

export function freeRide(stage: TourStage): TourStage {
  return {
    ...stage,
    targets: [finish, stage.targets[1], stage.targets[2]],
    goals: [goalLabel(finish), stage.goals[1], stage.goals[2]],
  };
}

// A row is a complete event, including the two gate directions after each of the three forks.
type EventSpec = [string, string, string, ...Three<TourTarget>];
const chapters: EventSpec[][] = [
  // 珊瑚海湾
  [
    ['海螺启程', 'SWS', '中右中右中左', finish, bricks(35), perfect(2)],
    ['贝壳栈桥', 'WWW', '中左中左右中', bricks(38), parts(2), gates(6)],
    ['泡泡飞坡', 'SSS', '中左右中中右', tricks(1), perfect(1), streak(20)],
    ['珊瑚灯塔', 'WSS', '中右中右左中', parts(2), streak(15), tricks(3)],
    ['绿波连廊', 'SSW', '中右右中中左', gates(5), bricks(44), perfect(3)],
    ['风帆时刻', 'WWS', '右中中左左中', perfect(1), gates(5), time(36)],
    ['冲浪快线', 'WSW', '中右右中右中', time(39), tricks(2), gates(6)],
    ['蓝湾杯', 'SWW', '中左中右右左', hits(1), perfect(2), score(4050)],
  ],
  // 薄荷雪原
  [
    ['初雪滑道', 'WSW', '右中中右中右', bricks(42), parts(2), tricks(2)],
    ['企鹅踏板', 'SWS', '左右中左中右', tricks(2), perfect(2), time(35)],
    ['雪橇追逐', 'WSS', '右中右中左中', time(36), parts(3), gates(6)],
    ['薄冰长廊', 'SWW', '左中左右右中', hits(1), streak(22), tricks(3)],
    ['雪花工坊', 'WWS', '右中中右左右', perfect(2), bricks(54), gates(6)],
    ['极地寻宝', 'WWW', '中右中左右中', streak(18), gates(5), bricks(72)],
    ['冰晶回旋', 'SSS', '中左中右左右', gates(5), perfect(2), time(32)],
    ['薄荷杯', 'SSW', '左右中右中左', score(4000), tricks(3), hits(0)],
  ],
  // 琥珀沙丘
  [
    ['流沙驿站', 'WWS', '右中左右左中', parts(2), perfect(2), time(33)],
    ['月牙沙丘', 'SSS', '左中中右左右', time(33), tricks(3), gates(6)],
    ['黄金河谷', 'WWW', '右左左中中左', bricks(58), streak(28), perfect(3)],
    ['热风跳台', 'SSW', '中左中左右左', tricks(2), perfect(2), time(34)],
    ['蜃楼迷阵', 'WSW', '中右右左中左', gates(5), parts(3), bricks(66)],
    ['驼铃小道', 'SWW', '左右左中中右', streak(20), hits(1), score(4400)],
    ['琥珀矿车', 'SWS', '左中中左右左', perfect(2), tricks(3), time(32)],
    ['琥珀杯', 'WSS', '左中右左左右', hits(0), bricks(52), perfect(3)],
  ],
  // 熔岩峡谷
  [
    ['炽火起步', 'SSW', '中右左右中左', perfect(2), gates(5), bricks(55)],
    ['熔岩隧道', 'SWW', '左右中左左右', hits(1), streak(25), perfect(3)],
    ['烈焰飞行', 'SSS', '左中右中右左', tricks(3), time(31), gates(6)],
    ['火山晶洞', 'WWW', '右左左右左中', bricks(62), tricks(2), score(4600)],
    ['黑曜石桥', 'WSS', '左右右中左右', gates(6), perfect(2), time(31)],
    ['红岩工厂', 'WSW', '右中右左左右', parts(3), bricks(58), hits(0)],
    ['岩浆倒计时', 'SWS', '中右左右右中', time(32), tricks(2), perfect(3)],
    ['赤焰杯', 'WWS', '左右中右左右', score(4200), perfect(3), hits(0)],
  ],
  // 樱花海岸
  [
    ['樱花车站', 'SWW', '中左右左中左', parts(3), perfect(2), streak(28)],
    ['落英小径', 'WSW', '中右右左左右', streak(24), bricks(65), tricks(3)],
    ['纸鸢踏浪', 'SWS', '中左右中左右', tricks(3), hits(1), time(31)],
    ['花火隧道', 'WWS', '右中左右右左', gates(6), bricks(58), perfect(3)],
    ['春风快递', 'WSS', '左右右左左中', time(32), tricks(3), score(4300)],
    ['樱色宝箱', 'WWW', '右左左中左右', bricks(68), parts(3), gates(6)],
    ['飞檐走壁', 'SSS', '左右右左右中', perfect(3), tricks(3), time(29)],
    ['花见杯', 'SSW', '左右左右右中', hits(0), streak(24), score(4400)],
  ],
  // 极夜冰川
  [
    ['极夜哨站', 'WWW', '左右左右中左', bricks(70), tricks(2), perfect(3)],
    ['冰封裂谷', 'SSW', '右左右左中左', hits(1), parts(3), streak(30)],
    ['星轨漂移', 'WSS', '右中左右左右', tricks(3), score(4300), gates(6)],
    ['极光工厂', 'WWS', '中右左右右左', perfect(3), bricks(61), time(30)],
    ['冰镜回廊', 'SWW', '右左中右左右', gates(6), perfect(2), streak(25)],
    ['暗夜破冰', 'SSS', '右左中左右左', time(29), tricks(3), hits(0)],
    ['雪原宝库', 'WSW', '左中左右右左', streak(28), perfect(3), bricks(70)],
    ['北极星杯', 'SWS', '右左左右右左', hits(0), parts(3), time(29)],
  ],
  // 翡翠雨林
  [
    ['翡翠树屋', 'WSS', '右左左右右中', score(4350), tricks(3), perfect(3)],
    ['藤蔓漂流', 'WWS', '中左右左右左', tricks(3), streak(28), hits(0)],
    ['金羽虹桥', 'SSW', '右左中左左右', time(29), perfect(3), gates(6)],
    ['雨林夺宝', 'WWW', '左右右中右左', bricks(73), streak(35), tricks(3)],
    ['瀑布栈道', 'SWS', '右左右左左右', hits(0), parts(3), score(4400)],
    ['神木工坊', 'WSW', '左右左中右左', perfect(3), bricks(66), gates(6)],
    ['云端索桥', 'SSS', '右左左右中左', gates(6), tricks(3), time(28)],
    ['翠玉杯', 'SWW', '右左左右左右', streak(24), perfect(3), hits(0)],
  ],
  // 星云之巅
  [
    ['星尘港口', 'WSW', '中左左右左右', parts(3), streak(30), gates(6)],
    ['月面连跳', 'SWS', '左右右左右左', tricks(3), hits(0), time(28)],
    ['银河矿道', 'WWW', '中左右左左右', bricks(74), perfect(3), score(4700)],
    ['引力风暴', 'SSW', '左右左右右左', hits(0), tricks(3), streak(25)],
    ['光环工厂', 'WWS', '左右右左中左', perfect(3), gates(6), bricks(65)],
    ['流星雨', 'WSS', '左中右左右左', time(28), perfect(3), tricks(3)],
    ['星云漩涡', 'SWW', '右左右左右左', gates(6), score(4500), streak(25)],
    ['星巅总决赛', 'SSS', '左右左右左右', time(27), perfect(3), hits(0)],
  ],
];

const courses = [0, 1, 0, 2, 0, 1, 0, 2];
export const stages: TourStage[] = chapters.flatMap((events, world) =>
  events.map(([title, route, gates, ...targets], i): TourStage => {
    const id = world * 8 + i;
    return {
      id,
      world,
      title,
      course: courses[world],
      route,
      speed: (920 + id * 5) / 1000,
      lanes: [...gates].map((c) => ('左中右'.indexOf(c) - 1) * 4),
      targets,
      goals: targets.map(goalLabel) as Three<string>,
      tips: [...route].map((p, j) => moduleAt(j, p).name) as Three<string>,
    };
  }),
);
