# Changelog

## [3.1.0] - 2026-12-25

### Added
- **World Tour 64 Events & 4 Chassis**: Eight themed worlds with 64 playable stages, 192 stars, practice mode, live 3D garage try-on, post-race 6-gate coaching feedback, shareable battle poster generation, weekly cup ghost-code leaderboard, endless relay mode, and 32 redeemable roof paints.

### Polished (10/10 Visual, Audio & UX Pass)
- **Procedural Studio Environment IBL (`src/rally/StudioEnv.ts`)**: 64×32 PMREM studio-sky reflection map with zero download bloat, paired with multi-channel ABS PBR materials and multi-part breakaway VFX across rally cars, tracks, and islands.
- **Responsive Audio & HUD Polish**: Velocity-reactive engine/drift/combo audio, gesture-guarded `navigator.vibrate`, theme-native SVG icons for classic tank mode, tightened desktop/mobile HUD spacing, and `140/140` passing automated tests.
- **All 6 Platform Packages Rebuilt**: `dist/` (`3.97 MB / 4.00 MB`), `minigame/` / `douyin-minigame/` / `dist-platforms/xiaohongshu/` (`3.38 MB / 4.00 MB`), `release/*-3.1.0.zip`, and `dist-platforms/offline/积木小队-疯狂造车.html`.

## [2.0.0] - 2026-12-16

- 疯狂造车加入三张赛道、六种累积套件、六道绿门、受损掉轮和城堡冲击结算。
- 新增造车台、车型收藏、每日挑战和本机试玩记录。
- 新挑战码携带车型外观及赛道，旧版挑战码使用 1.1 原有规则。
- 微信、抖音和小红书共用竞速规则及低配置车型图集。

## [1.0.0] - 2026-12-03

### Added
- **Core 3D ABS Brick Engine (`Three.js`)**: Glossy studded brick generator with 5 non-P2W PBR material shaders (`abs`, `crystal`, `gold`, `cyber`, `jelly`) and 2 seasonal chassis models (S1 Atlantis Hydro-Torpedo & S2 Dino Triceratops).
- **6 Chapters × 18 Campaign Stages**: Toy Room Fortress, Desert Canyon Raid (moving toy train & 0.08s chain barrels), Volcanic Lava Reactor (conveyors & erupting vents), Starship Mothership Deck (quantum teleporters & laser gates), S1 Atlantis Deep-Sea, and S2 Ancient Dino-Mecha.
- **6 Giant Multi-Part Destructible Bosses**: Independent 3D sub-assemblies with hit-flash, part-shatter debuffs (armor plow mitigation removal, mortar suppression, 3-leg 5s 2.5× weakpoint paralysis, 4-turret shield break).
- **Golden 0.25s Hex Shield Perfect Parry**: 0.09s hitstop, 60% shield CD refund, 15 gold brick burst, crystal tuning fork audio (`C6+G6+C7`), and 100% armor-piercing golden counter-laser.
- **300-Brick Zero-GC InstancedMesh Shatter & Bezier Magnet Tornado**: Parabolic bounce, 0.1s outward pushback anticipation, and quadratic Bezier tornado curve with +0.03 semitone ASMR pitch ramp.
- **5×5 Stud Grid Brick Garage**: 100 EP budget, weight-to-speed & drift turn rate physics, live 3D holographic turntable, directional reactive armor plates, and 3 quick presets.
- **6 Weapons + 6 Passives + 6 Awakened Evolution Superweapons** with 3D tactile skill shield cards.
- **Co-op Magnetic Combiner Mode**: Solo, AI Wingman, and Local 2P same-keyboard play with 18s dual-turret mega-tank fusion.
- **UGC Brick Workshop**: 16×16 tile editor, RLE + CRC-8 Base64URL (`BSQ1-...`) share codes, 3 official featured maps, and 1-click 3D play.
- **Commercial Audio & Multi-Platform Release**: 3 original **Lyria 3.5** BGM tracks (runtime 42s -14 LUFS loops + archived lossless masters), **CrazyGames SDK v3** lifecycle & rewarded bridge, PWA/OpenGraph/Twitter SEO, and 6 one-click platform ZIPs (`<= 4.00 MB` mini-game budget verified).
