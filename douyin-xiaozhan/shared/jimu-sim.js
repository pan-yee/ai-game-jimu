const __memStoreMap = new Map();
const __memStore = {
  getItem(k) { return __memStoreMap.has(k) ? __memStoreMap.get(k) : null; },
  setItem(k, v) { __memStoreMap.set(k, String(v)); },
};
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key3, value) => key3 in obj ? __defProp(obj, key3, { enumerable: true, configurable: true, writable: true, value }) : obj[key3] = value;
var __publicField = (obj, key3, value) => __defNormalProp(obj, typeof key3 !== "symbol" ? key3 + "" : key3, value);

// ai-game-jimu/src/rally/Workshop.ts
var STOCK = "0000000000000000";
var patterns = [STOCK, "0011101232101110", "0300032212230003", "3123210121000100"];
var paints = ["#ff253f", "#00bc8c", "#8944f3", "#ff9410"];
var paintNames = ["\u6A31\u6843\u7EA2", "\u8584\u8377\u7EFF", "\u661F\u4E91\u7D2B", "\u65E5\u843D\u6A59"];
var courses = [
  {
    name: "\u73CA\u745A\u6D77\u6E7E",
    detail: "\u51FA\u53E3\u5148\u8D70\u4E2D\u95F4\uFF0C\u518D\u770B\u7BAD\u5934",
    sky: 6408954,
    road: [15525587, 15130569],
    speed: 1
  },
  {
    name: "\u6781\u5149\u51B0\u5DDD",
    detail: "\u51B0\u9762\u6613\u6ED1\uFF0C\u63D0\u524D\u8F6C\u5411",
    sky: 7712498,
    road: [13630207, 11462394],
    speed: 1.07
  },
  { name: "\u7194\u5CA9\u5CE1\u8C37", detail: "\u9AD8\u901F\u8FDE\u7EED\u53D8\u9053", sky: 16750689, road: [7562370, 6904182], speed: 1.17 }
];
var parts = [
  [
    { name: "\u5F39\u7C27", tag: "\u5F39", hint: "\u65AD\u6865 \xB7 \u5FEB\u901F\u98DE\u8DC3", icon: "spring" },
    { name: "\u5BBD\u80CE", tag: "\u8F6E", hint: "\u6C99\u5730 \xB7 \u66F4\u591A\u91D1\u7816", icon: "wide" }
  ],
  [
    { name: "\u6ED1\u7FD4\u7FFC", tag: "\u7FFC", hint: "\u6ED1\u7FD4 \xB7 \u7A7A\u4E2D\u8FDE\u6536", icon: "wing" },
    { name: "\u6D6E\u7B52", tag: "\u821F", hint: "\u6C34\u9053 \xB7 \u4E58\u6D6A\u5BFB\u5B9D", icon: "float" }
  ],
  [
    { name: "\u6DA1\u8F6E", tag: "\u901F", hint: "\u98DE\u5761 \xB7 \u6781\u901F\u51B2\u523A", icon: "turbo" },
    { name: "\u78C1\u94C1", tag: "\u78C1", hint: "\u77FF\u9053 \xB7 \u5438\u9644\u91D1\u7816", icon: "magnet" }
  ]
];
var cars = [
  "\u98DE\u5929\u95EA\u7535",
  "\u9010\u98CE\u5BFB\u5B9D\u8F66",
  "\u6C34\u4E0A\u8DF3\u8DF3\u8247",
  "\u5F39\u8DF3\u6253\u635E\u8239",
  "\u5DE8\u8F6E\u98DE\u884C\u5BB6",
  "\u5DE1\u7A7A\u91C7\u77FF\u8F66",
  "\u6D77\u9646\u5FEB\u8247",
  "\u6DF1\u6D77\u805A\u5B9D\u53F7"
];
var combinations = ["SSS", "SSW", "SWS", "SWW", "WSS", "WSW", "WWS", "WWW"];
var loadouts = ["", "S", "W", "SS", "SW", "WS", "WW", ...combinations];
function spriteIndex(route, damage, paint) {
  return paint * loadouts.length * 3 + loadouts.indexOf(route) * 3 + damage;
}
function moduleAt(i, letter, modern = true) {
  return parts[modern ? i : 0][letter === "S" ? 0 : 1];
}
function carName(route) {
  return cars[combinations.indexOf(route)] || "\u62FC\u88C5\u4E2D";
}
function equipment(route, modern = true) {
  return [...route].map((letter, i) => moduleAt(i, letter, modern).name).join(" + ");
}
var validDesign = (text) => typeof text === "string" && /^[0-3]{16}$/.test(text);
function validBuild(b) {
  return !!b && Number.isInteger(b.course) && !!courses[b.course] && validDesign(b.design);
}
function stack(design, i) {
  if (!Number.isInteger(i) || i < 0 || i > 15) return design;
  return design.slice(0, i) + (Number(design[i]) + 1) % 4 + design.slice(i + 1);
}
function dayTask(date = /* @__PURE__ */ new Date()) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5);
  const task = Math.floor(day / 3) % 3;
  return {
    day,
    course: day % 3,
    task,
    title: ["\u5E26 40 \u5757\u91D1\u7816\u51B2\u7EBF", "\u81F3\u5C11\u7A7F\u8FC7 4 \u9053\u7EFF\u95E8", "\u6700\u591A\u649E\u4E00\u6B21\u5E76\u51B2\u7EBF"][task]
  };
}
var Workshop = class {
  constructor(store) {
    this.store = store;
    __publicField(this, "key", "block_squad_workshop_v2");
    __publicField(this, "build", { course: 0, design: STOCK });
    __publicField(this, "wins", -1);
    __publicField(this, "medals", 0);
    __publicField(this, "designs", []);
    __publicField(this, "day", dayTask());
    try {
      const data = JSON.parse((store ?? __memStore).getItem(this.key) || "null");
      if (validBuild(data?.build)) this.build = { course: data.build.course, design: data.build.design };
      if (Array.isArray(data?.designs)) this.designs = data.designs.filter(validDesign).slice(0, 6);
      if (Number.isSafeInteger(data?.wins)) this.wins = data.wins;
      if (Number.isSafeInteger(data?.medals) && data.medals >= 0) this.medals = data.medals;
    } catch {
    }
  }
  get daily() {
    return this.day;
  }
  get done() {
    return this.day.day === this.wins;
  }
  get collection() {
    return [...this.designs];
  }
  refresh() {
    this.day = dayTask();
  }
  save(b, collect = false) {
    if (!validBuild(b)) return;
    this.build = { course: b.course, design: b.design };
    if (collect) this.designs = [b.design, ...this.designs.filter((d) => d !== b.design)].slice(0, 6);
    try {
      (this.store ?? __memStore).setItem(
        this.key,
        JSON.stringify({ build: this.build, designs: this.designs, wins: this.wins, medals: this.medals })
      );
    } catch {
    }
  }
  complete(course, bricks2, boosts, hits2) {
    if (course !== this.daily.course || this.done || ![bricks2 >= 40, boosts >= 4, hits2 <= 1][this.daily.task])
      return false;
    this.wins = this.daily.day;
    this.medals++;
    this.save(this.build);
    return true;
  }
};

// ai-game-jimu/src/rally/Road.ts
var SCENERY_SPAN = 80;
var VENTS = [
  { distance: 24, x: -18, scale: 1.08 },
  { distance: 58, x: 15.7, scale: 0.79 }
];
var profiles = [
  [
    [10, 0],
    [38, 6],
    [90, -5.8],
    [145, 6.5],
    [201, -6.1],
    [258, 6],
    [310, -5.7],
    [346, 0]
  ],
  [
    [10, 0],
    [32, -4.5],
    [70, 5],
    [108, -5.2],
    [146, 5.1],
    [184, -5.3],
    [222, 5],
    [260, -4.8],
    [298, 5.1],
    [329, -3.1],
    [346, 0]
  ],
  // Exit the first switchback before the left-hand speed strip comes into view.
  [
    [10, 0],
    [32, 4.9],
    [55, -2.45],
    [76, 3.95],
    [117, -5.4],
    [146, 3.9],
    [171, -4.1],
    [209, 5.9],
    [237, -3],
    [260, 3.5],
    [293, -6],
    [327, 4.5],
    [346, 0]
  ]
];
function sample(d, course, heading) {
  if (course === void 0 || d <= 10 || d >= 346) return 0;
  const profile = profiles[course];
  if (!profile) return 0;
  for (let i = 1; i < profile.length; i++) {
    const next = profile[i];
    if (d > next[0]) continue;
    const prev = profile[i - 1];
    const rate = Math.PI / (next[0] - prev[0]);
    const angle = (d - prev[0]) * rate;
    const half = (next[1] - prev[1]) / 2;
    if (heading) return -Math.atan(half * rate * Math.sin(angle));
    return prev[1] + half * (1 - Math.cos(angle));
  }
  return 0;
}
function roadX(d, course) {
  return sample(d, course, false);
}
function roadYaw(d, course) {
  return sample(d, course, true);
}

// ai-game-jimu/src/rally/TourWorlds.ts
var worlds = [
  {
    name: "\u73CA\u745A\u6D77\u6E7E",
    color: "#4affea",
    ink: "#074365",
    sky: [13041658, 99051, 16773842, 13236735],
    sea: [1300678, 550856],
    road: [16772555, 16311751],
    rail: 16732998,
    mark: 16777215,
    castle: [162519, 49363]
  },
  {
    name: "\u8584\u8377\u96EA\u539F",
    color: "#bafff2",
    ink: "#15647b",
    sky: [14811131, 2534866, 16056319, 9175008],
    sea: [7074517, 2132666],
    road: [12909293, 11858403],
    rail: 761276,
    mark: 3511463,
    castle: [1607116, 2415273]
  },
  {
    name: "\u7425\u73C0\u6C99\u4E18",
    color: "#ffda6b",
    ink: "#743319",
    sky: [16770466, 16022860, 16770998, 16760497],
    sea: [16762215, 14644027],
    road: [16767654, 16174491],
    rail: 12931631,
    mark: 16776930,
    castle: [13654054, 15895348]
  },
  {
    name: "\u7194\u5CA9\u5CE1\u8C37",
    color: "#ff994f",
    ink: "#5a1839",
    sky: [16751975, 8922192, 16768691, 16747651],
    sea: [16742182, 10954553],
    road: [6771314, 6310249],
    rail: 16732956,
    mark: 16767621,
    castle: [10164807, 16733733]
  },
  {
    name: "\u6A31\u82B1\u6D77\u5CB8",
    color: "#ffbcd9",
    ink: "#712851",
    sky: [16771299, 11502042, 16770782, 15576575],
    sea: [16229565, 8416202],
    road: [16769258, 16635615],
    rail: 15087976,
    mark: 16777215,
    castle: [13512036, 16743828]
  },
  {
    name: "\u6781\u591C\u51B0\u5DDD",
    color: "#74edff",
    ink: "#10296a",
    sky: [5673930, 1053512, 14350079, 7727866],
    sea: [1468600, 1451347],
    road: [4684974, 4289446],
    rail: 1887203,
    mark: 13368319,
    castle: [3492286, 51444]
  },
  {
    name: "\u7FE1\u7FE0\u96E8\u6797",
    color: "#a1fa68",
    ink: "#105436",
    sky: [15925200, 1152919, 16775113, 10288070],
    sea: [3587713, 879461],
    road: [13623209, 12900254],
    rail: 554838,
    mark: 16383959,
    castle: [753761, 5356370]
  },
  {
    name: "\u661F\u4E91\u4E4B\u5DC5",
    color: "#e7adff",
    ink: "#411c79",
    sky: [10048457, 1051705, 16047359, 5693183],
    sea: [4661885, 1380158],
    road: [4866438, 4471931],
    rail: 15028982,
    mark: 6879999,
    castle: [7810773, 14498771]
  }
];
function tourWorld(index) {
  return index === void 0 ? void 0 : worlds[index];
}
function cssHex(rgb) {
  return "#" + rgb.toString(16).padStart(6, "0");
}

// ai-game-jimu/src/rally/TourStages.ts
var chassisNames = ["\u6807\u51C6", "\u7ADE\u901F", "\u5BFB\u5B9D", "\u7279\u6280"];
var chassisHints = [
  "\u5747\u8861\u64CD\u63A7\uFF0C\u9002\u5408\u521D\u6B21\u6311\u6218",
  "\u5C94\u8DEF\u63D0\u901F\uFF0C\u6536\u96C6\u8303\u56F4\u7565\u7A84",
  "\u5C94\u8DEF\u591A\u91D1\u7816\uFF0C\u8F66\u901F\u7565\u6162",
  "\u7279\u6280\u524D\u7565\u6162\uFF0C\u843D\u5730\u52A0\u901F\u66F4\u4E45"
];
var moduleNames = [
  ["\u5F39\u7C27", "\u5BBD\u80CE", "\u6ED1\u7FD4\u7FFC", "\u6D6E\u7B52", "\u6DA1\u8F6E", "\u78C1\u94C1"],
  ["\u706B\u7BAD\u5F39\u7C27", "\u75BE\u98CE\u5BBD\u80CE", "\u7834\u98CE\u6ED1\u7FD4\u7FFC", "\u5FEB\u8247\u6D6E\u7B52", "\u6C2E\u6C14\u6DA1\u8F6E", "\u8F7B\u91CF\u78C1\u94C1"],
  ["\u63A2\u5B9D\u5F39\u7C27", "\u6DD8\u91D1\u5BBD\u80CE", "\u5BFB\u5B9D\u6ED1\u7FD4\u7FFC", "\u635E\u91D1\u6D6E\u7B52", "\u91C7\u77FF\u6DA1\u8F6E", "\u805A\u5B9D\u78C1\u94C1"],
  ["\u7FFB\u817E\u5F39\u7C27", "\u6F02\u79FB\u5BBD\u80CE", "\u65CB\u98CE\u6ED1\u7FD4\u7FFC", "\u6D6A\u82B1\u6D6E\u7B52", "\u87BA\u65CB\u6DA1\u8F6E", "\u56DE\u65CB\u78C1\u94C1"]
];
var raceSpeed = [1.8, 1.2, 2.1, 1.5, 2.5, 1.4];
var treasureBricks = [3, 4, 4, 5, 3, 5];
var trickSeconds = [1.4, 1.5, 1.6, 1.5, 1.8, 1.6];
var moduleHints = [
  ["\u65AD\u6865\u8D77\u8DF3", "\u6C99\u5730\u6293\u5730", "\u7A7A\u4E2D\u63D0\u901F", "\u6C34\u9053\u63D0\u901F", "\u51B2\u7EBF\u52A0\u901F", "\u81EA\u52A8\u5438\u91D1"],
  raceSpeed.map((v) => `\u5C94\u8DEF +${v} m/s`),
  treasureBricks.map((v) => `\u6CBF\u9014\u591A ${v} \u5757\u91D1\u7816`),
  trickSeconds.map((v) => `\u7279\u6280\u52A0\u901F +${v} \u79D2`)
];
var finish = { kind: "finish", value: 1 };
var bricks = (value) => ({ kind: "bricks", value });
var streak = (value) => ({ kind: "streak", value });
var gates = (value) => ({ kind: "boosts", value });
var hits = (value) => ({ kind: "hits", value });
var perfect = (value) => ({ kind: "perfect", value });
var parts2 = (value) => ({ kind: "parts", value });
var tricks = (value) => ({ kind: "tricks", value });
var time = (value) => ({ kind: "time", value });
var score = (value) => ({ kind: "score", value });
function goalLabel({ kind, value }) {
  switch (kind) {
    case "finish":
      return "\u62B5\u8FBE\u7EC8\u70B9";
    case "bricks":
      return `\u6536\u96C6${value}\u5757\u91D1\u7816`;
    case "streak":
      return `\u8FDE\u6536${value}\u5757\u91D1\u7816`;
    case "boosts":
      return `\u7A7F\u8FC7${value}\u9053\u7EFF\u95E8`;
    case "hits":
      return value ? `\u6700\u591A\u78B0\u649E${value}\u6B21` : "\u5168\u7A0B\u65E0\u4F24";
    case "perfect":
      return `\u5B8C\u7F8E\u62FC\u88C5${value}\u6B21`;
    case "parts":
      return `\u6309\u63A8\u8350\u88C5\u914D${value}\u6B21`;
    case "tricks":
      return `\u5B8C\u6210${value}\u6B21\u7279\u6280`;
    case "time":
      return `${value}\u79D2\u5185\u51B2\u7EBF`;
    case "score":
      return `\u62FF\u5230${value}\u5206`;
  }
}
function progress(stage, run, kind) {
  switch (kind) {
    case "finish":
      return Number(run.finished);
    case "streak":
      return run.maxStreak;
    case "perfect":
      return run.perfectCount;
    case "parts":
      return [...run.route].filter((p, i) => p === stage.route[i]).length;
    case "time":
      return Math.round(run.time * 100) / 100;
    default:
      return run[kind];
  }
}
function goalMet(stage, run, index) {
  const { kind, value } = stage.targets[index];
  const n = progress(stage, run, kind);
  return kind === "time" || kind === "hits" ? n <= value : n >= value;
}
function goalProgress(stage, run, index) {
  const { kind, value } = stage.targets[index];
  const n = progress(stage, run, kind);
  if (kind === "finish") return run.finished ? "\u5DF2\u51B2\u7EBF" : "\u672A\u51B2\u7EBF";
  if (kind === "hits" && !value) return n ? "\u5DF2\u78B0\u649E" : "\u65E0\u4F24";
  if (kind === "time") return `${n.toFixed(run.over ? 2 : 1)}/${value}\u79D2`;
  return `${n}/${value}`;
}
function starsFor(stage, run) {
  if (!run.finished || run.crashed || !goalMet(stage, run, 0)) return 0;
  return 1 + Number(goalMet(stage, run, 1)) + Number(goalMet(stage, run, 2));
}
function freeRide(stage) {
  return {
    ...stage,
    targets: [finish, stage.targets[1], stage.targets[2]],
    goals: [goalLabel(finish), stage.goals[1], stage.goals[2]]
  };
}
var chapters = [
  // 珊瑚海湾
  [
    ["\u6D77\u87BA\u542F\u7A0B", "SWS", "\u4E2D\u53F3\u4E2D\u53F3\u4E2D\u5DE6", finish, bricks(35), perfect(2)],
    ["\u8D1D\u58F3\u6808\u6865", "WWW", "\u4E2D\u5DE6\u4E2D\u5DE6\u53F3\u4E2D", bricks(38), parts2(2), gates(6)],
    ["\u6CE1\u6CE1\u98DE\u5761", "SSS", "\u4E2D\u5DE6\u53F3\u4E2D\u4E2D\u53F3", tricks(1), perfect(1), streak(20)],
    ["\u73CA\u745A\u706F\u5854", "WSS", "\u4E2D\u53F3\u4E2D\u53F3\u5DE6\u4E2D", parts2(2), streak(15), tricks(3)],
    ["\u7EFF\u6CE2\u8FDE\u5ECA", "SSW", "\u4E2D\u53F3\u53F3\u4E2D\u4E2D\u5DE6", gates(5), bricks(44), perfect(3)],
    ["\u98CE\u5E06\u65F6\u523B", "WWS", "\u53F3\u4E2D\u4E2D\u5DE6\u5DE6\u4E2D", perfect(1), gates(5), time(36)],
    ["\u51B2\u6D6A\u5FEB\u7EBF", "WSW", "\u4E2D\u53F3\u53F3\u4E2D\u53F3\u4E2D", time(39), tricks(2), gates(6)],
    ["\u84DD\u6E7E\u676F", "SWW", "\u4E2D\u5DE6\u4E2D\u53F3\u53F3\u5DE6", hits(1), perfect(2), score(4050)]
  ],
  // 薄荷雪原
  [
    ["\u521D\u96EA\u6ED1\u9053", "WSW", "\u53F3\u4E2D\u4E2D\u53F3\u4E2D\u53F3", bricks(42), parts2(2), tricks(2)],
    ["\u4F01\u9E45\u8E0F\u677F", "SWS", "\u5DE6\u53F3\u4E2D\u5DE6\u4E2D\u53F3", tricks(2), perfect(2), time(35)],
    ["\u96EA\u6A47\u8FFD\u9010", "WSS", "\u53F3\u4E2D\u53F3\u4E2D\u5DE6\u4E2D", time(36), parts2(3), gates(6)],
    ["\u8584\u51B0\u957F\u5ECA", "SWW", "\u5DE6\u4E2D\u5DE6\u53F3\u53F3\u4E2D", hits(1), streak(22), tricks(3)],
    ["\u96EA\u82B1\u5DE5\u574A", "WWS", "\u53F3\u4E2D\u4E2D\u53F3\u5DE6\u53F3", perfect(2), bricks(54), gates(6)],
    ["\u6781\u5730\u5BFB\u5B9D", "WWW", "\u4E2D\u53F3\u4E2D\u5DE6\u53F3\u4E2D", streak(18), gates(5), bricks(72)],
    ["\u51B0\u6676\u56DE\u65CB", "SSS", "\u4E2D\u5DE6\u4E2D\u53F3\u5DE6\u53F3", gates(5), perfect(2), time(32)],
    ["\u8584\u8377\u676F", "SSW", "\u5DE6\u53F3\u4E2D\u53F3\u4E2D\u5DE6", score(4e3), tricks(3), hits(0)]
  ],
  // 琥珀沙丘
  [
    ["\u6D41\u6C99\u9A7F\u7AD9", "WWS", "\u53F3\u4E2D\u5DE6\u53F3\u5DE6\u4E2D", parts2(2), perfect(2), time(33)],
    ["\u6708\u7259\u6C99\u4E18", "SSS", "\u5DE6\u4E2D\u4E2D\u53F3\u5DE6\u53F3", time(33), tricks(3), gates(6)],
    ["\u9EC4\u91D1\u6CB3\u8C37", "WWW", "\u53F3\u5DE6\u5DE6\u4E2D\u4E2D\u5DE6", bricks(58), streak(28), perfect(3)],
    ["\u70ED\u98CE\u8DF3\u53F0", "SSW", "\u4E2D\u5DE6\u4E2D\u5DE6\u53F3\u5DE6", tricks(2), perfect(2), time(34)],
    ["\u8703\u697C\u8FF7\u9635", "WSW", "\u4E2D\u53F3\u53F3\u5DE6\u4E2D\u5DE6", gates(5), parts2(3), bricks(66)],
    ["\u9A7C\u94C3\u5C0F\u9053", "SWW", "\u5DE6\u53F3\u5DE6\u4E2D\u4E2D\u53F3", streak(20), hits(1), score(4400)],
    ["\u7425\u73C0\u77FF\u8F66", "SWS", "\u5DE6\u4E2D\u4E2D\u5DE6\u53F3\u5DE6", perfect(2), tricks(3), time(32)],
    ["\u7425\u73C0\u676F", "WSS", "\u5DE6\u4E2D\u53F3\u5DE6\u5DE6\u53F3", hits(0), bricks(52), perfect(3)]
  ],
  // 熔岩峡谷
  [
    ["\u70BD\u706B\u8D77\u6B65", "SSW", "\u4E2D\u53F3\u5DE6\u53F3\u4E2D\u5DE6", perfect(2), gates(5), bricks(55)],
    ["\u7194\u5CA9\u96A7\u9053", "SWW", "\u5DE6\u53F3\u4E2D\u5DE6\u5DE6\u53F3", hits(1), streak(25), perfect(3)],
    ["\u70C8\u7130\u98DE\u884C", "SSS", "\u5DE6\u4E2D\u53F3\u4E2D\u53F3\u5DE6", tricks(3), time(31), gates(6)],
    ["\u706B\u5C71\u6676\u6D1E", "WWW", "\u53F3\u5DE6\u5DE6\u53F3\u5DE6\u4E2D", bricks(62), tricks(2), score(4600)],
    ["\u9ED1\u66DC\u77F3\u6865", "WSS", "\u5DE6\u53F3\u53F3\u4E2D\u5DE6\u53F3", gates(6), perfect(2), time(31)],
    ["\u7EA2\u5CA9\u5DE5\u5382", "WSW", "\u53F3\u4E2D\u53F3\u5DE6\u5DE6\u53F3", parts2(3), bricks(58), hits(0)],
    ["\u5CA9\u6D46\u5012\u8BA1\u65F6", "SWS", "\u4E2D\u53F3\u5DE6\u53F3\u53F3\u4E2D", time(32), tricks(2), perfect(3)],
    ["\u8D64\u7130\u676F", "WWS", "\u5DE6\u53F3\u4E2D\u53F3\u5DE6\u53F3", score(4200), perfect(3), hits(0)]
  ],
  // 樱花海岸
  [
    ["\u6A31\u82B1\u8F66\u7AD9", "SWW", "\u4E2D\u5DE6\u53F3\u5DE6\u4E2D\u5DE6", parts2(3), perfect(2), streak(28)],
    ["\u843D\u82F1\u5C0F\u5F84", "WSW", "\u4E2D\u53F3\u53F3\u5DE6\u5DE6\u53F3", streak(24), bricks(65), tricks(3)],
    ["\u7EB8\u9E22\u8E0F\u6D6A", "SWS", "\u4E2D\u5DE6\u53F3\u4E2D\u5DE6\u53F3", tricks(3), hits(1), time(31)],
    ["\u82B1\u706B\u96A7\u9053", "WWS", "\u53F3\u4E2D\u5DE6\u53F3\u53F3\u5DE6", gates(6), bricks(58), perfect(3)],
    ["\u6625\u98CE\u5FEB\u9012", "WSS", "\u5DE6\u53F3\u53F3\u5DE6\u5DE6\u4E2D", time(32), tricks(3), score(4300)],
    ["\u6A31\u8272\u5B9D\u7BB1", "WWW", "\u53F3\u5DE6\u5DE6\u4E2D\u5DE6\u53F3", bricks(68), parts2(3), gates(6)],
    ["\u98DE\u6A90\u8D70\u58C1", "SSS", "\u5DE6\u53F3\u53F3\u5DE6\u53F3\u4E2D", perfect(3), tricks(3), time(29)],
    ["\u82B1\u89C1\u676F", "SSW", "\u5DE6\u53F3\u5DE6\u53F3\u53F3\u4E2D", hits(0), streak(24), score(4400)]
  ],
  // 极夜冰川
  [
    ["\u6781\u591C\u54E8\u7AD9", "WWW", "\u5DE6\u53F3\u5DE6\u53F3\u4E2D\u5DE6", bricks(70), tricks(2), perfect(3)],
    ["\u51B0\u5C01\u88C2\u8C37", "SSW", "\u53F3\u5DE6\u53F3\u5DE6\u4E2D\u5DE6", hits(1), parts2(3), streak(30)],
    ["\u661F\u8F68\u6F02\u79FB", "WSS", "\u53F3\u4E2D\u5DE6\u53F3\u5DE6\u53F3", tricks(3), score(4300), gates(6)],
    ["\u6781\u5149\u5DE5\u5382", "WWS", "\u4E2D\u53F3\u5DE6\u53F3\u53F3\u5DE6", perfect(3), bricks(61), time(30)],
    ["\u51B0\u955C\u56DE\u5ECA", "SWW", "\u53F3\u5DE6\u4E2D\u53F3\u5DE6\u53F3", gates(6), perfect(2), streak(25)],
    ["\u6697\u591C\u7834\u51B0", "SSS", "\u53F3\u5DE6\u4E2D\u5DE6\u53F3\u5DE6", time(29), tricks(3), hits(0)],
    ["\u96EA\u539F\u5B9D\u5E93", "WSW", "\u5DE6\u4E2D\u5DE6\u53F3\u53F3\u5DE6", streak(28), perfect(3), bricks(70)],
    ["\u5317\u6781\u661F\u676F", "SWS", "\u53F3\u5DE6\u5DE6\u53F3\u53F3\u5DE6", hits(0), parts2(3), time(29)]
  ],
  // 翡翠雨林
  [
    ["\u7FE1\u7FE0\u6811\u5C4B", "WSS", "\u53F3\u5DE6\u5DE6\u53F3\u53F3\u4E2D", score(4350), tricks(3), perfect(3)],
    ["\u85E4\u8513\u6F02\u6D41", "WWS", "\u4E2D\u5DE6\u53F3\u5DE6\u53F3\u5DE6", tricks(3), streak(28), hits(0)],
    ["\u91D1\u7FBD\u8679\u6865", "SSW", "\u53F3\u5DE6\u4E2D\u5DE6\u5DE6\u53F3", time(29), perfect(3), gates(6)],
    ["\u96E8\u6797\u593A\u5B9D", "WWW", "\u5DE6\u53F3\u53F3\u4E2D\u53F3\u5DE6", bricks(73), streak(35), tricks(3)],
    ["\u7011\u5E03\u6808\u9053", "SWS", "\u53F3\u5DE6\u53F3\u5DE6\u5DE6\u53F3", hits(0), parts2(3), score(4400)],
    ["\u795E\u6728\u5DE5\u574A", "WSW", "\u5DE6\u53F3\u5DE6\u4E2D\u53F3\u5DE6", perfect(3), bricks(66), gates(6)],
    ["\u4E91\u7AEF\u7D22\u6865", "SSS", "\u53F3\u5DE6\u5DE6\u53F3\u4E2D\u5DE6", gates(6), tricks(3), time(28)],
    ["\u7FE0\u7389\u676F", "SWW", "\u53F3\u5DE6\u5DE6\u53F3\u5DE6\u53F3", streak(24), perfect(3), hits(0)]
  ],
  // 星云之巅
  [
    ["\u661F\u5C18\u6E2F\u53E3", "WSW", "\u4E2D\u5DE6\u5DE6\u53F3\u5DE6\u53F3", parts2(3), streak(30), gates(6)],
    ["\u6708\u9762\u8FDE\u8DF3", "SWS", "\u5DE6\u53F3\u53F3\u5DE6\u53F3\u5DE6", tricks(3), hits(0), time(28)],
    ["\u94F6\u6CB3\u77FF\u9053", "WWW", "\u4E2D\u5DE6\u53F3\u5DE6\u5DE6\u53F3", bricks(74), perfect(3), score(4700)],
    ["\u5F15\u529B\u98CE\u66B4", "SSW", "\u5DE6\u53F3\u5DE6\u53F3\u53F3\u5DE6", hits(0), tricks(3), streak(25)],
    ["\u5149\u73AF\u5DE5\u5382", "WWS", "\u5DE6\u53F3\u53F3\u5DE6\u4E2D\u5DE6", perfect(3), gates(6), bricks(65)],
    ["\u6D41\u661F\u96E8", "WSS", "\u5DE6\u4E2D\u53F3\u5DE6\u53F3\u5DE6", time(28), perfect(3), tricks(3)],
    ["\u661F\u4E91\u6F29\u6DA1", "SWW", "\u53F3\u5DE6\u53F3\u5DE6\u53F3\u5DE6", gates(6), score(4500), streak(25)],
    ["\u661F\u5DC5\u603B\u51B3\u8D5B", "SSS", "\u5DE6\u53F3\u5DE6\u53F3\u5DE6\u53F3", time(27), perfect(3), hits(0)]
  ]
];
var courses2 = [0, 1, 0, 2, 0, 1, 0, 2];
var stages = chapters.flatMap(
  (events, world) => events.map(([title, route, gates2, ...targets], i) => {
    const id = world * 8 + i;
    return {
      id,
      world,
      title,
      course: courses2[world],
      route,
      speed: (920 + id * 5) / 1e3,
      lanes: [...gates2].map((c) => ("\u5DE6\u4E2D\u53F3".indexOf(c) - 1) * 4),
      targets,
      goals: targets.map(goalLabel),
      tips: [...route].map((p, j) => moduleAt(j, p).name)
    };
  })
);

// ai-game-jimu/src/rally/RallyRun.ts (v4.0.0 Active Driving & Vehicular Combat)
var LENGTH = 366;
var NITRO_MAX = 100;
var NITRO_START = 45;
var NITRO_DRAIN_PER_SEC = 28;
var NITRO_SPEED_MULT = 1.48;
var BRAKE_SPEED_MULT = 0.56;
var NITRO_BRICK_GAIN = 4;
var NITRO_BOOST_GAIN = 22;
var NITRO_GATE_GAIN = 18;
var NITRO_NEAR_MISS_GAIN = 16;
var NITRO_SMASH_BRICKS = 8;
var TAKEDOWN_BRICKS = 15;
var JUMP_DURATION = 0.65;
var JUMP_COOLDOWN = 3.5;
var JUMP_COOLDOWN_SPRING = 2.8;
var MISSILE_COOLDOWN = 4.5;
var MISSILE_COOLDOWN_ROCKET = 3.6;
var RIVAL_ROSTER = [
  { id: 0, nameZh: "烈焰号", nameEn: "Blaze", color: 16739098, accent: 16769075, startD: 7.5, startX: -3.8, pace: 0.96 },
  { id: 1, nameZh: "苍穹号", nameEn: "Cobalt", color: 1480959, accent: 7340031, startD: 13.0, startX: 3.8, pace: 1.01 },
  { id: 2, nameZh: "毒牙号", nameEn: "Venom", color: 10170623, accent: 8191800, startD: 18.5, startX: -0.2, pace: 1.06 }
];
var GATES = [32, 146, 260];
var FIT = { approach: 26, begin: 15, end: 8, stop: 5 };
var fitFraction = (distance) => clamp((FIT.approach - distance) / (FIT.approach - FIT.stop), 0, 1);
var BRIDGE = { launch: 18, near: 20, far: 34, land: 37, merge: 54 };
var TRICK = { open: 8, close: 24, points: 100 };
var sideOfSpring = (index) => index === 1 ? 1 : -1;
var lanePart = (index, side) => side === sideOfSpring(index) ? "spring" : "wide";
var clamp = (n, min, max) => Math.min(max, Math.max(min, n));
function jumpHeight(d) {
  const u = clamp((d - BRIDGE.launch) / (BRIDGE.land - BRIDGE.launch), 0, 1);
  return 4 * 3.8 * u * (1 - u);
}
var CASTLE = 359;
var FENCES = [68, 87];
var LANE = 4;
var EDGE = 5.85;
var INNER = 1.5;
var ROW_MARGIN = 1.1;
var BARRIER_RADIUS = 1.95;
var EXIT = 47;
var openings = [
  [0, 1, 0, -1, 0, 1],
  [1, 0, -1, 0, 1, -1],
  [-1, 1, 1, -1, -1, 1]
];
function gateLane(course, stage, row, tour) {
  const i = stage * 2 + row;
  return tour ? tour.lanes[i] : openings[course][i] * LANE;
}
function crossedLane(x, open) {
  return Math.abs(x - open) <= LANE - BARRIER_RADIUS ? open : LANE * nearestLane(x);
}
function nearestLane(x) {
  return x < -LANE / 2 ? -1 : x > LANE / 2 ? 1 : 0;
}
function flight(d, stage, modern) {
  const height = jumpHeight(d);
  if (!modern) return height;
  if (stage === 1) return Math.min(3.5, height * 1.65);
  return stage === 2 ? height * 0.65 : height;
}
function courseItems(build = { course: 0, design: STOCK }, tour, chassis = 0) {
  const items = [];
  const place = (d, x, kind = "brick", y = 0) => items.push({ kind, d, x, y, used: false });
  for (let i = 0; i < 5; i++) place(6 + i * 3, 0);
  GATES.forEach((gate, i) => {
    const s = sideOfSpring(i);
    const bonus = (part, slot) => tour ? (tour.route[i] === part ? 3 : 0) + (chassis === 2 ? treasureBricks[i * 2 + slot] : 0) : 0;
    const airCount = 9 + bonus("S", 0), groundCount = 17 + bonus("W", 1);
    for (let j = 0; j < airCount; j++) {
      const offset = 6 + 40 * j / (airCount - 1);
      place(gate + offset, s * 3.5, "brick", flight(offset, i, !!build));
    }
    for (let j = 0; j < groundCount; j++) {
      const offset = 5 + (tour ? 41 : 44) * j / (groundCount - 1);
      const wave = Math.sin((offset - 5) * Math.PI / (21 - (build?.course ?? 0) * 2));
      place(gate + offset, -s * (3.5 + wave * (1.3 + i * 0.25)));
    }
    if (build) {
      FENCES.forEach((offset, row) => {
        const open = gateLane(build.course, i, row, tour);
        for (const x of [-LANE, 0, LANE]) place(gate + offset, x, x === open ? "boost" : "barrier");
        for (let j = 1; j <= 3; j++) place(gate + offset - j * 3, open);
      });
      if (i === 2) for (let j = 0; j < 4; j++) place(gate + 91 + j * 2.4, gateLane(build.course, i, 1, tour));
      return;
    }
    const dir = i === 2 ? -1 : 1;
    place(gate + 63, 0, "barrier");
    place(gate + 67, -dir * 3.7, "boost");
    for (let j = 0; j < 5; j++) place(gate + 69 + j * 3.2, dir * (j - 2) * 1.78);
    place(gate + 84, -dir * 3.6, "barrier");
    if (i !== 0) place(gate + 84, 0, "barrier");
    place(gate + 90, dir * 3.6, "boost");
    if (i === 2) for (let j = 0; j < 4; j++) place(gate + 94 + 3 * j, 3.6 * dir);
  });
  return items.sort((a, b) => a.d - b.d);
}
var RallyRun = class {
  constructor(notify = () => {
  }, automatic = false, build = { course: 0, design: STOCK }, stage, chassis = 0) {
    this.notify = notify;
    this.automatic = automatic;
    this.build = build;
    this.stage = stage;
    this.chassis = chassis;
    __publicField(this, "items");
    __publicField(this, "boosts", 0);
    __publicField(this, "smashed", 0);
    __publicField(this, "smashAge", 0);
    __publicField(this, "glide", 0);
    __publicField(this, "exitTarget", null);
    __publicField(this, "nextFence", 0);
    __publicField(this, "x", 0);
    __publicField(this, "yaw", 0);
    __publicField(this, "d", 0);
    __publicField(this, "air", 0);
    __publicField(this, "speed", 0);
    __publicField(this, "time", 0);
    __publicField(this, "bricks", 0);
    __publicField(this, "hits", 0);
    __publicField(this, "streak", 0);
    __publicField(this, "maxStreak", 0);
    __publicField(this, "boost", 0);
    __publicField(this, "slow", 0);
    __publicField(this, "route", "");
    __publicField(this, "part", null);
    __publicField(this, "lane", null);
    __publicField(this, "pending", null);
    __publicField(this, "tuned", false);
    __publicField(this, "lastPerfect", false);
    __publicField(this, "perfectCount", 0);
    __publicField(this, "tricks", 0);
    __publicField(this, "trickStart", -1);
    __publicField(this, "target", 0);
    __publicField(this, "bank", 0);
    __publicField(this, "nextItem", 0);
    __publicField(this, "repaired", false);
    // v4.0.0 Active Driving & Vehicular Combat state
    __publicField(this, "nitro", NITRO_START);
    __publicField(this, "nitroActive", false);
    __publicField(this, "braking", false);
    __publicField(this, "driftCharge", 0);
    __publicField(this, "nitroInput", false);
    __publicField(this, "brakeInput", false);
    __publicField(this, "steerAxis", 0);
    __publicField(this, "missileCooldown", 0);
    __publicField(this, "jumpCooldown", 0);
    __publicField(this, "jumpTimer", 0);
    __publicField(this, "nearMisses", 0);
    __publicField(this, "barriersSmashed", 0);
    __publicField(this, "takedowns", 0);
    __publicField(this, "rivals", []);
    __publicField(this, "missiles", []);
    __publicField(this, "lastCombatBurst", null);
    __publicField(this, "nextMissileId", 1);
    __publicField(this, "nearMissedItems", /* @__PURE__ */ new Set());
    __publicField(this, "rivalNearMissCooldown", /* @__PURE__ */ new Map());
    if (stage && build?.course !== stage.course)
      this.build = { course: stage.course, design: build?.design ?? STOCK };
    this.items = courseItems(this.build, stage, chassis);
    if (this.build) {
      this.rivals = RIVAL_ROSTER.map((spec) => ({
        id: spec.id,
        nameZh: spec.nameZh,
        nameEn: spec.nameEn,
        color: spec.color,
        accent: spec.accent,
        x: spec.startX,
        d: spec.startD,
        air: 0,
        yaw: 0,
        speed: 7.5,
        laneTarget: spec.startX,
        pace: spec.pace,
        wrecked: false,
        wreckAge: 0,
        nearMissed: false
      }));
    }
  }
  get hasRocketBooster() {
    return !!this.build && (this.build.design[8] === "3" || this.turbine);
  }
  get hasSpringBoost() {
    return this.part === "spring" || this.route[0] === "S";
  }
  get missileMaxCooldown() {
    return this.hasRocketBooster ? MISSILE_COOLDOWN_ROCKET : MISSILE_COOLDOWN;
  }
  get jumpMaxCooldown() {
    return this.hasSpringBoost ? JUMP_COOLDOWN_SPRING : JUMP_COOLDOWN;
  }
  get canFireMissiles() {
    return !!this.build && !this.over && !this.crashed && this.missileCooldown <= 0;
  }
  get canManualJump() {
    return !this.over && !this.crashed && this.jumpCooldown <= 0 && this.jumpTimer <= 0 && this.air <= 0.05;
  }
  get raceRank() {
    if (!this.rivals.length) return 1;
    let rank = 1;
    for (const r of this.rivals) {
      if (!r.wrecked && r.d > this.d) rank++;
    }
    return rank;
  }
  get totalRacers() {
    return 1 + this.rivals.length;
  }
  addNitro(amount) {
    if (amount <= 0) return;
    this.nitro = clamp(this.nitro + amount, 0, NITRO_MAX);
  }
  setNitro(active) {
    this.nitroInput = active;
    if (!active) this.nitroActive = false;
  }
  setBrake(active) {
    this.brakeInput = active;
    if (!active) this.braking = false;
  }
  setSteerAxis(axis) {
    if (this.steerAxis !== 0 && axis === 0 && this.waitingGate < 0 && !this.over) {
      const settle = clamp(this.x + this.yaw * 0.42, -EDGE, EDGE);
      if (this.build && this.lane) {
        if (this.targetLane !== null) this.exitTarget = settle;
        else this.target = this.lane * clamp(settle * this.lane, INNER, 5.75);
      } else {
        this.target = settle;
      }
    }
    this.steerAxis = axis;
  }
  fireMissiles() {
    if (!this.canFireMissiles) return false;
    this.missileCooldown = this.missileMaxCooldown;
    const lockedRivals = /* @__PURE__ */ new Set();
    const lockedItems = /* @__PURE__ */ new Set();
    const baseSpeed = Math.max(this.speed + 34, 48);
    for (const side of [-1, 1]) {
      const originX = clamp(this.x + side * 0.85, -EDGE, EDGE);
      let bestRival = null;
      let bestRivalScore = Infinity;
      for (const r of this.rivals) {
        if (r.wrecked || lockedRivals.has(r.id)) continue;
        const dd = r.d - this.d;
        if (dd < 1.5 || dd > 64) continue;
        const sc = dd + Math.abs(r.x - originX) * 2.2;
        if (sc < bestRivalScore) {
          bestRivalScore = sc;
          bestRival = r;
        }
      }
      let bestItemIdx = null;
      let bestItemScore = Infinity;
      for (let i = this.nextItem; i < this.items.length; i++) {
        const it = this.items[i];
        if (it.d > this.d + 64) break;
        if (it.used || it.kind !== "barrier" || lockedItems.has(i)) continue;
        const dd = it.d - this.d;
        if (dd < 1.5) continue;
        const sc = dd + Math.abs(it.x - originX) * 2.4;
        if (sc < bestItemScore) {
          bestItemScore = sc;
          bestItemIdx = i;
        }
      }
      let targetRivalId = null;
      let targetItemIndex = null;
      if (bestRival && (bestItemIdx === null || bestRivalScore <= bestItemScore + 6)) {
        targetRivalId = bestRival.id;
        lockedRivals.add(bestRival.id);
      } else if (bestItemIdx !== null) {
        targetItemIndex = bestItemIdx;
        lockedItems.add(bestItemIdx);
      }
      this.missiles.push({
        id: this.nextMissileId++,
        x: originX,
        y: this.air + 0.95,
        d: this.d + 1.5,
        speed: baseSpeed,
        age: 0,
        alive: true,
        targetRivalId,
        targetItemIndex
      });
    }
    this.notify("missileFire");
    return true;
  }
  triggerJump() {
    if (!this.canManualJump) return false;
    this.jumpTimer = JUMP_DURATION;
    this.jumpCooldown = this.jumpMaxCooldown;
    this.notify("manualJump");
    return true;
  }
  get queuedLane() {
    return this.exitTarget === null ? null : nearestLane(this.exitTarget);
  }
  get innerLine() {
    return !!this.build && !!this.lane && this.exitTarget === null && this.target * this.lane === INNER;
  }
  get wheels() {
    return [4, 3, 1, 0][this.hits];
  }
  get power() {
    return 1 + Number(this.bricks >= 36) + Number(this.boosts >= 4);
  }
  get targetLane() {
    if (!this.build || this.nextFence >= this.route.length * 2) return null;
    const stage = Math.floor(this.nextFence / 2), row = this.nextFence % 2;
    return GATES[stage] + FENCES[row] - this.d > 26 ? null : gateLane(this.build.course, stage, row, this.stage);
  }
  get guidance() {
    const lane = this.targetLane;
    if (lane !== null) return lane < 0 ? "\u2190 \u8D70\u5DE6\u4FA7\u7EFF\u95E8" : lane > 0 ? "\u8D70\u53F3\u4FA7\u7EFF\u95E8 \u2192" : "\u70B9\u5C4F\u5E55\u4E2D\u95F4 \xB7 \u8D70\u4E2D\u95E8";
    return this.build && this.d > 347 ? this.smashed ? "\u57CE\u5821\u51FB\u7834\uFF01" : "\u51B2\u7834\u79EF\u6728\u57CE\u5821\uFF01" : "";
  }
  get currentTerrain() {
    return this.route.length - 1;
  }
  get magnet() {
    return !!this.build && this.route[2] === "W";
  }
  get turbine() {
    return !!this.build && this.route[2] === "S";
  }
  get float() {
    return !!this.build && this.route[1] === "W";
  }
  get wings() {
    return !!this.build && this.route[1] === "S";
  }
  get waitingGate() {
    const i = this.route.length;
    return i < GATES.length && this.d >= GATES[i] - FIT.approach ? i : -1;
  }
  get fitDistance() {
    return (GATES[this.route.length] ?? Infinity) - this.d;
  }
  get inWindow() {
    return !!this.build && this.waitingGate >= 0 && this.fitDistance <= FIT.begin && this.fitDistance >= FIT.end;
  }
  get perfectPending() {
    return this.tuned && !!this.pending;
  }
  get trickName() {
    if (!this.lane || !this.build || this.automatic || this.over || this.offset >= BRIDGE.land) return "";
    return (this.part === "spring" ? ["\u540E\u7A7A\u7FFB", "\u4FA7\u7A7A\u7FFB", "\u87BA\u65CB\u7FFB"] : ["\u7529\u5C3E", "\u6C34\u6F02", "\u78C1\u529B\u6F02\u79FB"])[this.currentTerrain];
  }
  get trickArmed() {
    return this.trickStart >= 0;
  }
  get trickPoints() {
    const i = this.currentTerrain;
    return TRICK.points + (this.stage && i >= 0 && this.stage.route[i] === this.route[i] ? 120 : 0);
  }
  get canTrick() {
    return !!this.trickName && !this.trickArmed && this.offset >= TRICK.open && this.offset <= TRICK.close;
  }
  get trickProgress() {
    if (!this.trickArmed) return 0;
    return clamp((this.offset - this.trickStart) / (BRIDGE.land - this.trickStart), 0, 1);
  }
  trick() {
    if (!this.canTrick) return false;
    this.trickStart = Math.max(this.part === "spring" ? BRIDGE.launch : 12, this.offset);
    this.notify("trick");
    return true;
  }
  get offset() {
    return this.route.length ? this.d - GATES[this.route.length - 1] : -100;
  }
  get onSand() {
    return this.part === "wide" && this.offset >= 12 && this.offset < BRIDGE.merge;
  }
  get finished() {
    return this.d >= LENGTH;
  }
  get crashed() {
    return this.hits >= 3;
  }
  get canRepair() {
    return !!this.stage && !this.repaired && this.crashed && !this.finished && !this.tourFailure;
  }
  repairWheel() {
    if (!this.canRepair) return false;
    this.repaired = true;
    this.hits = 2;
    this.slow = 0.9;
    return true;
  }
  get tourFailure() {
    const main = this.stage?.targets[0];
    if (main?.kind === "time" && Math.round(this.time * 100) > main.value * 100) return "\u8D85\u65F6";
    if (main?.kind === "hits" && this.hits > main.value) return "\u78B0\u649E\u8D85\u9650";
    return "";
  }
  get over() {
    return this.finished || this.crashed || !!this.tourFailure;
  }
  get score() {
    return Math.round(
      this.bricks * 20 + this.bank + (this.finished ? Math.max(0, 60 - this.time) * 38 + (3 - this.hits) * 100 : 0)
    );
  }
  get result() {
    return {
      seconds: Math.round(this.time * 100) / 100,
      bricks: this.bricks,
      hits: this.hits,
      score: this.score,
      route: this.route,
      ...this.build ? { build: { ...this.build } } : {}
    };
  }
  choose(side) {
    if (this.pending && (side === this.pending || this.fitDistance < FIT.stop)) return;
    if (this.waitingGate >= 0 && !this.automatic && !this.over) {
      this.tuned = !this.pending && this.inWindow;
      this.pending = side;
      this.target = side * 3.5;
    }
  }
  tapLane(side) {
    if (this.waitingGate >= 0) {
      if (side) this.choose(side);
    } else this.steer(side * (this.build ? LANE : 3.5));
  }
  steer(x) {
    if (this.waitingGate >= 0 && Math.abs(x) >= 1.1) {
      this.choose(x < 0 ? -1 : 1);
      return;
    }
    const target = clamp(x, -EDGE, EDGE);
    if (this.build && this.lane) {
      if (this.targetLane !== null) this.exitTarget = target;
      else this.target = this.lane * clamp(target * this.lane, INNER, 5.75);
    } else this.target = target;
  }
  // Substeps keep input response, landing and swept pickup tests stable on slower phones.
  advance(seconds) {
    while (seconds > 1e-8 && !this.over) {
      const dt = Math.min(seconds, 1 / 90);
      this.step(dt);
      seconds -= dt;
    }
  }
  get slot() {
    return this.currentTerrain * 2 + Number(this.part === "wide");
  }
  tourSpeed(stage, base) {
    if (this.lane) {
      if (stage.route[this.currentTerrain] === this.route[this.currentTerrain]) {
        if (this.onSand) base += 5.7;
        else if (this.air > 0) base += 2.8;
      }
      if (this.chassis === 2) base -= 0.55;
      if (this.chassis === 3 && this.offset < BRIDGE.land && !this.trickArmed) base -= 0.8;
    }
    const racing = this.chassis === 1 && this.lane ? raceSpeed[this.slot] : 0;
    const speed = base * stage.speed + racing + (this.boost ? 3 : 0);
    if (this.targetLane !== null) return Math.min(speed, stage.course === 1 ? 13.6 : 14.8);
    return Math.min(speed, 18.5);
  }
  step(dt) {
    if (this.speed > 0.01 || this.d === 0 || this.stage?.targets[0].kind === "time") this.time += dt;
    if (this.tourFailure) return;
    const gate = this.waitingGate;
    if (gate >= 0 && this.automatic) this.pending = gate === 2 ? 1 : -1;
    const oldD = this.d;
    this.slow = Math.max(0, this.slow - dt);
    this.boost = Math.max(0, this.boost - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    if (this.steerAxis !== 0 && gate < 0) {
      if (this.build && this.lane) {
        if (this.targetLane !== null) {
          const baseExit = this.exitTarget ?? this.x;
          this.exitTarget = clamp(baseExit + this.steerAxis * 14.5 * dt, -EDGE, EDGE);
        } else {
          this.target = this.lane * clamp((this.target + this.steerAxis * 14.5 * dt) * this.lane, INNER, 5.75);
        }
      } else {
        this.target = clamp(this.x + this.steerAxis * 4.2, -EDGE, EDGE);
      }
    }
    const gateHold = gate >= 0 && !this.pending && this.fitDistance <= FIT.stop + 0.5;
    const wasNitro = this.nitroActive;
    const minIgnite = wasNitro ? 0.01 : 4;
    this.nitroActive = this.nitroInput && this.nitro >= minIgnite && !this.crashed && !gateHold;
    if (this.nitroActive) {
      this.nitro = clamp(this.nitro - NITRO_DRAIN_PER_SEC * dt, 0, NITRO_MAX);
      if (this.nitro <= 0) this.nitroActive = false;
      if (!wasNitro && this.nitroActive) this.notify("nitroStart");
    }
    this.braking = this.brakeInput && !this.nitroActive && !this.crashed && !gateHold;
    if (this.braking && Math.abs(this.yaw) > 0.22) {
      const gain = 10 * dt;
      this.driftCharge += gain;
      this.addNitro(gain);
    }
    const base = this.onSand ? 7.5 : this.part === "spring" && this.lane ? 10.6 : 8.3 + this.route.length * 0.36;
    let cruising = this.slow ? 3 : base + (this.boost ? 4.6 : 0);
    if (this.build && !this.slow) {
      const drive = base + (this.route[0] === "W" && this.onSand ? 0.65 : 0) + (this.float && this.onSand ? 0.8 : 0) + (this.turbine ? 2.5 : 0) + (this.wings && this.air ? 1.5 : 0);
      cruising = this.stage ? this.tourSpeed(this.stage, drive) : drive * courses[this.build.course].speed + (this.boost ? 3 : 0);
      if (this.hits === 2) cruising *= 0.89;
      if (this.nextFence === 0 && this.targetLane !== null && (this.stage ? this.stage.id < 3 : this.build.course === 0))
        cruising *= 0.76;
    }
    if (this.nitroActive) cruising *= NITRO_SPEED_MULT;
    else if (this.braking) cruising = Math.max(3.6, cruising * BRAKE_SPEED_MULT);
    this.speed += (cruising - this.speed) * (1 - Math.exp(-dt * (this.nitroActive ? 9 : this.braking ? 8 : 6)));
    if (gate >= 0 && !this.pending) {
      this.speed = Math.min(this.speed, Math.max(0, (this.fitDistance - FIT.stop) * 2));
    }
    this.d = Math.min(LENGTH, this.d + this.speed * dt);
    const aim = this.pending ? this.build && gate === 0 && this.d < 18 ? 0 : this.pending * 3.5 : this.target;
    const bounded = this.lane ? this.lane * clamp(aim * this.lane, INNER, 5.75) : aim;
    const delta = bounded - this.x;
    const extra = this.build && !this.lane && gate < 0 ? clamp((Math.abs(delta) - 3) / 1.5, 0, 1) : 0;
    const limit2 = 13 + 7 * extra;
    let move = clamp(delta * 10, -limit2, limit2);
    if (this.build?.course === 1 && !this.lane && gate < 0) {
      this.glide += (move - this.glide) * (1 - Math.exp(-dt * (this.route[0] === "W" ? 14 : 7)));
      move = this.glide;
    } else this.glide = 0;
    this.x += move * dt;
    if (Math.abs(this.x) > EDGE) {
      this.x = clamp(this.x, -EDGE, EDGE);
      this.glide = move = 0;
    }
    this.yaw += (clamp(move / 13, -1, 1) - this.yaw) * (1 - Math.exp(-dt * 10));
    if (gate >= 0 && this.pending && this.d >= GATES[gate]) {
      this.lane = this.pending;
      this.lastPerfect = this.perfectPending;
      this.tuned = false;
      if (this.lastPerfect) {
        this.perfectCount++;
        this.boost = 1.35;
      }
      this.pending = null;
      this.target = this.lane * 3.5;
      this.x = this.lane * clamp(this.lane * this.x, INNER, 5.75);
      this.part = lanePart(gate, this.lane);
      this.route += this.part === "spring" ? "S" : "W";
      this.addNitro(NITRO_GATE_GAIN);
      this.notify(this.part);
    }
    let bridgeAir = 0;
    if (this.lane) {
      const at = (offset) => oldD < GATES[this.route.length - 1] + offset && this.offset >= offset;
      if (this.part === "spring") {
        bridgeAir = flight(this.offset, this.currentTerrain, !!this.build);
        if (at(BRIDGE.launch)) this.notify("jump");
        if (at(BRIDGE.land)) this.notify("land");
      } else if (at(12)) this.notify("sand");
      if (this.trickArmed && at(BRIDGE.land)) {
        this.trickStart = -1;
        this.tricks++;
        this.bank += this.trickPoints;
        this.boost = 1.1 + (this.stage && this.chassis === 3 ? trickSeconds[this.slot] : 0);
        this.addNitro(16);
        this.notify("trickLand");
      }
      if (at(this.build ? EXIT : BRIDGE.merge)) {
        this.lane = null;
        if (!this.build) this.target = this.x;
        else if (this.exitTarget !== null) {
          this.target = this.exitTarget;
          this.exitTarget = null;
        }
      }
    }
    let manualAir = 0;
    if (this.jumpTimer > 0) {
      this.jumpTimer = Math.max(0, this.jumpTimer - dt);
      const u = 1 - this.jumpTimer / JUMP_DURATION;
      const peak = this.hasSpringBoost ? 3.5 : 2.85;
      manualAir = 4 * peak * u * (1 - u);
      if (this.jumpTimer === 0 && bridgeAir <= 0.01) this.notify("land");
    }
    this.air = Math.max(bridgeAir, manualAir);
    if (this.smashed) this.smashAge += dt;
    let crossed = null;
    if (this.build) {
      const stage = Math.floor(this.nextFence / 2), row = this.nextFence % 2;
      if (this.nextFence < 6 && this.d + ROW_MARGIN >= GATES[stage] + FENCES[row]) {
        crossed = crossedLane(this.x, gateLane(this.build.course, stage, row, this.stage));
        this.nextFence++;
      }
      if (!this.smashed && this.d >= CASTLE - 1.55) {
        this.smashed = this.power;
        this.bank += this.smashed * 150;
        this.notify("smash");
      }
    }
    while (this.nextItem < this.items.length) {
      const item = this.items[this.nextItem];
      const margin = item.kind === "brick" ? 0.35 : ROW_MARGIN;
      if (item.d > this.d + margin) break;
      this.nextItem++;
      if (item.used) continue;
      let radius = this.magnet ? 3.7 : this.build && this.route[0] === "W" ? 1.85 : this.onSand ? 1.65 : 1.4;
      if (this.stage && this.chassis === 1 && !this.magnet) radius -= 0.18;
      const missed = item.kind === "brick" ? Math.abs(this.x - item.x) > radius : this.build ? item.x !== crossed : Math.abs(this.x - item.x) > (item.kind === "barrier" ? BARRIER_RADIUS : 2);
      if (missed || Math.abs(this.air - item.y) > 1) {
        if (item.kind === "brick" && (!this.lane || item.x * this.lane > 0)) this.streak = 0;
        if (this.build && item.kind === "barrier" && !item.used && !this.nearMissedItems.has(item)) {
          const dx = Math.abs(this.x - item.x);
          const closePass = dx > BARRIER_RADIUS && dx <= BARRIER_RADIUS + 1.55;
          const cleanVault = this.air > 1 && dx <= BARRIER_RADIUS + 0.55;
          if (closePass || cleanVault) {
            this.nearMissedItems.add(item);
            this.nearMisses++;
            this.addNitro(NITRO_NEAR_MISS_GAIN);
            this.notify("nearMiss");
          }
        }
        continue;
      }
      item.used = true;
      if (item.kind === "barrier") {
        if (this.nitroActive) {
          this.barriersSmashed++;
          this.bricks += NITRO_SMASH_BRICKS;
          this.bank += 120;
          this.lastCombatBurst = { x: item.x, y: 0.9, d: item.d, color: 16726832, kind: "barrier" };
          this.notify("nitroSmash");
          continue;
        }
        if (this.slow > 0) continue;
        this.hits++;
        this.streak = this.boost = 0;
        this.slow = 0.9;
        this.notify("hit");
      } else if (item.kind === "boost") {
        this.boosts++;
        this.boost = this.build && this.route[0] === "S" ? 1.68 : 1.35;
        this.bank += 80;
        this.addNitro(NITRO_BOOST_GAIN);
        this.notify("boost");
      } else {
        this.bricks++;
        this.addNitro(NITRO_BRICK_GAIN);
        this.maxStreak = Math.max(this.maxStreak, ++this.streak);
        const chain = this.streak % 5 === 0;
        if (chain) this.bank += 50;
        this.notify(chain ? "bank" : "brick");
      }
    }
    this.stepRivals(dt);
    this.stepMissiles(dt);
  }
  stepRivals(dt) {
    if (!this.rivals.length || !this.build) return;
    const courseSpeed = this.stage ? this.stage.speed : courses[this.build.course].speed;
    for (const r of this.rivals) {
      const cd = this.rivalNearMissCooldown.get(r.id) ?? 0;
      if (cd > 0) this.rivalNearMissCooldown.set(r.id, Math.max(0, cd - dt));
      if (r.wrecked) {
        r.wreckAge += dt;
        continue;
      }
      if (r.d >= LENGTH) {
        r.speed = Math.max(0, r.speed - 14 * dt);
        continue;
      }
      const gap = r.d - this.d;
      const baseCruising = 9.4 * courseSpeed * r.pace;
      const band = gap > 36 ? -2.4 : gap < -26 ? 2.1 : 0;
      const targetSpeed = clamp(baseCruising + band, 6.8, 15.6);
      r.speed += (targetSpeed - r.speed) * (1 - Math.exp(-dt * 4));
      r.d = Math.min(LENGTH, r.d + r.speed * dt);
      let desiredX = r.laneTarget;
      const gateIdx = GATES.findIndex((g) => r.d >= g - 10 && r.d < g + EXIT);
      if (gateIdx >= 0) {
        const springSide = sideOfSpring(gateIdx);
        const prefersSpring = (r.id + gateIdx) % 2 === 0;
        const side = prefersSpring ? springSide : -springSide;
        desiredX = side * (3.1 + (r.id - 1) * 0.55);
        const off = r.d - GATES[gateIdx];
        r.air = prefersSpring && off >= BRIDGE.launch && off <= BRIDGE.land ? flight(off, gateIdx, true) : 0;
      } else {
        r.air = 0;
        let aimedFence = false;
        for (let s = 0; s < GATES.length; s++) {
          for (let row = 0; row < FENCES.length; row++) {
            const fd = GATES[s] + FENCES[row];
            if (fd > r.d - 1 && fd - r.d < 24) {
              desiredX = clamp(gateLane(this.build.course, s, row, this.stage) + (r.id - 1) * 0.55, -EDGE + 0.4, EDGE - 0.4);
              aimedFence = true;
              break;
            }
          }
          if (aimedFence) break;
        }
        if (!aimedFence) {
          desiredX = Math.sin(r.d * 0.055 + r.id * 2.1) * 3.9;
        }
      }
      r.laneTarget = clamp(desiredX, -EDGE + 0.45, EDGE - 0.45);
      const move = clamp((r.laneTarget - r.x) * 4.8, -8.5, 8.5);
      r.x = clamp(r.x + move * dt, -EDGE + 0.35, EDGE - 0.35);
      r.yaw += (clamp(move / 9, -1, 1) - r.yaw) * (1 - Math.exp(-dt * 8));
      const dd = Math.abs(r.d - this.d);
      const dx = Math.abs(r.x - this.x);
      const dy = Math.abs(r.air - this.air);
      if (dd < 2.6 && dx < 2.15 && dy < 1.35) {
        if (this.nitroActive) {
          this.takedownRival(r);
        } else {
          r.laneTarget = this.x >= 0 ? -4.4 : 4.4;
          r.x = clamp(r.x + (r.x >= this.x ? 1 : -1) * 1.4 * dt * 8, -EDGE + 0.35, EDGE - 0.35);
        }
      } else if (dd < 2.4 && dx >= 1.9 && dx <= 3.7 && dy < 1.8 && (this.rivalNearMissCooldown.get(r.id) ?? 0) <= 0) {
        r.nearMissed = true;
        this.rivalNearMissCooldown.set(r.id, 3.2);
        this.nearMisses++;
        this.addNitro(NITRO_NEAR_MISS_GAIN);
        this.notify("nearMiss");
      }
    }
  }
  takedownRival(r) {
    if (r.wrecked) return;
    r.wrecked = true;
    r.wreckAge = 0;
    this.takedowns++;
    this.bricks += TAKEDOWN_BRICKS;
    this.bank += 150;
    this.addNitro(18);
    this.lastCombatBurst = { x: r.x, y: r.air + 1.0, d: r.d, color: r.color, kind: "rival" };
    this.notify("takedown");
  }
  stepMissiles(dt) {
    if (!this.missiles.length) return;
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      if (!m.alive) {
        this.missiles.splice(i, 1);
        continue;
      }
      m.age += dt;
      m.d += m.speed * dt;
      if (m.age > 1.8 || m.d > LENGTH + 12) {
        m.alive = false;
        this.missiles.splice(i, 1);
        continue;
      }
      let aimX = null;
      if (m.targetRivalId !== null) {
        const target = this.rivals.find((r) => r.id === m.targetRivalId && !r.wrecked);
        if (target && target.d >= m.d - 1.5) aimX = target.x;
        else m.targetRivalId = null;
      }
      if (aimX === null && m.targetItemIndex !== null) {
        const item = this.items[m.targetItemIndex];
        if (item && !item.used && item.d >= m.d - 1.5) aimX = item.x;
        else m.targetItemIndex = null;
      }
      if (aimX !== null) {
        const steer = clamp((aimX - m.x) * 10, -18, 18);
        m.x = clamp(m.x + steer * dt, -EDGE, EDGE);
      }
      let hit = false;
      for (const r of this.rivals) {
        if (r.wrecked) continue;
        if (Math.abs(m.d - r.d) < 2.8 && Math.abs(m.x - r.x) < 2.25) {
          m.alive = false;
          hit = true;
          this.takedownRival(r);
          break;
        }
      }
      if (hit) {
        this.missiles.splice(i, 1);
        continue;
      }
      for (let j = this.nextItem; j < this.items.length; j++) {
        const item = this.items[j];
        if (item.d > m.d + 2.4) break;
        if (item.used || item.kind !== "barrier") continue;
        if (Math.abs(m.d - item.d) < 2.4 && Math.abs(m.x - item.x) < 2.25) {
          item.used = true;
          m.alive = false;
          this.barriersSmashed++;
          this.bricks += this.hasRocketBooster ? 7 : 5;
          this.bank += 90;
          this.addNitro(8);
          this.lastCombatBurst = { x: item.x, y: 0.9, d: item.d, color: 16734751, kind: "missile" };
          this.notify("missileHit");
          this.missiles.splice(i, 1);
          break;
        }
      }
    }
  }
};

// ai-game-jimu/src/rally/RaceTouch.ts
var RaceTouch = class {
  constructor() {
    __publicField(this, "contact");
  }
  begin(run, id, x, lane, pad) {
    this.contact = {
      id,
      start: x,
      origin: run.x,
      lane,
      pad,
      gate: run.waitingGate,
      route: run.route,
      dragged: false
    };
    if (lane !== null) {
      if (run.build) run.tapLane(lane);
      else run.steer(run.x + lane * 2.2);
    }
  }
  current(run) {
    const p = this.contact;
    if (p && (run.waitingGate !== p.gate || run.route !== p.route || run.over)) this.cancel();
    return this.contact;
  }
  held(run) {
    const lane = this.current(run)?.lane ?? null;
    if (lane !== null && run.innerLine && run.targetLane !== null) run.tapLane(lane);
    return lane;
  }
  move(run, id, x, width, touch) {
    const p = this.current(run);
    if (!p || p.id !== id) return;
    if (p.lane !== null) {
      if (!p.pad) return;
      const { leftEnd, rightStart } = p.pad;
      const lane = x < leftEnd + (p.lane === -1 ? 7 : -7) ? -1 : x > rightStart + (p.lane === 1 ? -7 : 7) ? 1 : 0;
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
    run.steer(p.origin + dx * 16 / range);
  }
  end(run, id, width) {
    const p = this.current(run);
    if (!p || p.id !== id) return;
    if (p.lane === null && !p.dragged) {
      const side = p.start < width / 2 ? -1 : 1;
      if (p.gate >= 0) run.choose(side);
      else run.tapLane(run.build && Math.abs(p.start / width - 0.5) < 1 / 6 ? 0 : side);
    }
    this.cancel();
  }
  cancel(id) {
    if (id === void 0 || this.contact?.id === id) this.contact = void 0;
  }
};

// ai-game-jimu/src/rally/Playtest.ts
var key = "block_squad_playtest_v2";
function empty() {
  return {
    firstAt: 0,
    firstDay: 0,
    starts: 0,
    finishes: 0,
    crashes: 0,
    firstWin: false,
    quickRetry: false,
    day1: false,
    day7: false,
    activeDay: 0,
    settledSeconds: 0,
    challengeStarts: 0
  };
}
var Playtest = class {
  constructor(store) {
    this.store = store;
    __publicField(this, "value", empty());
    try {
      const data = JSON.parse((store ?? __memStore).getItem(key) || "null");
      const fields = Object.keys(this.value);
      if (data && fields.every(
        (k) => typeof this.value[k] === "boolean" ? typeof data[k] === "boolean" : Number.isSafeInteger(data[k]) && data[k] >= 0
      )) {
        for (const k of fields) Object.assign(this.value, { [k]: data[k] });
      }
    } catch {
    }
  }
  save() {
    try {
      (this.store ?? __memStore).setItem(key, JSON.stringify(this.value));
    } catch {
    }
  }
  start(challenge) {
    const v = this.value, now = Date.now(), day = dayTask().day;
    if (v.starts === 0) {
      v.firstAt = now;
      v.firstDay = day;
    }
    if (v.starts === 1) v.quickRetry = now >= v.firstAt && now - v.firstAt <= 18e4;
    if (day === v.firstDay + 1) v.day1 = true;
    if (day === v.firstDay + 7) v.day7 = true;
    if (v.activeDay !== day) {
      v.activeDay = day;
      v.settledSeconds = 0;
    }
    if (challenge) v.challengeStarts++;
    v.starts++;
    this.save();
  }
  settle(win, seconds) {
    const v = this.value;
    if (win) v.finishes++;
    else v.crashes++;
    if (v.starts === 1) v.firstWin = win;
    if (Number.isFinite(seconds) && seconds >= 0) v.settledSeconds += Math.round(seconds);
    this.save();
  }
  get lines() {
    const v = this.value, day = dayTask().day;
    const yes = (b) => b ? "\u662F" : "\u5426";
    const returned = (n, b) => b ? "\u662F" : !v.starts || day <= v.firstDay + n ? "\u5F85\u89C2\u5BDF" : "\u5426";
    return [
      "\u5F00\u5C40 " + v.starts + "   \u51B2\u7EBF " + v.finishes + "   \u6563\u67B6 " + v.crashes,
      "\u9996\u5C40\u51B2\u7EBF " + (v.starts ? yes(v.firstWin) : "\u2014") + "   3 \u5206\u949F\u518D\u5F00 " + (v.starts > 1 || v.starts && Date.now() - v.firstAt > 18e4 ? yes(v.quickRetry) : "\u5F85\u89C2\u5BDF"),
      "\u6B21\u65E5\u56DE\u73A9 " + returned(1, v.day1) + "   \u7B2C 7 \u65E5\u56DE\u73A9 " + returned(7, v.day7),
      "\u4ECA\u65E5\u5DF2\u7ED3\u7B97 " + (v.activeDay === day ? v.settledSeconds : 0) + " \u79D2   \u597D\u53CB\u6311\u6218 " + v.challengeStarts + " \u5C40"
    ];
  }
};

// ai-game-jimu/src/rally/RallyRecords.ts
function count(value, max) {
  return Number.isSafeInteger(value) && value >= 0 && value <= max;
}
function validResult(value) {
  if (!value || typeof value !== "object") return false;
  const r = value;
  return typeof r.route === "string" && /^[SW]{3}$/.test(r.route) && Number.isFinite(r.seconds) && r.seconds >= 10 && r.seconds <= 180 && count(r.bricks, 300) && count(r.hits, 50) && count(r.score, 1e4) && (r.build === void 0 || validBuild(r.build));
}
function challengeHash(r) {
  if (!validResult(r)) return "";
  const prefix = r.build ? "2-" + r.build.course + "-" + r.build.design + "-" : "1-";
  return "#rally=" + prefix + [r.route, r.seconds, r.bricks, r.hits, r.score].join("-");
}
function parseChallenge(hash) {
  if (typeof hash !== "string" || hash.length > 64) return null;
  const match = /^#?rally=(?:1-|2-([0-2])-([0-3]{16})-)([SW]{3})-(\d{2,3}(?:\.\d{1,16})?)-(\d{1,3})-(\d{1,2})-(\d{1,5})$/.exec(
    hash
  );
  if (!match) return null;
  const [, course, design, route, seconds, bricks2, hits2, score2] = match;
  const result = {
    ...design ? { build: { course: +course, design } } : {},
    route,
    seconds: +seconds,
    bricks: +bricks2,
    hits: +hits2,
    score: +score2
  };
  return challengeHash(result) === (hash.startsWith("#") ? hash : "#" + hash) ? result : null;
}
function readBook(key3, store) {
  try {
    const b = JSON.parse((store ?? __memStore).getItem(key3) || "null");
    if (b && count(b.starts, Number.MAX_SAFE_INTEGER) && count(b.finishes, b.starts) && count(b.firstStartedAt, Number.MAX_SAFE_INTEGER) && (typeof b.secondWithin180s === "boolean" || b.secondWithin180s === null) && [b.firstRoute, b.secondRoute].every((r) => typeof r === "string" && /^[SW-]{3}$/.test(r)) && Array.isArray(b.playedRoutes) && b.playedRoutes.length <= 8 && b.playedRoutes.every((r) => typeof r === "string" && /^[SW]{3}$/.test(r)) && (b.best === null || validResult(b.best)) && (b.last === null || validResult(b.last))) {
      return b;
    }
  } catch {
  }
  return {
    best: null,
    last: null,
    playedRoutes: [],
    starts: 0,
    finishes: 0,
    firstStartedAt: 0,
    secondWithin180s: null,
    firstRoute: "---",
    secondRoute: "---"
  };
}
function snapshot(result) {
  return result && { ...result, ...result.build ? { build: { ...result.build } } : {} };
}
var RallyRecords = class {
  constructor(variant, store, course) {
    this.variant = variant;
    this.store = store;
    this.course = course;
    __publicField(this, "key");
    __publicField(this, "book");
    __publicField(this, "active", false);
    __publicField(this, "playtest");
    __publicField(this, "choices", "---");
    this.key = course === void 0 ? "block_squad_rally_v1_" + variant : "block_squad_rally_v2_" + course + "_" + variant;
    this.book = readBook(this.key, store);
    if (course !== void 0 && variant === "manual") this.playtest = new Playtest(store);
  }
  get best() {
    return snapshot(this.book.best);
  }
  get last() {
    return snapshot(this.book.last);
  }
  get playedRoutes() {
    return [...this.book.playedRoutes];
  }
  get stats() {
    const { starts, finishes, firstRoute, secondRoute, secondWithin180s } = this.book;
    const shared = [0, 1, 2].filter((i) => firstRoute[i] !== "-" && secondRoute[i] !== "-");
    const secondChangedRoute = shared.length ? shared.some((i) => firstRoute[i] !== secondRoute[i]) : null;
    return {
      starts,
      finishes,
      firstAssembly: firstRoute[0] !== "-",
      secondWithin180s,
      secondChangedRoute
    };
  }
  start(challenge = false) {
    this.playtest?.start(challenge);
    const b = this.book;
    this.active = true;
    this.choices = "---";
    b.starts++;
    if (b.starts === 1) b.firstStartedAt = Date.now();
    if (b.starts === 2) {
      const elapsed = Date.now() - b.firstStartedAt;
      b.secondWithin180s = elapsed >= 0 && elapsed <= 18e4;
    }
    this.report("start");
  }
  choose(part, index) {
    if (!this.active || !count(index, 2) || this.choices[index] !== "-") return;
    const token = part === "spring" ? "S" : "W";
    this.choices = this.choices.slice(0, index) + token + this.choices.slice(index + 1);
    this.recordRoute(this.choices);
    this.report("choose", { part, index });
  }
  finish(result) {
    if (!this.active || !validResult(result) || result.build?.course !== this.course)
      return { newBest: false, changedRoute: false };
    this.active = false;
    const b = this.book;
    const { seconds, bricks: bricks2, hits: hits2, score: score2, route } = result;
    this.recordRoute(route);
    const changedRoute = b.last ? b.last.route !== route : b.starts === 2 && this.stats.secondChangedRoute === true;
    const newBest = !b.best || score2 > b.best.score || score2 === b.best.score && seconds < b.best.seconds;
    b.finishes++;
    this.playtest?.settle(true, seconds);
    b.last = {
      seconds,
      bricks: bricks2,
      hits: hits2,
      score: score2,
      route,
      ...result.build ? { build: { ...result.build } } : {}
    };
    if (newBest) b.best = b.last;
    if (!b.playedRoutes.includes(route)) b.playedRoutes.push(route);
    this.report("finish", { result: this.last, changedRoute, newBest });
    return { newBest, changedRoute };
  }
  crash(distance, seconds) {
    if (!this.active) return;
    this.active = false;
    this.playtest?.settle(false, seconds);
    this.report("crash", { distance: Math.floor(distance) });
  }
  recordRoute(route) {
    if (this.book.starts === 1) this.book.firstRoute = route;
    if (this.book.starts === 2) this.book.secondRoute = route;
  }
  report(event, data = {}) {
    try {
      (this.store ?? __memStore).setItem(this.key, JSON.stringify(this.book));
    } catch {
    }
  }
};

// ai-game-jimu/src/rally/TimeTrial.ts
var origin = () => ({ ms: 0, x: 0, d: 0, air: 0, yaw: 0, route: "", hits: 0 });
var rank = (a, b) => a.seconds - b.seconds || b.score - a.score;
var copy = (r) => ({ ...r, build: { ...r.build } });
var round = (n) => Math.round(n * 1e3) / 1e3;
var lerp = (a, b, u) => a + (b - a) * u;
var sampleMs = 50;
var localGap = 1e3;
var maxFrames = 18e4 / sampleMs + 7;
function validTrace(frames, result, maxGap) {
  if (!Array.isArray(frames) || frames.length < 2 || frames.length > maxFrames) return false;
  const start = frames[0], end = frames[frames.length - 1];
  if (!start || start.ms !== 0 || start.d !== 0 || start.x !== 0 || start.yaw !== 0 || start.air !== 0 || start.route !== "" || start.hits !== 0)
    return false;
  if (!end || end.d !== LENGTH || end.route !== result.route || end.hits !== result.hits || end.air !== 0 || Math.abs(end.ms - result.seconds * 1e3) > 5.001)
    return false;
  for (let i = 1; i < frames.length; i++) {
    const s = frames[i], p = frames[i - 1];
    if (!s || !Number.isSafeInteger(s.ms) || s.ms <= p.ms || s.ms - p.ms > maxGap) return false;
    if (![s.d, s.x, s.air, s.yaw].every(Number.isFinite) || Math.abs(s.x) > 255 / 32 || s.d < p.d || s.d - p.d > 0.025 * (s.ms - p.ms) + 0.35 || s.air < 0 || s.air > 3.9 || Math.abs(s.yaw) > 1 || !Number.isInteger(s.hits) || s.hits < p.hits || s.hits > 2 || typeof s.route !== "string" || !result.route.startsWith(s.route) || !s.route.startsWith(p.route))
      return false;
    const stage = s.route.length;
    if (s.d < (GATES[stage - 1] ?? 0) - 1 / 32 || s.d > (GATES[stage] ?? LENGTH) + 1 / 32) return false;
  }
  return true;
}
function lookup(frames, seconds, time2) {
  if (!Number.isFinite(time2) || time2 < 0) return null;
  const ms = Math.round(time2 * 1e3);
  let lo = 0, hi = frames.length - 1;
  if (ms > frames[hi].ms && time2 > seconds) return null;
  if (ms >= frames[hi].ms || time2 >= seconds) lo = hi;
  while (hi - lo > 1) {
    const mid = lo + hi >>> 1;
    if (frames[mid].ms <= ms) lo = mid;
    else hi = mid;
  }
  const a = frames[lo], b = frames[hi];
  const u = hi === lo ? 0 : (ms - a.ms) / (b.ms - a.ms);
  return {
    x: lerp(a.x, b.x, u),
    d: lerp(a.d, b.d, u),
    air: lerp(a.air, b.air, u),
    yaw: lerp(a.yaw, b.yaw, u),
    route: a.route,
    hits: a.hits
  };
}
var TimeTrial = class {
  constructor(course, store) {
    this.course = course;
    this.store = store;
    __publicField(this, "key");
    __publicField(this, "times", []);
    __publicField(this, "ghost", []);
    __publicField(this, "active");
    __publicField(this, "recent");
    this.key = "block_squad_trial_v1_" + course;
    try {
      const raw = (store ?? __memStore).getItem(this.key);
      if (!raw || raw.length > 512e3) return;
      const { board, ghost } = JSON.parse(raw);
      if (!Array.isArray(board) || !board.length || board.length > 5) return;
      const times = [];
      for (const code of board) {
        const r = parseChallenge(code);
        if (!r?.build || r.build.course !== course || r.hits > 2 || times.length && rank(times[times.length - 1], r) > 0 || times.some((t) => challengeHash(t) === challengeHash(r)))
          return;
        times.push(r);
      }
      if (!validTrace(ghost, times[0], localGap)) return;
      this.times = times;
      this.ghost = ghost;
    } catch {
    }
  }
  get fastest() {
    return this.times.length ? copy(this.times[0]) : null;
  }
  get board() {
    return this.times.map(copy);
  }
  begin() {
    this.recent = void 0;
    this.active = { frames: [origin()] };
  }
  record(run) {
    const attempt = this.active;
    if (!attempt) return;
    if (run.automatic || !run.build || run.build.course !== this.course || run.crashed || attempt.run && attempt.run !== run) {
      this.active = void 0;
      return;
    }
    attempt.run = run;
    const frames = attempt.frames;
    const prev = frames[frames.length - 1];
    const ms = Math.round(run.time * 1e3);
    if (ms < prev.ms || ms - prev.ms > localGap || frames.length >= maxFrames) {
      this.active = void 0;
      return;
    }
    const { x, d, air, yaw, route, hits: hits2 } = run;
    if (ms - prev.ms < sampleMs && !run.finished && route === prev.route && hits2 === prev.hits) return;
    if (ms === prev.ms) frames.pop();
    frames.push({ ms, x: round(x), d: round(d), air: round(air), yaw: round(yaw), route, hits: hits2 });
  }
  ghostAt(time2) {
    return this.times.length ? lookup(this.ghost, this.times[0].seconds, time2) : null;
  }
  finish(run) {
    this.record(run);
    const attempt = this.active;
    this.active = void 0;
    if (!attempt || !run.finished) return false;
    const { frames } = attempt;
    const result = run.result;
    const code = challengeHash(result);
    if (!code || !validTrace(frames, result, localGap)) return false;
    this.recent = { result, frames };
    if (this.times.some((t) => challengeHash(t) === code)) return false;
    const times = [...this.times, result].sort(rank).slice(0, 5);
    if (!times.includes(result)) return false;
    const best = times[0] === result;
    this.times = times;
    if (best) this.ghost = frames;
    try {
      (this.store ?? __memStore).setItem(
        this.key,
        JSON.stringify({
          board: times.map(challengeHash),
          ghost: this.ghost
        })
      );
    } catch {
    }
    return best;
  }
  exportReplay() {
    return this.recent ? encodeReplay(this.recent) : "";
  }
  exportFastest() {
    const result = this.fastest;
    return result ? encodeReplay({ result, frames: this.ghost }) : "";
  }
};
var alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
var limit = 136;
function word(value) {
  return alphabet[value >>> 18 & 63] + alphabet[value >>> 12 & 63] + alphabet[value >>> 6 & 63] + alphabet[value & 63];
}
function unpack(code, start) {
  let n = 0;
  for (let i = start; i < start + 4; i++) n = n * 64 + alphabet.indexOf(code[i]);
  return n;
}
function checksum(data) {
  let n = 2166136261;
  for (let i = 0; i < data.length; i++) n = Math.imul(n ^ data.charCodeAt(i), 16777619);
  return word(n >>> 24).slice(2) + word(n);
}
function encodeReplay({ frames, result }) {
  const points = [origin()];
  for (const s of frames.slice(1)) {
    const ms2 = s.d === LENGTH ? Math.round(result.seconds * 100) * 10 : Math.round(s.ms / 10) * 10;
    if (ms2 === points[points.length - 1].ms) points.pop();
    points.push({ ...s, ms: ms2 });
  }
  const keep = [0];
  for (let i = 1; i < points.length; i++) {
    const p = points[keep[keep.length - 1]], s = points[i];
    if (s.ms - p.ms >= 4e3 || p.route !== s.route || p.hits !== s.hits || i === points.length - 1)
      keep.push(i);
  }
  while (keep.length <= limit) {
    let error = 0.03, at = 0, insert = 0;
    for (let i = 1; i < keep.length; i++) {
      const a = points[keep[i - 1]], b = points[keep[i]];
      for (let j = keep[i - 1] + 1; j < keep[i]; j++) {
        const s = points[j], u = (s.ms - a.ms) / (b.ms - a.ms);
        const e = Math.max(
          Math.abs(s.x - lerp(a.x, b.x, u)),
          Math.abs(s.d - lerp(a.d, b.d, u)),
          Math.abs(s.air - lerp(a.air, b.air, u)),
          Math.abs(s.yaw - lerp(a.yaw, b.yaw, u)) * 0.65
        );
        if (e > error) {
          error = e;
          at = j;
          insert = i;
        }
      }
    }
    if (!at) break;
    keep.splice(insert, 0, at);
  }
  let body = "A", ms = 0;
  for (const index of keep.slice(1)) {
    const s = points[index];
    body += word((s.ms - ms) / 10 << 15 | Math.round(s.d * 16) << 2 | s.route.length);
    body += word(
      Math.round(s.x * 32) + 256 << 15 | Math.round(s.air * 32) << 8 | Math.round(s.yaw * 31) + 31 << 2 | s.hits
    );
    ms = s.ms;
  }
  return body + checksum(challengeHash(result) + body);
}
function readReplay(code, result) {
  if (typeof code !== "string" || code.length < 15 || code.length > limit * 8 + 7 || code.length % 8 !== 7 || !/^A[A-Za-z0-9_-]+$/.test(code) || !result?.build)
    return null;
  const key3 = challengeHash(result);
  const body = code.slice(0, -6);
  if (!key3 || checksum(key3 + body) !== code.slice(-6)) return null;
  const frames = [origin()];
  let ms = 0;
  for (let i = 1; i < body.length; i += 8) {
    const a = unpack(body, i), b = unpack(body, i + 4);
    ms += (a >>> 15) * 10;
    frames.push({
      ms,
      d: (a >>> 2 & 8191) / 16,
      route: result.route.slice(0, a & 3),
      x: ((b >>> 15) - 256) / 32,
      air: (b >>> 8 & 127) / 32,
      yaw: ((b >>> 2 & 63) - 31) / 31,
      hits: b & 3
    });
  }
  const seconds = result.seconds;
  if (ms !== Math.round(seconds * 1e3) || !validTrace(frames, result, 5110)) return null;
  return (time2) => lookup(frames, seconds, time2);
}

// ai-game-jimu/src/rally/RallyBook.ts
var routes = combinations;
var routeText = (route) => route.split("").map((letter) => letter === "S" ? "\u5F39\u7C27" : "\u5BBD\u80CE").join(" \u2192 ");
function readChallengeInput(text) {
  return readDuel(text)?.goal ?? null;
}
function readDuel(text) {
  const trimmed = text.trim();
  const hash = trimmed.includes("#") ? trimmed.slice(trimmed.indexOf("#")) : trimmed;
  if (hash.length > 1160) return null;
  const [head, code, extra] = hash.split("~");
  const goal = parseChallenge(head);
  if (!goal || extra !== void 0) return null;
  const replay = code ? readReplay(code, goal) : null;
  if (code !== void 0 && !replay) return null;
  return { goal, replay, hash: challengeHash(goal) + (code ? "~" + code : "") };
}
function nextRoute(visited, current) {
  const remaining = routes.filter((route) => !visited.includes(route));
  return remaining.find((route) => route[0] !== current[0]) || remaining[0];
}

// ai-game-jimu/src/rally/FinishReplay.ts
var FinishReplay = class {
  constructor() {
    __publicField(this, "frames", []);
    __publicField(this, "at", 0);
    __publicField(this, "elapsed", 0);
  }
  capture(run) {
    if (!run.build || run.d < LENGTH - 48) return;
    const last = this.frames[this.frames.length - 1];
    if (last && (run.time === last.run.time || !run.finished && run.time - last.run.time < 1 / 40)) return;
    const copy2 = Object.assign(Object.create(RallyRun.prototype), run);
    copy2.rivals = Array.isArray(run.rivals) ? run.rivals.map((r) => ({ ...r })) : [];
    copy2.missiles = Array.isArray(run.missiles) ? run.missiles.map((m) => ({ ...m })) : [];
    this.frames.push({ run: copy2, used: Uint8Array.from(run.items, (i) => Number(i.used)) });
    if (this.frames.length > 280) this.frames.shift();
  }
  get ready() {
    return this.frames.length > 1 && this.frames[this.frames.length - 1]?.run.finished;
  }
  begin() {
    this.at = this.elapsed = 0;
  }
  advance(dt) {
    const origin2 = this.frames[0].run.time;
    const prev = this.frames[this.at].run;
    this.elapsed += dt * (prev.smashed ? 0.54 : 1);
    while (this.at < this.frames.length - 1 && this.frames[this.at + 1].run.time - origin2 <= this.elapsed)
      this.at++;
    const { run, used } = this.frames[this.at];
    const sample2 = Object.assign(Object.create(RallyRun.prototype), run);
    const next = this.frames[this.at + 1]?.run;
    if (next) {
      const blend = Math.min(1, (origin2 + this.elapsed - run.time) / (next.time - run.time));
      for (const k of ["x", "d", "yaw", "air", "smashAge"]) sample2[k] += (next[k] - run[k]) * blend;
    } else sample2.smashAge += this.elapsed + origin2 - run.time;
    Object.assign(sample2, { items: run.items.map((item, i) => ({ ...item, used: !!used[i] })) });
    return {
      sample: sample2,
      hit: prev.hits < run.hits,
      smash: !prev.smashed && !!run.smashed,
      done: this.elapsed + origin2 > run.time + 0.52
    };
  }
};

// ai-game-jimu/src/rally/TourSeason.ts
var weekOf = (day = dayTask().day) => Math.floor((day + 3) / 7);
var cupStage = (week) => stages[(week * 17 + 11) % stages.length];
var legStage = (leg) => freeRide(stages[(leg * 17 + 2) % stages.length]);
var chapter = (stage) => stage.world + 1 + "-" + (stage.id % 8 + 1);
function cupCheck(week, body) {
  let sum = 2166136261;
  for (const c of week + "." + cupStage(week).id + "." + body)
    sum = Math.imul(sum ^ c.charCodeAt(0), 16777619);
  return (sum >>> 0).toString(36);
}
var cupCode = (week, result, replay) => {
  const hash = challengeHash(result);
  if (!hash || !replay || !Number.isSafeInteger(week) || week < 0) return "";
  const body = hash.slice(7) + "~" + replay;
  return "#cup=" + week + "." + cupCheck(week, body) + "." + body;
};
function readCup(input, week = weekOf()) {
  if (typeof input !== "string" || input.length > 4096 || !Number.isSafeInteger(week) || week < 0)
    return null;
  const hash = input.trim().split("#").pop();
  const prefix = "cup=" + week + ".";
  if (!hash.startsWith(prefix) || hash.length > 1200) return null;
  const separator = hash.indexOf(".", prefix.length);
  const body = hash.slice(separator + 1);
  if (separator < 0 || hash.slice(prefix.length, separator) !== cupCheck(week, body)) return null;
  const duel = readDuel("#rally=" + body);
  if (!duel?.replay || duel.goal.build?.course !== cupStage(week).course || duel.goal.hits > 2) return null;
  return { goal: duel.goal, replay: duel.replay, hash: "#" + hash };
}
var roofs = [
  ["\u53CC\u7FFC", "201020111001110"],
  ["\u6D6A\u82B1", "002100121012321"],
  ["\u730E\u9E70", "101010232001110"],
  ["\u738B\u51A0", "202020333002220"],
  ["\u95EA\u7535", "011201230021100"],
  ["\u661F\u8292", "002000232000200"],
  ["\u53CC\u5854", "020202323201110"],
  ["\u9F99\u810A", "013100232012321"]
];
var skins = Array.from({ length: 32 }, (_, i) => {
  const [name, roof] = roofs[Math.floor(i / 4)];
  return {
    design: String(i % 4) + roof,
    name: paintNames[i % 4] + " \xB7 " + name,
    price: i === 0 ? 0 : 30 + Math.floor(i / 4) * 10
  };
});
var key2 = "block_squad_tour_v3";
var int = (x, max = 1e8) => typeof x === "number" && Number.isSafeInteger(x) && x >= 0 && x <= max ? x : 0;
var empty2 = () => Array(stages.length).fill(0);
var seasonOf = (week) => Math.floor(week / 4);
var TourSeason = class {
  constructor(store) {
    this.store = store;
    __publicField(this, "stars", empty2());
    __publicField(this, "best", empty2());
    __publicField(this, "chassis", 0);
    __publicField(this, "coins", 0);
    __publicField(this, "xp", 0);
    __publicField(this, "skins", /* @__PURE__ */ new Set([0]));
    __publicField(this, "catalogue", /* @__PURE__ */ new Set());
    __publicField(this, "endless", 0);
    __publicField(this, "totalDistance", 0);
    __publicField(this, "week", weekOf());
    __publicField(this, "cup", "");
    __publicField(this, "friends", []);
    __publicField(this, "seasonXp", 0);
    __publicField(this, "awarded", /* @__PURE__ */ new WeakSet());
    __publicField(this, "rewards", /* @__PURE__ */ new WeakSet());
    try {
      const data = JSON.parse((store ?? __memStore).getItem(key2) ?? "null");
      if (!data || typeof data !== "object") return;
      const values = (v) => Array.isArray(v) ? v.slice(0, 32).filter((x) => Number.isInteger(x) && x >= 0 && x < 32) : [];
      this.coins = int(data.coins);
      this.xp = int(data.xp);
      this.chassis = int(data.chassis, 3);
      this.endless = int(data.endless);
      this.totalDistance = int(data.totalDistance);
      this.skins = /* @__PURE__ */ new Set([0, ...values(data.skins)]);
      this.catalogue = new Set(values(data.catalogue));
      for (let i = 0; i < stages.length; i++) {
        if (!this.unlocked(i)) break;
        this.stars[i] = int(data.stars?.[i], 3);
        this.best[i] = int(data.best?.[i], 1e4);
      }
      if (seasonOf(data.week) === seasonOf(this.week)) this.seasonXp = int(data.seasonXp);
      if (data.week === this.week) {
        if (typeof data.cup === "string") this.cup = readCup(data.cup, this.week)?.hash ?? "";
        if (Array.isArray(data.friends))
          this.friends = [
            ...new Set(
              data.friends.slice(0, 8).filter((x) => typeof x === "string" && readCup(x, this.week))
            )
          ];
      }
    } catch {
    }
  }
  save() {
    const { stars, best, chassis, xp, coins, endless, totalDistance, week, cup, friends, seasonXp } = this;
    try {
      (this.store ?? __memStore).setItem(
        key2,
        JSON.stringify({
          stars,
          best,
          chassis,
          xp,
          coins,
          endless,
          totalDistance,
          week,
          cup,
          friends,
          seasonXp,
          skins: [...this.skins],
          catalogue: [...this.catalogue]
        })
      );
    } catch {
    }
  }
  get total() {
    return this.stars.reduce((a, b) => a + b, 0);
  }
  get level() {
    return 1 + Math.floor(this.xp / 100);
  }
  get tier() {
    return Math.min(10, Math.floor(this.seasonXp / 100));
  }
  get next() {
    const i = this.stars.indexOf(0);
    return i < 0 ? this.stars.length - 1 : i;
  }
  unlocked(id) {
    return !!stages[id] && (!id || this.stars[id - 1] > 0);
  }
  refresh(week = weekOf()) {
    if (week === this.week) return;
    if (seasonOf(this.week) !== seasonOf(week)) this.seasonXp = 0;
    this.week = week;
    this.cup = "";
    this.friends = [];
    this.save();
  }
  get board() {
    return [this.cup, ...this.friends].flatMap((code, index) => {
      const entry = code && readCup(code, this.week);
      return entry ? [{ ...entry, owner: index }] : [];
    }).sort((a, b) => b.goal.score - a.goal.score || a.goal.seconds - b.goal.seconds);
  }
  addFriend(input) {
    const friend = readCup(input, this.week);
    if (!friend || friend.hash === this.cup) return false;
    this.friends = [friend.hash, ...this.friends.filter((x) => x !== friend.hash)].slice(0, 8);
    this.save();
    return true;
  }
  select(chassis) {
    if (chassis !== int(chassis, 3)) return;
    this.chassis = chassis;
    this.save();
  }
  purchase(id) {
    if (!skins[id] || !Number.isInteger(id)) return false;
    if (this.skins.has(id)) return true;
    if (this.coins < skins[id].price) return false;
    this.coins -= skins[id].price;
    this.skins.add(id);
    this.save();
    return true;
  }
  settle(run, mode, replay = "", distance = 0, week = this.week) {
    const stage = run.stage;
    if (!stage || !run.over || run.automatic || this.awarded.has(run)) return null;
    if (mode === "tour" && (!this.unlocked(stage.id) || stage !== stages[stage.id])) return null;
    this.awarded.add(run);
    const level = this.level, tier = this.tier;
    const cleared = run.finished && !run.crashed;
    const stars = mode === "tour" ? starsFor(stage, run) : Number(cleared);
    const improved = mode === "tour" ? Math.max(0, stars - this.stars[stage.id]) : 0;
    const kit = run.chassis * 8 + combinations.indexOf(run.route);
    const discovered = cleared && !this.catalogue.has(kit);
    if (discovered) this.catalogue.add(kit);
    let bonus = 0;
    if (mode === "tour") {
      this.stars[stage.id] += improved;
      if (stars) this.best[stage.id] = Math.max(this.best[stage.id], run.score);
    } else if (mode === "weekly" && cleared && week === this.week && stage.id === cupStage(week).id && run.chassis === 0) {
      const record = readCup(this.cup, week);
      const code = cupCode(week, run.result, replay);
      if (readCup(code, week) && (!record || run.score > record.goal.score || run.score === record.goal.score && run.result.seconds < record.goal.seconds)) {
        if (!record) bonus += 30;
        this.cup = code;
        this.friends = this.friends.filter((x) => x !== code);
      }
    } else if (mode === "endless") {
      this.endless = Math.max(this.endless, Math.floor(distance + run.d));
    }
    this.totalDistance += Math.floor(run.d);
    const xp = cleared ? 10 + improved * 15 + (discovered ? 10 : 0) : 0;
    this.xp += xp;
    this.seasonXp += xp;
    bonus += 25 * (this.tier - tier);
    const coins = cleared ? 5 + Math.floor(run.bricks / 12) + improved * 10 + (discovered ? 5 : 0) : 0;
    this.coins += coins + bonus;
    this.save();
    const payout = {
      stars,
      improved,
      coins,
      xp,
      bonus,
      discovered,
      levelUp: this.level > level,
      doubled: false
    };
    if (coins) this.rewards.add(payout);
    return payout;
  }
  double(payout) {
    if (!this.rewards.delete(payout)) return false;
    payout.doubled = true;
    this.coins += payout.coins;
    this.save();
    return true;
  }
};
// ai-game-jimu/src/rally/Blueprints.ts
var STARTER_TRUCK_DESIGN = "0101012101211010";
var BOOSTER_SLOT_INDEX = 8;
function attachBoosterToDesign(design) {
  const base = validDesign(design) ? design : STARTER_TRUCK_DESIGN;
  const working = base === STOCK ? STARTER_TRUCK_DESIGN : base;
  return working.slice(0, BOOSTER_SLOT_INDEX) + "3" + working.slice(BOOSTER_SLOT_INDEX + 1);
}
function hasBoosterMounted(design) {
  return validDesign(design) && design[BOOSTER_SLOT_INDEX] === "3";
}
var BLUEPRINT_MILESTONES = [
  {
    id: "starter_striker",
    tier: 1,
    zhName: "突击原型战车",
    zhDesc: "预装底盘 + 火箭推进槽，一键发车",
    bricksRequired: 0,
    starsRequired: 0,
    chassisIndex: 0,
    design: STARTER_TRUCK_DESIGN
  },
  {
    id: "twin_rocket",
    tier: 2,
    zhName: "双联火箭冲车",
    zhDesc: "双火箭尾翼蓝图，撞城威力拉满",
    bricksRequired: 60,
    starsRequired: 2,
    chassisIndex: 1,
    design: "0203021331210202"
  },
  {
    id: "plasma_wing",
    tier: 3,
    zhName: "等离子飞翼猎手",
    zhDesc: "高升力滑翔翼车顶，空中连收金砖",
    bricksRequired: 180,
    starsRequired: 6,
    chassisIndex: 2,
    design: "1312132332101101"
  },
  {
    id: "magnet_dozer",
    tier: 4,
    zhName: "磁能破城推土机",
    zhDesc: "重装磁能铲车顶，自动吸附矿道金砖",
    bricksRequired: 360,
    starsRequired: 12,
    chassisIndex: 3,
    design: "2232323333221212"
  },
  {
    id: "nova_crusher",
    tier: 5,
    zhName: "新星毁城霸主",
    zhDesc: "皇冠终极要塞粉碎蓝图，全赛道称王",
    bricksRequired: 650,
    starsRequired: 24,
    chassisIndex: 3,
    design: "3323233333323232"
  }
];
function isMilestoneUnlocked(m, destroyedBricks, stars) {
  return destroyedBricks >= m.bricksRequired || stars >= m.starsRequired;
}
function getBlueprintProgress(destroyedBricks, stars) {
  const safeBricks = Math.max(0, Math.floor(destroyedBricks));
  const safeStars = Math.max(0, Math.floor(stars));
  const unlocked = BLUEPRINT_MILESTONES.filter((m) => isMilestoneUnlocked(m, safeBricks, safeStars));
  const current = unlocked[unlocked.length - 1] ?? BLUEPRINT_MILESTONES[0];
  const next = BLUEPRINT_MILESTONES.find((m) => !isMilestoneUnlocked(m, safeBricks, safeStars)) ?? null;
  if (!next) {
    return {
      destroyedBricks: safeBricks,
      stars: safeStars,
      unlocked,
      current,
      next: null,
      progressPct: 100,
      bricksRemaining: 0,
      starsRemaining: 0
    };
  }
  const prevBricks = current.bricksRequired;
  const prevStars = current.starsRequired;
  const brickRatio = next.bricksRequired > prevBricks ? Math.min(1, Math.max(0, (safeBricks - prevBricks) / (next.bricksRequired - prevBricks))) : 0;
  const starRatio = next.starsRequired > prevStars ? Math.min(1, Math.max(0, (safeStars - prevStars) / (next.starsRequired - prevStars))) : 0;
  const progressPct = Math.round(Math.max(brickRatio, starRatio) * 100);
  return {
    destroyedBricks: safeBricks,
    stars: safeStars,
    unlocked,
    current,
    next,
    progressPct,
    bricksRemaining: Math.max(0, next.bricksRequired - safeBricks),
    starsRemaining: Math.max(0, next.starsRequired - safeStars)
  };
}
function hashSeed(input) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}
function getDailySeedChallenge(date = /* @__PURE__ */ new Date()) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const dayKey = `${yyyy}-${mm}-${dd}`;
  const seedNumber = hashSeed(`block-squad-daily-seed:${dayKey}`);
  const stage = stages[seedNumber % stages.length];
  const seedHex = (seedNumber % 65535).toString(36).toUpperCase().padStart(4, "0").slice(-4);
  const seedCode = `BSQ-${yyyy}${mm}${dd}-${seedHex}`;
  const targetScore = 2600 + seedNumber % 7 * 200;
  const targetBricks = 32 + seedNumber % 5 * 4;
  return {
    dayKey,
    seedCode,
    seedNumber,
    stage,
    course: stage.course,
    courseZh: courses[stage.course].name,
    targetScore,
    targetBricks,
    bonusBricksReward: 35
  };
}
var BLUEPRINT_STORAGE_KEY = "block_squad_blueprints_v1";
var BlueprintTracker = class {
  constructor(store) {
    this.store = store;
    __publicField(this, "destroyedBricks", 0);
    __publicField(this, "dailyBestScore", 0);
    __publicField(this, "dailyCompletedKey", "");
    __publicField(this, "dailyClears", 0);
    __publicField(this, "boosterMounted", false);
    try {
      const raw = (store ?? __memStore).getItem(BLUEPRINT_STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data?.destroyedBricks === "number" && Number.isFinite(data.destroyedBricks) && data.destroyedBricks >= 0) {
        this.destroyedBricks = Math.floor(data.destroyedBricks);
      }
      if (typeof data?.dailyBestScore === "number" && Number.isFinite(data.dailyBestScore) && data.dailyBestScore >= 0) {
        this.dailyBestScore = Math.floor(data.dailyBestScore);
      }
      if (typeof data?.dailyCompletedKey === "string") this.dailyCompletedKey = data.dailyCompletedKey;
      if (typeof data?.dailyClears === "number" && Number.isFinite(data.dailyClears) && data.dailyClears >= 0) {
        this.dailyClears = Math.floor(data.dailyClears);
      }
      this.boosterMounted = Boolean(data?.boosterMounted);
    } catch {
    }
  }
  save() {
    try {
      (this.store ?? __memStore).setItem(
        BLUEPRINT_STORAGE_KEY,
        JSON.stringify({
          destroyedBricks: this.destroyedBricks,
          dailyBestScore: this.dailyBestScore,
          dailyCompletedKey: this.dailyCompletedKey,
          dailyClears: this.dailyClears,
          boosterMounted: this.boosterMounted
        })
      );
    } catch {
    }
  }
  recordDemolition(bricks2, stars) {
    const add = Math.max(0, Math.floor(bricks2));
    if (add <= 0) return [];
    const before = new Set(getBlueprintProgress(this.destroyedBricks, stars).unlocked.map((m) => m.id));
    this.destroyedBricks += add;
    this.save();
    return getBlueprintProgress(this.destroyedBricks, stars).unlocked.filter((m) => !before.has(m.id));
  }
  markBoosterMounted(mounted = true) {
    this.boosterMounted = mounted;
    this.save();
  }
  recordDailySeedRun(challenge, score2, finished) {
    if (!finished) return { clearedNow: false, newBest: false };
    const alreadyCleared = this.dailyCompletedKey === challenge.dayKey;
    const isSameDay = this.dailyCompletedKey === challenge.dayKey;
    const prevBest = isSameDay ? this.dailyBestScore : 0;
    const newBest = score2 > prevBest;
    if (newBest || !isSameDay) this.dailyBestScore = Math.max(prevBest, Math.floor(score2));
    let clearedNow = false;
    if (!alreadyCleared) {
      this.dailyCompletedKey = challenge.dayKey;
      this.dailyClears++;
      this.destroyedBricks += challenge.bonusBricksReward;
      clearedNow = true;
    }
    this.save();
    return { clearedNow, newBest };
  }
  isDailySeedCleared(challenge) {
    return this.dailyCompletedKey === challenge.dayKey;
  }
};

// ai-game-jimu/src/rally/SmashFinale.ts
var CASTLE_SLOWMO_DURATION = 0.55;
var CASTLE_SLOWMO_MIN_SCALE = 0.24;
var CASTLE_ENDING_DURATION = 1.15;
function castleSlowMoScale(smashAge, reducedMotion = false, oneWheel = false) {
  if (reducedMotion || smashAge < 0 || smashAge >= CASTLE_SLOWMO_DURATION) return 1;
  const u = clamp(smashAge / CASTLE_SLOWMO_DURATION, 0, 1);
  const floor = oneWheel ? 0.2 : CASTLE_SLOWMO_MIN_SCALE;
  const ease = u < 0.35 ? 0 : Math.pow((u - 0.35) / 0.65, 1.8);
  return floor + (1 - floor) * ease;
}
function computeDemolishedBricks(run) {
  if (!run.smashed) return 0;
  const base = 36 + run.smashed * 18;
  const speedBonus = run.boosts * 5 + run.tricks * 4;
  const cargoBonus = Math.min(28, Math.floor(run.bricks * 0.45));
  const integrityBonus = Math.max(0, 3 - run.hits) * 4;
  return base + speedBonus + cargoBonus + integrityBonus;
}
function castleImpactShake(smashed, hits2) {
  if (!smashed) return 0;
  return 0.34 + 0.08 * smashed + 0.04 * hits2;
}
function evaluateSmashFinale(run, reducedMotion = false) {
  const active = run.smashed > 0 && run.smashAge < CASTLE_SLOWMO_DURATION;
  return {
    active,
    timeScale: run.smashed ? castleSlowMoScale(run.smashAge, reducedMotion, run.wheels === 1) : 1,
    cameraPunch: castleImpactShake(run.smashed, run.hits),
    demolishedBricks: computeDemolishedBricks(run),
    powerTier: run.smashed
  };
}

export {
  BLUEPRINT_MILESTONES,
  BOOSTER_SLOT_INDEX,
  BRAKE_SPEED_MULT,
  BRIDGE,
  BlueprintTracker,
  CASTLE,
  CASTLE_ENDING_DURATION,
  CASTLE_SLOWMO_DURATION,
  CASTLE_SLOWMO_MIN_SCALE,
  FENCES,
  FIT,
  FinishReplay,
  GATES,
  JUMP_COOLDOWN,
  JUMP_COOLDOWN_SPRING,
  JUMP_DURATION,
  LENGTH,
  MISSILE_COOLDOWN,
  MISSILE_COOLDOWN_ROCKET,
  NITRO_BOOST_GAIN,
  NITRO_BRICK_GAIN,
  NITRO_DRAIN_PER_SEC,
  NITRO_GATE_GAIN,
  NITRO_MAX,
  NITRO_NEAR_MISS_GAIN,
  NITRO_SMASH_BRICKS,
  NITRO_SPEED_MULT,
  NITRO_START,
  Playtest,
  RIVAL_ROSTER,
  RaceTouch,
  RallyRecords,
  RallyRun,
  SCENERY_SPAN,
  STARTER_TRUCK_DESIGN,
  STOCK,
  TAKEDOWN_BRICKS,
  TRICK,
  TimeTrial,
  TourSeason,
  VENTS,
  Workshop,
  attachBoosterToDesign,
  carName,
  cars,
  castleImpactShake,
  castleSlowMoScale,
  challengeHash,
  chapter,
  chassisHints,
  chassisNames,
  clamp,
  combinations,
  computeDemolishedBricks,
  courseItems,
  courses,
  cssHex,
  cupCode,
  cupStage,
  dayTask,
  equipment,
  evaluateSmashFinale,
  fitFraction,
  flight,
  freeRide,
  gateLane,
  getBlueprintProgress,
  getDailySeedChallenge,
  goalMet,
  goalProgress,
  hasBoosterMounted,
  isMilestoneUnlocked,
  jumpHeight,
  lanePart,
  legStage,
  loadouts,
  moduleAt,
  moduleHints,
  moduleNames,
  nextRoute,
  paintNames,
  paints,
  parseChallenge,
  parts,
  patterns,
  raceSpeed,
  readChallengeInput,
  readCup,
  readDuel,
  readReplay,
  roadX,
  roadYaw,
  routeText,
  routes,
  sideOfSpring,
  skins,
  spriteIndex,
  stack,
  stages,
  starsFor,
  tourWorld,
  treasureBricks,
  trickSeconds,
  validBuild,
  validDesign,
  weekOf,
  worlds
};
