# 积木小队 · BLOCK SQUAD

## 极速拼装 · 1.1.0 本地试玩版

在 366 米海岛环线上，三次选择弹簧或宽胎。按左右方向键或 A、D，手机左右拖动也能转向。金色弹簧能飞过断桥，蓝色宽胎沿沙地收集更多金砖。经过绿色箭头会加速，撞上三次红白路障就会散架。按 P 或 Esc 暂停，切出页面也会暂停。

- 点首页奖杯查看八条路线的收集进度，也能粘贴好友挑战码。分享只携带本局结果，供朋友自行挑战，没有联网排行榜或防作弊验证。
- 首页的“经典战役 · 车库”通往旧大厅。新模式成绩独立存储在当前浏览器，原有战役存档保持原格式。
- 微信、抖音和小红书小游戏使用独立的 `game.js` 入口，提供极速拼装、三次选件、暂停、重试和本机路线记录。支持离屏 WebGL 2 的设备使用网页版 3D 场景，其他设备用 Canvas 2D 绘制同一赛道。经典战役、车库和好友挑战码仍在网页版。
- `npm test` 会在临时目录生成三端小游戏包，在无浏览器 DOM 的模拟环境中操作到终点并验证重启读档。微信开发者工具导入前需要为本项目配置有效的 `WECHAT_APPID` 并执行 `npm run build:wechat`。模拟测试不能验证真机上的画面、音频和触控。
- 本地运行用 `npm ci` 后执行 `npm run dev`。执行 `npm run build:offline` 可生成 `dist-platforms/offline/积木小队-极速拼装.html`，可离线打开。执行 `npm run build:all` 后运行 `npm test` 可同时检查发布目录预算。
- 可选的 `?rally=auto` 用于测试预设装配路线。默认由玩家选件。两种模式分开存储，页面通过 `rally-metric` 自定义事件报告本机首局选件、三分钟内再开和前两局换路情况，没有向服务器上报。
- 下方是上一版的发布记录，线上版本不一定包含本次改动。


> **在线秒玩（五端在线 · 即点即玩）**：
> - **itch.io（已公开发布 · 浏览器直玩）**：https://pan-yee.itch.io/block-squad
> - **Game Jolt（已公开发布 · 浏览器直玩）**：https://gamejolt.com/games/block-squad/1127738
> - **GitHub Pages**：https://pan-yee.github.io/ai-game-jimu/
> - **Cloudflare Pages**：https://ai-game-jimu.pages.dev/
> - **Netlify**：https://jimu-panyee.netlify.app/
> - **全平台发布包与原声母带下载（微信 / 抖音 / 小红书 / TapTap / itch.io / Game Jolt / CrazyGames）**：[GitHub Release v1.0.0](https://github.com/pan-yee/ai-game-jimu/releases/tag/v1.0.0)
>
> **商业发布与宣发文档**：
> - 全平台商店资料与上架规范：[docs/RELEASE_AND_PROMOTION.md](docs/RELEASE_AND_PROMOTION.md)
> - 海内外社交平台一键推广包：[docs/SOCIAL_PROMO_KIT.md](docs/SOCIAL_PROMO_KIT.md)
> - 版本变更记录：[CHANGELOG.md](CHANGELOG.md)

参照《喵塔叠叠乐》全平台商业化发布体系打造的 3D 物理崩解积木战车闯关肉鸽精品，集成 **OhMyGame Studio (`Lyria 3.5`)** 3 首原创商业配乐、**Three.js 高光 ABS 凸点积木 3D 渲染**、**5×5 自由拼装车库**、**黄金 0.25 秒六边盾弹反**、**300 颗粒二阶贝塞尔磁吸龙卷风**、**六大章节 18 关多部位可拆解巨型 Boss**、**双人磁吸合体巨坦** 以及 **积木工坊 16×16 UGC 地图分享码引擎**。

## 核心商业卖点与玩法闭环

1. **战前 5×5 积木凸点车库**：100 EP 能量核载 + 推重比动力学移速 (`speed = max(5.2, 10.8 - weight * 0.085)`)；前/左/右/后外挂反应装甲真实挂载在 3D 战车上并按受击方向物理脱落。
2. **六大主题章节 × 18 关闯关战役**：玩具房保卫战（核心塔防+弹簧跳板）、荒漠峡谷（巡航玩具火车+0.08s 连锁红油桶）、熔岩熔炉（周期岩浆+传送带+6 足蜘蛛 Boss）、星际甲板（双向瞬移传送垫+激光门+4 浮游炮塔无敌罩）、S1 深海亚特兰蒂斯与 S2 远古恐龙机甲。
3. **黄金 0.25 秒六边盾完美弹反**：敌弹命中前 0.25s 按 `Space` / 右键触发 `0.09s` 顿帧、水晶音叉共鸣、返还 60% 冷却、爆出 15 颗高能黄金积木并射出 100% 真实破甲反杀光束。
4. **6 大武器 + 6 大被动 + 6 大觉醒超武合成**：风暴加特林矩阵、彩虹棱镜死光网、天基积木地毯轰炸、蜂群卫队母舰、绝对领域·雷霆反击盾、超新星磁轨歼星炮。
5. **双人磁吸合体巨坦 & 积木工坊 UGC**：支持单人 / AI 僚机 / 双人同屏合体；内置 16×16 网格关卡编辑器，零后端成本 RLE + CRC-8 生成 `BSQ1-...` 短分享码。
6. **零逼氪高口碑商业化 + 极致 3.77 MB 整包**：7 款零数值 PBR 材质涂装、4 阶积木宝箱、10 级赛季通行证、纯自愿激励视频（已集成 CrazyGames SDK v3 / 微信 `wx` / 抖音 `tt` / 小红书 `xhs`），含 35+ 高清美术与 3 首 Lyria 3.5 BGM 的微信/抖音/小红书小游戏整包仅 **3.77 MB / 4.00 MB**。

## 全平台构建、测试与发布命令

```bash
npm install
npm run dev          # 本地开发预览 (http://localhost:5173)
npm run build:all    # 一键构建 H5、CrazyGames、TapTap、微信、抖音、小红书全部 6 端 ZIP 并校验 <= 4MB
npm test             # 运行资产完整度、4MB 主包预算、零侵权词库与数值公式自动化测试
npm start            # 本地预览生产包 (http://127.0.0.1:4173)
```
