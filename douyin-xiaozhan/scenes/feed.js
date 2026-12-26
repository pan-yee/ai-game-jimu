// Feed 场景（横屏推荐流）：
// - 仅支持独立单击（禁止双击、快速连击、拖动、滑动、长按）
// - 严禁自绘详情入口按钮（外横固定使用平台常驻「进入横屏互动」按钮，不调用 dy.enterDetail 或 dy.setBtnVisibility）
// - 禁止业务弹窗、Toast、Tips、二级面板；在画布内容区即时更新组装部件与试车冲刺状态
// - 使用真实《积木小队》PNG 图集（track.png / cars.png）与 RallyRun 物理模拟，进度共享给详情页

import { RallyRun, paintNames, stages, BLUEPRINT_MILESTONES } from '../shared/jimu-sim.js';
import { RallyStageRenderer, RallyPaint, ink, sun, aqua } from '../shared/jimu-render.js';

const TAP_SLOP = 18;
const TAP_TIME = 750;
const DASH_FINISH_DIST = 112;

export function createScene() {
  let app = null;
  let renderer = null;
  let paint = null;
  let mode = 'turntable'; // 'turntable' | 'dash'
  let run = null;
  let clock = 0;
  let angle = 0;
  let press = null;
  let feedbackText = '';
  let feedbackTimer = 0;
  let dashBricksStart = 0;
  let dashNitroTimer = 0;
  let lastCarRect = null;
  let layoutCache = null;

  function syncLobbyRun() {
    const build = app.store.workshop.build;
    run = new RallyRun(undefined, false, { course: 0, design: build.design });
  }

  function startDash() {
    const build = app.store.workshop.build;
    const part = app.store.previewPart;
    mode = 'dash';
    feedbackText = part === 'spring' ? '3台对手同场 · 点氮气破障冲撞！' : '宽胎扫金砖 · 点氮气冲撞对手！';
    feedbackTimer = 2.6;
    dashBricksStart = 0;
    dashNitroTimer = 0;
    run = new RallyRun(onDashEvent, false, { course: 0, design: build.design });
    run.d = 4;
    run.speed = 11.5;
    // 自动预选当前组装好的部件，让试车一路顺畅体验起跳/吸砖
    run.choose(part === 'spring' ? -1 : 1);
    renderer.reset();
    renderer.effect(part);
    app.audio.setTrack('battle');
    app.audio.playSfx('boost');
    app.vibrate();
  }

  function finishDash(interrupted = false) {
    dashNitroTimer = 0;
    const earnedBricks = Math.max(0, (run?.bricks || 0) - dashBricksStart);
    const smashedTotal = (run?.barriersSmashed || 0) + (run?.takedowns || 0);
    const earnedScore = Math.max(
      earnedBricks * 25 + (run?.boosts || 0) * 80 + (run?.takedowns || 0) * 150,
      interrupted ? 0 : 180,
    );
    if (!interrupted && (earnedBricks > 0 || earnedScore > 0)) {
      const coins = app.store.recordFeedDash(earnedBricks, earnedScore, smashedTotal);
      feedbackText = `第${run?.raceRank || 1}名完赛！金砖 +${earnedBricks} · 金币 +${coins}`;
      feedbackTimer = 3.2;
      renderer.effect('finish');
      app.audio.playSfx('victory');
      app.vibrate();
    } else if (interrupted) {
      feedbackText = '已返回造车转盘';
      feedbackTimer = 1.6;
    }
    mode = 'turntable';
    syncLobbyRun();
    app.audio.setTrack('lobby');
  }

  function onDashEvent(ev) {
    if (!app || !renderer) return;
    renderer.effect(ev);
    if (ev === 'brick' || ev === 'bank') {
      app.audio.playSfx(ev === 'bank' ? 'bank' : 'brick', 0.65);
    } else if (ev === 'jump' || ev === 'manualJump') {
      app.audio.playSfx('spring', 0.72);
      feedbackText = ev === 'manualJump' ? '液压起跳越障！' : '飞跃断桥！';
      feedbackTimer = 1.3;
    } else if (ev === 'boost') {
      app.audio.playSfx('boost', 0.72);
      feedbackText = '穿过加速绿门 +80！';
      feedbackTimer = 1.3;
    } else if (ev === 'hit') {
      app.audio.playSfx('hit', 0.7);
      feedbackText = '撞到路障！点氮气直接碾碎';
      feedbackTimer = 1.3;
    } else if (ev === 'spring' || ev === 'wide') {
      app.audio.playSfx('snap', 0.72);
    } else if (ev === 'nitroStart') {
      app.audio.playSfx('nitro', 0.76);
      feedbackText = '氮气撞盾开启 · 碾碎路障！';
      feedbackTimer = 1.3;
    } else if (ev === 'nitroSmash') {
      app.audio.playSfx('takedown', 0.78);
      feedbackText = '冲撞破障 +8 金砖！';
      feedbackTimer = 1.4;
      app.vibrate();
    } else if (ev === 'nearMiss') {
      app.audio.playSfx('nearmiss', 0.72);
      feedbackText = '擦身漂移 +氮气！';
      feedbackTimer = 1.2;
    } else if (ev === 'missileFire') {
      app.audio.playSfx('missile', 0.75);
      feedbackText = '双联火箭弹发射！';
      feedbackTimer = 1.1;
    } else if (ev === 'missileHit') {
      app.audio.playSfx('smash', 0.75);
      feedbackText = '导弹爆破路障！';
      feedbackTimer = 1.3;
    } else if (ev === 'takedown') {
      app.audio.playSfx('takedown', 0.82);
      feedbackText = '击毁对手 +15 金砖！';
      feedbackTimer = 1.5;
      app.vibrate();
    }
  }

  function computeLayout() {
    if (layoutCache) return layoutCache;
    const safe = app.safe;
    const sw = Math.max(120, safe.right - safe.left);
    const sh = Math.max(100, safe.bottom - safe.top);
    const wide = sw >= sh * 1.15;
    const u = Math.min(sw / 560, sh / 300, 1.32);

    // 顶部信息条按自身 Y 区间居中，不受右下局部避让影响
    const topBand = app.centeredBand(safe.top, safe.top + 36 * u);
    const topY = safe.top + 17 * u;

    // 底部交互行独立避让 safeArea 与 avoidAreas，留出与底部平台常驻按钮的清晰间距
    const btnH = Math.max(44, Math.round(44 * u));
    const bottomGap = Math.max(6, Math.round(8 * u));
    const rowY = safe.bottom - bottomGap - btnH / 2;
    const rowBand = app.placeCenteredHitbox({
      width: Math.min(sw - 12, Math.max(256, Math.round(396 * u))),
      height: btnH,
      preferredY: rowY,
      hardMinWidth: 248,
      minHeight: 44,
      bottomGap,
      avoidGap: 6,
    });

    const gap = Math.max(6, Math.round(8 * u));
    const btnW3 = Math.max(76, (rowBand.width - gap * 2) / 3);
    const turntableButtons = [
      {
        id: 'spring',
        label: '装弹簧',
        icon: 'spring',
        x: rowBand.x + btnW3 / 2,
        y: rowBand.cy,
        w: btnW3,
        h: rowBand.height,
      },
      {
        id: 'wide',
        label: '装宽胎',
        icon: 'wide',
        x: rowBand.cx,
        y: rowBand.cy,
        w: btnW3,
        h: rowBand.height,
      },
      {
        id: 'dash',
        label: '试车冲刺',
        icon: 'arrow',
        x: rowBand.x + rowBand.width - btnW3 / 2,
        y: rowBand.cy,
        w: btnW3,
        h: rowBand.height,
      },
    ];

    const dashButtons = [
      {
        id: 'lane',
        label: '切换车道',
        icon: 'arrow',
        x: rowBand.x + btnW3 / 2,
        y: rowBand.cy,
        w: btnW3,
        h: rowBand.height,
      },
      {
        id: 'combat',
        label: '氮气导弹',
        icon: 'nitro',
        x: rowBand.cx,
        y: rowBand.cy,
        w: btnW3,
        h: rowBand.height,
      },
      {
        id: 'back',
        label: '返回转盘',
        icon: 'back',
        x: rowBand.x + rowBand.width - btnW3 / 2,
        y: rowBand.cy,
        w: btnW3,
        h: rowBand.height,
      },
    ];

    layoutCache = {
      safe,
      sw,
      sh,
      wide,
      u,
      topBand,
      topY,
      rowBand,
      turntableButtons,
      dashButtons,
    };
    return layoutCache;
  }

  function findHit(p) {
    const lay = computeLayout();
    const list = mode === 'dash' ? lay.dashButtons : lay.turntableButtons;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.y - b.y) <= b.h / 2) {
        return { kind: b.id, rect: b };
      }
    }
    // 允许单击转盘上的 3D 积木车直接切换涂装与车顶积木（热区严格限制在安全区内）
    if (mode === 'turntable' && lastCarRect && app.isPointInteractive(p)) {
      const r = lastCarRect;
      if (Math.abs(p.x - r.x) <= r.w / 2 && Math.abs(p.y - r.y) <= r.h / 2) {
        return { kind: 'paint', rect: r };
      }
    }
    return null;
  }

  function executeTap(kind) {
    if (mode === 'turntable') {
      if (kind === 'spring' || kind === 'wide') {
        app.store.setPreviewPart(kind);
        renderer.effect(kind);
        app.audio.playSfx('snap', 0.78);
        app.vibrate();
        feedbackText = kind === 'spring' ? '已装配弹簧悬架 · 断桥飞跃！' : '已装配宽胎底盘 · 沙地扫金砖！';
        feedbackTimer = 2.0;
        return;
      }
      if (kind === 'paint') {
        const nextPaint = app.store.cyclePaintAndPattern();
        syncLobbyRun();
        renderer.effect('booster');
        app.audio.playSfx('snap', 0.78);
        app.vibrate();
        feedbackText = `已装火箭 · ${paintNames[nextPaint]}涂装就位！`;
        feedbackTimer = 2.1;
        return;
      }
      if (kind === 'dash') {
        startDash();
        return;
      }
    } else if (mode === 'dash' && run) {
      if (kind === 'back') {
        app.audio.playSfx('click', 0.65);
        finishDash(true);
        return;
      }
      if (kind === 'combat') {
        // Pure single-tap combat burst: fires homing missiles if ready + triggers timed Nitro ramming burst!
        let acted = false;
        if (run.canFireMissiles) {
          acted = run.fireMissiles() || acted;
        }
        if (run.nitro >= 6) {
          dashNitroTimer = 1.35;
          run.setNitro(true);
          acted = true;
        } else if (run.canManualJump) {
          acted = run.triggerJump() || acted;
        }
        if (!acted) {
          app.audio.playSfx('click', 0.55);
          feedbackText = '收集金砖充能氮气！';
          feedbackTimer = 1.0;
        }
        app.vibrate();
        return;
      }
      if (kind === 'lane') {
        if (run.waitingGate >= 0) {
          const nextSide = run.pending === -1 ? 1 : -1;
          run.choose(nextSide);
          feedbackText = nextSide < 0 ? '切往左侧装配门！' : '切往右侧装配门！';
        } else if (run.canTrick) {
          run.trick();
          app.audio.playSfx('trick', 0.75);
          feedbackText = `触发 ${run.trickName} +${run.trickPoints}！`;
        } else {
          const nextLane = run.target <= -1 ? 0 : run.target < 1 ? 1 : -1;
          run.tapLane(nextLane);
          app.audio.playSfx('click', 0.6);
          feedbackText = nextLane < 0 ? '切往左道' : nextLane > 0 ? '切往右道' : '切往中道';
        }
        feedbackTimer = 1.2;
        app.vibrate();
      }
    }
  }

  return {
    mount(hostApp) {
      app = hostApp;
      renderer = new RallyStageRenderer();
      paint = null;
      mode = 'turntable';
      clock = 0;
      angle = 0;
      press = null;
      feedbackText = '';
      feedbackTimer = 0;
      layoutCache = null;
      syncLobbyRun();
      app.audio.setTrack('lobby');
    },

    unmount() {
      press = null;
      layoutCache = null;
      lastCarRect = null;
      renderer = null;
      paint = null;
      run = null;
      app = null;
    },

    onLayout() {
      press = null;
      layoutCache = null;
    },

    cancelPress() {
      press = null;
    },

    update(dt) {
      clock += dt;
      angle += dt * 0.42;
      if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
      if (mode === 'dash' && run) {
        if (dashNitroTimer > 0) {
          dashNitroTimer = Math.max(0, dashNitroTimer - dt);
          if (dashNitroTimer === 0) run.setNitro(false);
        }
        if (run.waitingGate >= 0 && !run.pending) {
          run.choose(app.store.previewPart === 'spring' ? -1 : 1);
        }
        run.advance(dt);
        if (run.d >= DASH_FINISH_DIST || run.over) {
          finishDash(false);
        }
      }
      return true;
    },

    onPointer(type, p, e) {
      if (!app) return;
      if (type === 'pointerdown') {
        if (!press || e.timeStamp - press.time > TAP_TIME) {
          const hit = findHit(p);
          if (hit) {
            press = { id: e.pointerId, x: p.x, y: p.y, time: e.timeStamp, moved: false, kind: hit.kind, rect: hit.rect };
            app.invalidate();
          }
        }
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      if (!press.moved && Math.hypot(p.x - press.x, p.y - press.y) > TAP_SLOP) {
        press.moved = true;
        app.invalidate();
      }
      if (type === 'pointerup' && !press.moved && e.timeStamp - press.time <= TAP_TIME) {
        const r = press.rect;
        if (Math.abs(p.x - r.x) <= r.w / 2 + 12 && Math.abs(p.y - r.y) <= r.h / 2 + 12) {
          executeTap(press.kind);
        }
      }
      if (type === 'pointerup' || type === 'pointercancel') {
        press = null;
        app.invalidate();
      }
    },

    render(ctx) {
      if (!app || !renderer || !run) return;
      if (!paint || paint.c !== ctx) paint = new RallyPaint(ctx);
      const lay = computeLayout();
      paint.u = lay.u;
      paint.font = app.font;

      app.applyLogicalTransform(ctx);
      const isLobby = mode === 'turntable';
      const compactFeed = isLobby && app.h <= 260;
      ctx.save();
      if (compactFeed) ctx.translate(0, -10);
      const carMeta = renderer.render(
        ctx,
        app.w,
        compactFeed ? app.h + 14 : app.h,
        run,
        isLobby,
        app.store.previewPart,
        angle,
        0.016,
        app.font,
        null,
        isLobby,
      );
      ctx.restore();

      if (isLobby && carMeta) {
        lastCarRect = {
          x: carMeta.carX,
          y: carMeta.carY - (compactFeed ? 10 : 0),
          w: Math.max(96, carMeta.carW * 0.72),
          h: Math.max(84, carMeta.carW * 0.56),
        };
      } else {
        lastCarRect = null;
      }

      const u = lay.u;
      // 顶部单行紧凑胶囊（严守顶部安全区并水平居中）
      const topW = Math.min(lay.topBand.width - 8, 376 * u);
      const topH = Math.max(24, 26 * u);
      const topFontScale = Math.max(u, 0.88);
      paint.badge(lay.topBand.cx, lay.topY, topW, topH, ink, '#ffffff', 12);
      if (isLobby) {
        const curStage = app.store.season.next + 1;
        const bp = app.store.getBlueprintSummary();
        const topLabel = `积木小队 · 巡回第 ${curStage}/${stages.length} 关 · 蓝图 ${bp.unlocked.length}/${BLUEPRINT_MILESTONES.length} · 金币 ${app.store.season.coins}`;
        paint.u = topFontScale;
        paint.text(topLabel, lay.topBand.cx, lay.topY, 12.5, '#ffffff', 0, topW - 18 * u);
        paint.u = u;
      } else {
        const pct = Math.min(100, Math.round((run.d / DASH_FINISH_DIST) * 100));
        const dashLabel = `第${run.raceRank}/4名 · 冲刺 ${pct}% · 氮气 ${Math.round(run.nitro)}% · 金砖 ${run.bricks}`;
        paint.u = topFontScale;
        paint.text(dashLabel, lay.topBand.cx, lay.topY, 12.5, run.nitroActive ? '#42f6ff' : sun, 0, topW - 18 * u);
        paint.u = u;
        // Compact slim nitro gauge directly beneath top capsule
        const barW = Math.min(lay.topBand.width - 48, 220 * u);
        const barY = lay.topY + topH / 2 + 7 * u;
        paint.bar(lay.topBand.cx, barY, barW, 7 * u, run.nitro / 100, ink, run.nitroActive ? '#1ef5ff' : sun, 4);
      }

      if (isLobby) {
        // 原版倾斜双字漫画标题，位于左侧清爽留白区，绝不压盖右侧 3D 积木车
        const titleX = lay.wide
          ? lay.safe.left + Math.min(lay.sw * 0.27, 174 * u)
          : lay.topBand.cx;
        const titleY = lay.wide
          ? lay.safe.top + lay.sh * 0.40
          : lay.safe.top + Math.min(lay.sh * 0.24, 72 * u);
        const titleSize = lay.wide ? Math.min(42, (lay.sw / u) * 0.078) : Math.min(34, (lay.sw / u) * 0.11);
        const scale = Math.min(1, titleSize / 40);

        ctx.save();
        ctx.translate(titleX, titleY);
        ctx.rotate(-0.072);
        ctx.transform(1, 0, -0.1, 1, 0, 0);

        const tagY = -(titleSize * 0.68 + 12 * scale) * u;
        paint.rect(0, tagY, 152 * scale * u, 22 * scale * u, ink, 5);
        paint.icon('flag', -58 * scale * u, tagY, 13 * u * scale, sun);
        paint.text('珊瑚海湾 · 366 m', 10 * scale * u, tagY, 12.5 * scale, '#ffffff');

        for (const shadow of [true, false]) {
          for (const side of [-1, 1]) {
            paint.text(
              side < 0 ? '疯狂' : '造车',
              side * titleSize * u * 0.96,
              shadow ? titleSize * u * 0.11 : 0,
              titleSize,
              shadow ? ink : side < 0 ? '#ffffff' : sun,
              titleSize * 0.14,
            );
          }
        }

        const ribbonY = (titleSize * 0.72 + 12 * scale) * u;
        const ribbonW = Math.min(lay.sw * (lay.wide ? 0.45 : 0.84), 216 * u);
        paint.rect(0, ribbonY + 3 * u, ribbonW, 24 * u, ink, 6);
        paint.rect(0, ribbonY, ribbonW, 24 * u, '#ffffff', 6);
        paint.u = topFontScale;
        paint.text(
          feedbackTimer > 0 && feedbackText ? feedbackText : '点车身装火箭 · 点试车氮气破障！',
          0,
          ribbonY,
          11,
          ink,
          0,
          ribbonW - 20 * u,
        );
        paint.u = u;
        ctx.restore();
      } else if (feedbackTimer > 0 && feedbackText) {
        const msgW = Math.min(lay.topBand.width - 16, 280 * u);
        const msgY = lay.topY + topH / 2 + 24 * u;
        paint.rect(lay.topBand.cx, msgY, msgW, 22 * u, 'rgba(16,39,76,0.92)', 10);
        paint.u = topFontScale;
        paint.text(feedbackText, lay.topBand.cx, msgY, 12, '#ffffff', 0, msgW - 14 * u);
        paint.u = u;
      }

      // 底部单击交互行（严格位于安全区内，绝不绘制自定义详情入口按钮）
      const btns = isLobby ? lay.turntableButtons : lay.dashButtons;
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        const isPressed = press && !press.moved && press.kind === b.id;
        let style = 'dark';
        if (b.id === 'spring') style = app.store.previewPart === 'spring' ? 'gold' : 'dark';
        else if (b.id === 'wide') style = app.store.previewPart === 'wide' ? 'blue' : 'dark';
        else if (b.id === 'dash') style = 'green';
        else if (b.id === 'lane') style = 'gold';
        else if (b.id === 'combat') style = run?.nitroActive ? 'cyan' : run?.canFireMissiles ? 'orange' : 'blue';
        else if (b.id === 'back') style = 'dark';

        paint.face(b.x, b.y + (isPressed ? 2 : 0), b.w, b.h, style, isPressed);
        const txtCol = style === 'dark' ? '#ffffff' : ink;
        const iconSize = Math.min(16, b.h * 0.36);
        const hasRoom = b.w >= 96;
        paint.u = 1;
        if (hasRoom) {
          paint.icon(b.icon, b.x - b.w * 0.28, b.y + (isPressed ? 1 : -1), iconSize, txtCol);
          paint.text(b.label, b.x + b.w * 0.1, b.y + (isPressed ? 1 : -1), 14, txtCol, 0, b.w * 0.62);
        } else {
          paint.text(b.label, b.x, b.y + (isPressed ? 1 : -1), 13.5, txtCol, 0, b.w - 10);
        }
        paint.u = u;
      }
    },
  };
}
