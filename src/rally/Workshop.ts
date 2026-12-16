// All user-made parts use a bounded height field. Each of the 15 studs holds 0–3 blocks.
export type Build = { course: number; design: string };
export const STOCK = '0000000000000000';
export const patterns = [STOCK, '0011101232101110', '0300032212230003', '3123210121000100'];
export const paints = ['#ff253f', '#00bc8c', '#8944f3', '#ff9410'];
export const paintNames = ['樱桃红', '薄荷绿', '星云紫', '日落橙'];
export const courses = [
  {
    name: '珊瑚海湾',
    detail: '出口先走中间，再看箭头',
    sky: 0x61cafa,
    road: [0xece6d3, 0xe6dfc9],
    speed: 1,
  },
  {
    name: '极光冰川',
    detail: '冰面易滑，提前转向',
    sky: 0x75aef2,
    road: [0xcffaff, 0xaee6fa],
    speed: 1.07,
  },
  { name: '熔岩峡谷', detail: '高速连续变道', sky: 0xff9861, road: [0x736482, 0x695976], speed: 1.17 },
];
export const parts = [
  [
    { name: '弹簧', tag: '弹', hint: '断桥 · 快速飞跃', icon: 'spring' },
    { name: '宽胎', tag: '轮', hint: '沙地 · 更多金砖', icon: 'wide' },
  ],
  [
    { name: '滑翔翼', tag: '翼', hint: '滑翔 · 空中连收', icon: 'wing' },
    { name: '浮筒', tag: '舟', hint: '水道 · 乘浪寻宝', icon: 'float' },
  ],
  [
    { name: '涡轮', tag: '速', hint: '飞坡 · 极速冲刺', icon: 'turbo' },
    { name: '磁铁', tag: '磁', hint: '矿道 · 吸附金砖', icon: 'magnet' },
  ],
] as const;
export const cars = [
  '飞天闪电',
  '逐风寻宝车',
  '水上跳跳艇',
  '弹跳打捞船',
  '巨轮飞行家',
  '巡空采矿车',
  '海陆快艇',
  '深海聚宝号',
];
export const combinations = ['SSS', 'SSW', 'SWS', 'SWW', 'WSS', 'WSW', 'WWS', 'WWW'];
// Same order in the Three.js atlas renderer and the low-end mini-game compositor.
export const loadouts = ['', 'S', 'W', 'SS', 'SW', 'WS', 'WW', ...combinations];
export function spriteIndex(route: string, damage: number, paint: number) {
  return paint * loadouts.length * 3 + loadouts.indexOf(route) * 3 + damage;
}
export function moduleAt(i: number, letter: string, modern = true) {
  return parts[modern ? i : 0][letter === 'S' ? 0 : 1];
}
export function carName(route: string) {
  return cars[combinations.indexOf(route)] || '拼装中';
}
export function equipment(route: string, modern = true) {
  return [...route].map((letter, i) => moduleAt(i, letter, modern).name).join(' + ');
}
export const validDesign = (text: unknown): text is string =>
  typeof text === 'string' && /^[0-3]{16}$/.test(text);
export function validBuild(b: Build | null | undefined): b is Build {
  return !!b && Number.isInteger(b.course) && !!courses[b.course] && validDesign(b.design);
}
export function stack(design: string, i: number) {
  if (!Number.isInteger(i) || i < 0 || i > 15) return design;
  return design.slice(0, i) + ((Number(design[i]) + 1) % 4) + design.slice(i + 1);
}
export function dayTask(date = new Date()) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const task = Math.floor(day / 3) % 3;
  return {
    day,
    course: day % 3,
    task,
    title: ['带 40 块金砖冲线', '至少穿过 4 道绿门', '最多撞一次并冲线'][task],
  };
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
export class Workshop {
  private key = 'block_squad_workshop_v2';
  build: Build = { course: 0, design: STOCK };
  private wins = -1;
  medals = 0;
  private designs: string[] = [];
  private day = dayTask();
  get daily() {
    return this.day;
  }
  get done() {
    return this.day.day === this.wins;
  }
  get collection() {
    return [...this.designs];
  }

  constructor(private store?: Store) {
    try {
      const data = JSON.parse((store ?? localStorage).getItem(this.key) || 'null');
      if (validBuild(data?.build)) this.build = { course: data.build.course, design: data.build.design };
      if (Array.isArray(data?.designs)) this.designs = data.designs.filter(validDesign).slice(0, 6);
      if (Number.isSafeInteger(data?.wins)) this.wins = data.wins;
      if (Number.isSafeInteger(data?.medals) && data.medals >= 0) this.medals = data.medals;
    } catch {
      /* Keep a playable garage even when storage is unavailable. */
    }
  }
  refresh() {
    this.day = dayTask();
  }
  save(b: Build, collect = false) {
    if (!validBuild(b)) return;
    this.build = { course: b.course, design: b.design };
    if (collect) this.designs = [b.design, ...this.designs.filter((d) => d !== b.design)].slice(0, 6);
    try {
      (this.store ?? localStorage).setItem(
        this.key,
        JSON.stringify({ build: this.build, designs: this.designs, wins: this.wins, medals: this.medals }),
      );
    } catch {
      /* In-memory session only. */
    }
  }
  complete(course: number, bricks: number, boosts: number, hits: number) {
    if (
      course !== this.daily.course ||
      this.done ||
      ![bricks >= 40, boosts >= 4, hits <= 1][this.daily.task]
    )
      return false;
    this.wins = this.daily.day;
    this.medals++;
    this.save(this.build);
    return true;
  }
}
