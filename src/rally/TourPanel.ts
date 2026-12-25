import { chassisHints, chassisNames, goalMet, goalProgress, stages, type TourStage } from './TourStages';
import {
  chapter,
  cupStage,
  legStage,
  skins,
  type TourSeason,
  type TourMode,
  type Payout,
} from './TourSeason';
import { cssHex, worlds } from './TourWorlds';
import { paints, combinations, carName } from './Workshop';
import type { RallyRun } from './RallyRun';

export type Tab = TourMode | 'closet';
const tabNames: Record<Tab, string> = { tour: '巡回赛', weekly: '周赛', endless: '无尽', closet: '收藏' };
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
const starCascade = (n: number) =>
  [0, 1, 2]
    .map((i) => `<span class="rt-star${i < n ? ' on' : ''}" style="--i:${i}">${i < n ? '★' : '☆'}</span>`)
    .join('');
const pad = (n: number) => String(n).padStart(2, '0');
const cloud = (x: number, y: number) =>
  `<path transform="translate(${x} ${y})" fill="#fff" opacity=".35" d="M0 10h10V4h16V0h17v5h11v5h13v6H0Z"/>`;
function skyline(world: number) {
  const dark = world === 5 || world === 7;
  return `<svg class="rt-land" aria-hidden="true" viewBox="0 0 400 154" preserveAspectRatio="none">
    <circle cx="295" cy="40" r="28" fill="${dark ? '#fff6ee' : '#fff5a1'}" opacity=".82"/>
    ${cloud(19, 15)}${cloud(258, 40)}${cloud(97, 74)}
    <path fill="var(--ink2)" opacity=".39" d="M0 54H20V36h20v18h12v20h30v13h27V67h23V51h40v16h33V51h17V26h22v26h14v23h67V55h23V31h24v15h10v10h18v110H0z"/>
    <path fill="var(--ink2)" opacity=".52" d="M0 103h20V91h60v15h30v16h44V89h14V77h18v16h50v12h14v15h65V84h34V64h18v17h33v90H0z"/>
    <path stroke="#082748" stroke-width="19" opacity=".65" fill="none" d="M50 38H342Q377 38 377 77T342 116H50"/>
    <path stroke="#fff" stroke-width="2" stroke-dasharray="7 7" fill="none" d="M50 38H342Q377 38 377 77T342 116H50"/></svg>`;
}
function stageMap(season: TourSeason, s: TourStage) {
  const first = s.world * 8;
  const nodes = stages
    .slice(first, first + 8)
    .map((level, i) => {
      const locked = !season.unlocked(level.id);
      return `<button data-do="level" data-value="${level.id}" aria-label="第${level.id + 1}关 ${level.title}${locked ? ' 未解锁' : ''}" aria-pressed="${s === level}" class="${locked ? 'locked' : ''}" style="grid-column:${i < 4 ? i + 1 : 8 - i};grid-row:${i < 4 ? 1 : 2}">
       <strong>${locked ? '<i class="rt-lock"></i>' : pad(level.id + 1)}</strong>
       <small>${locked ? pad(level.id + 1) : stars(season.stars[level.id])}</small></button>`;
    })
    .join('');
  return `<div class="rt-world">
    <button data-do="world" data-value="-1" aria-label="上一章">‹</button>
    <b>${pad(s.world + 1)}　${worlds[s.world].name}</b>
    <span>★ ${season.stars.slice(first, first + 8).reduce((sum, x) => sum + x, 0)}/24</span>
    <button data-do="world" data-value="1" aria-label="下一章">›</button>
  </div><div class="rt-map">${skyline(s.world)}${nodes}</div>`;
}

function chassis(t: TourSeason) {
  return `<div class="rt-tuning">
    <div>${chassisNames.map((name, i) => `<button data-do="chassis" data-value="${i}" aria-pressed="${i === t.chassis}">${name}</button>`).join('')}</div>
    <small>${chassisHints[t.chassis]} <button data-do="showroom">实车试装 ›</button></small></div>`;
}
function wardrobe(t: TourSeason, id: number, design: string, canTrial: boolean) {
  const item = skins[id],
    owned = t.skins.has(id),
    equipped = item.design === design;
  const roof = (n: number) =>
    `<span class="rt-roof" style="--base:${paints[n % 4]}">${[...skins[n].design.slice(1)].map((x) => `<i class="block${x}"></i>`).join('')}</span>`;
  return `<div>
    <div class="rt-sub"><b>积木车顶</b><small>已收藏 ${t.skins.size}/32</small></div>
    <div class="rt-swatches">${skins.map((s, i) => `<button data-do="skin" data-value="${i}" aria-label="${s.name}" aria-pressed="${id === i}" class="${t.skins.has(i) ? 'owned' : ''}">${roof(i)}</button>`).join('')}</div>
    <div class="rt-kit">${roof(id)}<div><b>${item.name}</b><small>装车后可在造车台继续改装</small></div></div>
    <button class="rr-button primary" data-do="equip" ${equipped || (!owned && t.coins < item.price) ? 'disabled' : ''}>${equipped ? '已装车' : owned ? '装上车顶' : t.coins >= item.price ? '用 ' + item.price + ' 枚金币兑换并装车' : '还差 ' + (item.price - t.coins) + ' 枚金币'}</button>
    ${canTrial && !owned && !equipped ? '<button data-do="trialSkin" class="rt-quiet">看视频试驾一局 · 第 ' + (t.next + 1) + ' 关</button>' : ''}</div>
    <div><div class="rt-sub"><b>车型图鉴</b><small>已冲线 ${t.catalogue.size}/32</small></div>
    ${chassis(t)}<div class="rt-cars">${combinations.map((route, i) => `<button data-do="showroom" data-value="${i}" class="${t.catalogue.has(8 * t.chassis + i) ? 'got' : ''}">${t.catalogue.has(8 * t.chassis + i) ? '★' : '☆'} ${carName(route)}</button>`).join('')}</div>
    <div class="rt-pass"><b>本季车手奖励　${t.tier}/10</b><progress max="1000" value="${t.seasonXp}"></progress>
    <small>每 100 经验自动领 25 金币，四周一季。<br>当前第 ${(t.week % 4) + 1} 周 · ${t.seasonXp} 经验 · 累计 ${(t.totalDistance / 1000).toFixed(1)} km</small></div>
    <button class="rt-quiet" data-do="metrics">查看本机试玩记录</button></div>`;
}
function weekly(t: TourSeason, notice: string, opponent: string) {
  return `<div><div class="rt-sub"><b>好友周榜</b><small>仅本机 · 周一更新</small></div>
    <div class="rt-scroll">${t.board.map((r, i) => `<button data-do="opponent" data-value="${r.owner}" aria-pressed="${opponent === r.hash}"><em>${pad(i + 1)}</em><b>${r.owner ? '对手 ' + r.owner : '我'}</b><span>${r.goal.seconds.toFixed(2)}s</span>${r.goal.score} 分</button>`).join('') || '<p>冲线后在这里留下第一条纪录。<br>邀请朋友比一比谁的总分更高！</p>'}</div>
    <div class="rt-input"><input id="rt-code" aria-label="周赛挑战码" placeholder="粘贴本周挑战码或链接" maxlength="2048"><button data-do="acceptCup">加入</button></div>
    <small aria-live="polite">${notice || '点榜单选幽灵车，最多保存 8 条对手成绩。'}</small>
    ${t.cup ? '<button class="rt-quiet" data-do="shareCup">分享我的周赛纪录</button>' : ''}
    <div class="rr-share" aria-live="polite"></div></div>`;
}

export function tourPanel(
  t: TourSeason,
  tab: Tab,
  id: number,
  skinId: number,
  design: string,
  notice: string,
  opponent: string,
  canTrial = false,
) {
  const s = tab === 'weekly' ? cupStage(t.week) : tab === 'endless' ? legStage(0) : stages[id];
  const w = worlds[s.world],
    locked = tab === 'tour' && !t.unlocked(s.id);
  const head = `<div class="rt-header"><button data-do="home" aria-label="返回首页">‹</button>
    <h2>世界巡回赛</h2><span>Lv.${t.level}</span><strong>★ ${t.total}</strong><strong><i class="rt-coin"></i> ${t.coins}</strong></div>
    <nav>${(Object.keys(tabNames) as Tab[]).map((k) => `<button data-do="tourTab" data-value="${k}" aria-pressed="${k === tab}">${tabNames[k]}</button>`).join('')}</nav>`;
  const launch = `<button class="rr-button primary" data-do="${locked ? 'tour' : 'launchTour'}">${locked ? '前往第 ' + (t.next + 1) + ' 关' : tab === 'weekly' ? '挑战周赛' : tab === 'endless' ? '开始接力' : '出发　›'}</button>`;
  let body;
  if (tab === 'closet') body = wardrobe(t, skinId, design, canTrial);
  else {
    const left =
      tab === 'tour'
        ? `<div>${stageMap(t, s)}
        <div class="rt-sub"><span>${t.stars.filter(Boolean).length} / 64 关</span><span>${t.total} / 192 ★</span></div>
        <progress max="64" value="${t.stars.filter(Boolean).length}"></progress></div>`
        : tab === 'weekly'
          ? weekly(t, notice, opponent)
          : `<div><div class="rt-sub"><b>三颗心，能跑多远？</b></div><div class="rt-distance"><b>${t.endless}</b> 米<small>个人最远距离</small></div>
        <p>冲线就能进入下一棒，掉落的车轮不会复原。每一棒都能换一组零件，坚持到最后一个轮子！</p></div>`;
    const right = `<div class="rt-brief">
      <h3><i class="rr-check"></i> ${tab === 'tour' ? chapter(s) : w.name}　${s.title}</h3>
      ${
        tab === 'tour'
          ? `<ul>${s.goals.map((g, i) => `<li><b>${i ? '★' : '必达'}</b> ${g} </li>`).join('')}</ul>
       ${locked ? '<small>先通过上一关才能出发</small>' : t.best[id] ? '<small>最佳 ' + t.best[id] + ' 分　' + stars(t.stars[id]) + '</small>' : ''}`
          : tab === 'weekly'
            ? ' <p>统一使用标准底盘，限时与碰撞限制取消。完赛按总分排名，同分用时短者胜。每周首次有效上榜另得 30 金币。</p>'
            : '<p>全程不限时。每棒冲线都能获得金币和经验，重开会从第一棒计起。</p>'
      }
      <div class="rt-route">推荐　${s.tips.join(' › ')}</div>
      ${tab !== 'weekly' ? chassis(t) : opponent ? '<small>已选幽灵车 · 再点一次可取消</small>' : ''}${launch}</div>`;
    body = left + right;
  }
  return `<div class="rr-overlay rt-overlay" style="--sea:${w.color};--ink2:${w.ink};--sky:${cssHex(w.sky[1])}"><section class="rt-page rt-${tab}" role="dialog" aria-label="世界巡回赛">${head}<div class="rt-body">${body}</div></section></div>`;
}

export function tourResults(
  run: RallyRun,
  p: Payout,
  mode: TourMode,
  t: TourSeason,
  distance: number,
  canDouble: boolean,
  opponentScore?: number,
  analysis = '',
) {
  const s = run.stage!,
    cup = mode === 'weekly',
    relay = mode === 'endless',
    clear = !!p.stars;
  const headline =
    run.tourFailure ||
    (!run.finished
      ? '车身散架了'
      : cup
        ? '周赛冲线'
        : relay
          ? '接力成功'
          : clear
            ? run.wheels === 1
              ? '独轮冲线！'
              : '挑战成功'
            : '差一点达标');
  const next = clear && !cup && (relay || s.id + 1 < stages.length);
  const diff = run.score - (opponentScore ?? 0);
  const report = cup
    ? opponentScore && clear
      ? diff === 0
        ? '与对手同分'
        : (diff > 0 ? '领先对手 ' : '落后对手 ') + Math.abs(diff) + ' 分'
      : '本周个人最佳 ' + (t.board.find((entry) => !entry.owner)?.goal.score || 0) + ' 分'
    : relay
      ? '累计 ' + Math.floor(distance + run.d) + ' 米 · 最远 ' + t.endless + ' 米'
      : s.goals
          .map(
            (goal, i) =>
              `<span class="${goalMet(s, run, i) && run.finished ? 'ok' : ''}">${goal} <b>${goalProgress(s, run, i)}</b></span>`,
          )
          .join('');
  return `<div class="rr-overlay rr-podium rt-end"><section class="rr-sheet result">
      <b class="rr-ribbon">${headline}</b>
      <h3>${cup || relay ? worlds[s.world].name : chapter(s)} · ${s.title}</h3>
      <strong class="rt-stars">${cup || relay ? run.score + ' 分' : starCascade(p.stars)}</strong>
      <div class="rt-report">${report}</div>
      <small>${run.time.toFixed(2)} s　${run.bricks} 金砖　${run.boosts} / 6 绿门${mode === 'tour' ? '　' + run.score + ' 分' : ''}</small>
      ${p.coins ? `<div class="rt-loot">${p.discovered ? '新车入册 · ' : ''}${p.levelUp ? '升级！ ' : ''}经验 +${p.xp}　金币 +${p.coins * (p.doubled ? 2 : 1) + p.bonus}</div>` : analysis ? '' : '<small>跟随绿门提示，试试推荐的零件组合</small>'}
      ${analysis}
      ${p.coins && canDouble && !p.doubled ? `<button data-do="double" class="rt-quiet">看视频再领 ${p.coins} 金币</button>` : ''}
      <button class="rr-button primary" data-do="${next ? 'tourNext' : 'retry'}">${next ? (relay ? '继续接力' : '下一关　›') : relay ? '从头挑战' : '再来一局'}</button>
      <div class="rr-row"><button class="rr-link" data-do="tourBack">${tabNames[mode]}</button>${next ? '<button class="rr-link" data-do="retry">' + (relay ? '从头挑战' : '再挑战') + '</button>' : ''}
      ${run.finished ? '<button class="rr-link" data-do="replay">精彩回放</button>' : ''}${cup && t.cup ? '<button class="rr-link" data-do="shareCup">分享最佳</button>' : ''}<button class="rr-link" data-do="home">首页</button></div>
      <div class="rr-share" aria-live="polite"></div>
    </section></div>`;
}
