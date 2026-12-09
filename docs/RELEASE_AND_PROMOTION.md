# 《积木小队 Block Squad》全平台发布与商店资料手册 (`v1.0.0`)

> 参照《喵塔叠叠乐》多平台商业发布体系构建，完整集成 **OhMyGame Studio (`Lyria 3.5`)** 三首原创商业配乐、**Three.js 高光 ABS 凸点积木 3D 渲染**、**5×5 自由拼装车库**、**0.25s 黄金六边盾弹反**、**300 颗粒贝塞尔磁吸龙卷风**、**六大章节 18 关多部位可拆解 Boss**、**双人磁吸合体** 与 **积木工坊 UGC**。
>
> - **在线秒玩（五端在线）**：**[itch.io](https://pan-yee.itch.io/block-squad)** · **[Game Jolt](https://gamejolt.com/games/block-squad/1127738)** · **[GitHub Pages](https://pan-yee.github.io/ai-game-jimu/)** · **[Cloudflare Pages](https://ai-game-jimu.pages.dev/)** · **[Netlify](https://jimu-panyee.netlify.app/)**
> - **源码仓库与全端 Release 包**：**[GitHub Repository](https://github.com/pan-yee/ai-game-jimu)** · **[GitHub Release v1.0.0](https://github.com/pan-yee/ai-game-jimu/releases/tag/v1.0.0)**
> - **配套宣发文档**：**[海内外一键推广文案包](SOCIAL_PROMO_KIT.md)** · **[版本日志](../CHANGELOG.md)**

---

## 1. 全平台发布矩阵（9 端覆盖）

| 平台 | 产物 / 标识 | 体积 | 当前状态 | 交付/上架方式 |
| :--- | :--- | :--- | :--- | :--- |
| **GitHub Pages** | `gh-pages` (`dist/` + `og-cover.jpg`) | 3.77 MB | **已上线（HTTP 200）** | https://pan-yee.github.io/ai-game-jimu/ （OpenGraph / PWA / SEO 就绪） |
| **Netlify** | `jimu-panyee` | 3.77 MB | **已上线（HTTP 200，账户额度已用尽暂留旧版）** | https://jimu-panyee.netlify.app/ （公开免登录高速访问） |
| **Cloudflare Pages** | `ai-game-jimu` | 3.80 MB | **已上线最新版（HTTP 200）** | https://ai-game-jimu.pages.dev/ （全球边缘缓存 + 三云容灾） |
| **微信小游戏** | `minigame/` (`wechat-minigame-1.0.0.zip`) | **3.80 MB / 4.00 MB** | **打包与 4MB 主包预算校验通过** | 微信开发者工具导入 `minigame/`，替换真实 AppID 后执行 `npm run upload:wechat` |
| **抖音小游戏** | `douyin-minigame/` (`douyin-minigame-1.0.0.zip`) | **3.80 MB / 4.00 MB** | **打包与 4MB 主包预算校验通过** | 字节开发者工具导入 `douyin-minigame/`，已集成 `tt` 激励广告与分享接口 |
| **小红书小游戏** | `dist-platforms/xiaohongshu/` (`xiaohongshu-minigame-1.0.0.zip`) | **3.80 MB / 4.00 MB** | **打包与 4MB 主包预算校验通过** | 配置 `XHS_APPID` / `XHS_UPLOAD_TOKEN` 后执行 `npm run upload:xiaohongshu` |
| **TapTap 小游戏** | App ID `1093170` (`V-20261209`) | **3.27 MB** | **智能预审通过 · 已提交审核（`审核中`）** | `block-squad-h5-1.0.0.zip`（横屏 + 90°直角图标 + 合规主标题Banner + 5张截图，过审后立即发布） |
| **itch.io** | `pan-yee/block-squad` (`block-squad-h5-1.0.0.zip`) | **3.26 MB** | **已公开发布最新版（`PUBLISHED`）** | https://pan-yee.itch.io/block-squad （`1280×720` 横屏直玩 + 1-2人联机元数据 + 5 张实机图） |
| **Game Jolt** | `block-squad` (`1127738`) | **3.26 MB** | **已公开发布最新版（`PUBLISHED`）** | https://gamejolt.com/games/block-squad/1127738 （HTML5 在线试玩 + 封面与 5 张实机图） |
| **CrazyGames / Poki** | `release/crazygames-h5/` | **3.26 MB** | **已填完提交前检查清单；需拖拽解压目录** | CrazyGames 不支持直接传 `.zip`，需在提交页直接拖入 `release/crazygames-h5/` 目录与 `release/promo/cg-*.jpg` |

---

## 2. 一键构建、测试与上传命令

```powershell
# 1. 一键构建 H5、CrazyGames、TapTap、微信、抖音、小红书全部 6 个发行 ZIP（自动校验 <= 4MB）
npm run build:all

# 2. 运行全端自动化校验（资产完整度 + 4MB 预算 + 零侵权词库 + 数值曲线）
npm test

# 3. 本地预览生产构建 (http://127.0.0.1:4173)
npm start

# 4. 微信小游戏深度加固 & CI 密钥上传（先替换 minigame/project.config.json 中的 appid）
$env:WECHAT_UPLOAD_KEY = "你的私密路径\private.<appid>.key"
npm run upload:wechat

# 5. 小红书小游戏 CLI 上传
$env:XHS_APPID = "你的小红书AppID"
$env:XHS_UPLOAD_TOKEN = "你的小红书Token"
npm run upload:xiaohongshu
```

---

## 3. 合规商店资料库（100% 原创积木题材 · TapTap 智能预审 0 风险）

### 国内平台（微信小游戏 / 抖音 / 小红书 / TapTap）
- **推荐过审名称**：`积木小队`（副标题：`积木战车闯关`）
- **一句话简介（≤30 字）**：`5×5自由拼装3D积木战车！0.25秒完美弹反炸碎巨型Boss`
- **推荐类目**：`射击` / `肉鸽动作` / `休闲闯关`
- **推荐标签**：`积木`、`坦克射击`、`肉鸽闯关`、`拼装DIY`、`双人合作`、`物理破坏`
- **完整游戏简介**：
  > 《积木小队》是一款 3D 物理崩解积木战车闯关肉鸽游戏：
  > - **战前 5×5 自由拼装车库**：在 100 EP 能量核载内自由搭配核心舱、主炮塔与四向反应装甲，实时决定战车推重比移速与抗伤朝向。
  > - **黄金 0.25 秒六边盾弹反**：在敌方炮弹命中瞬间展开六边形蜂窝护盾，触发子弹时间顿帧、60% 冷却返还与 100% 真实破甲黄金反杀光束！
  > - **300 颗粒物理崩解与磁吸龙卷风**：击碎敌车与巨型 Boss 部位后迸溅漫天高光积木颗粒，靠近触发弹性贝塞尔磁吸与 ASMR 音阶爬升升级。
  > - **六大主题章节 18 关 + 多部位 Boss**：玩具房弹簧要塞、荒漠火车峡谷、熔岩传送带熔炉、星际量子甲板，以及深海亚特兰蒂斯与远古恐龙机甲赛季！
  > - **双人磁吸合体 & 积木工坊 UGC**：支持 AI 僚机/双人同屏合体巨坦，内置 16×16 关卡编辑器与免服务器短分享码。
- **开发者的话（TapTap 智能预审 0 风险模板，无引导评价/站外导流）**：
  > 大家好，我是《积木小队》的独立开发者。这款作品源于儿时拼装积木坦克的纯粹快乐——我希望打造一款一炮轰碎敌车时能看到满地彩色积木弹跳飞溅、又能靠 0.25 秒精准开盾弹反技术通关的爽快动作小游戏。游戏坚持零逼氪理念，所有涂装仅改变材质外观与击败礼花，不加任何数值属性；后续我也会持续打磨更多机关章节、Boss 部位机制与积木工坊组件，祝各位指挥官拼得开心、打得痛快！

### 海外平台（itch.io / Game Jolt / CrazyGames / Poki）
- **Title**：`Block Squad — 3D Brick Tank Roguelike & Co-op Combiner`
- **Short Tagline**：`Build your 5×5 brick tank, trigger 0.25s hexagonal shield parries, shatter multi-part bosses into 300 flying bricks & fuse into a co-op mega-tank!`
- **Tags (10)**：`roguelike`, `tank`, `shooter`, `bullet-hell`, `3d`, `action`, `boss-rush`, `building`, `co-op`, `html5`

---

## 4. 商店图包与原声母带清单 (`release/promo/` & `canvas/assets/audio/`)

1. `release/promo/icon-512.png`（`512×512`）：微信 / 抖音 / 小红书 / TapTap / PWA 方形应用图标
2. `release/promo/og-cover.jpg`（`1200×630`）：OpenGraph / Twitter Card / Game Jolt 封面
3. `release/promo/itch-cover.jpg`（`630×500`）：itch.io 商店标准封面
4. `release/promo/xhs-cover.jpg`（`900×1200`）：小红书 3:4 竖版主视觉封面
5. `release/promo/banner-1920x1080.jpg`（`1920×1080`）：TapTap / YouTube 横版主视觉
6. `release/promo/cg-landscape-16x9.jpg` / `cg-portrait-2x3.jpg` / `cg-square-1x1.jpg`：CrazyGames / Poki 三尺寸标准封面
7. `release/promo/screenshots/01~07.png`：7 张 1440×900 真实 3D 实机高清截图
8. `canvas/assets/audio/bgm_{lobby,battle,boss}_master.mp3`：**Lyria 3.5** 生成的 3 首完整 3 分钟商业原声母带（同步附于 GitHub Release `v1.0.0`）
