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
import {
  CAR_NAMES_EN,
  CHASSIS_HINTS_EN,
  CHASSIS_NAMES_EN,
  goalLabelEn,
  isEn,
  PAINT_NAMES_EN,
  PART_EN,
  ROOF_NAMES_EN,
  stageTitleEn,
  t,
  WORLD_NAMES_EN,
} from './i18n';

export type Tab = TourMode | 'closet';
const tabNames: Record<Tab, string> = { tour: '巡回赛', weekly: '周赛', endless: '无尽', closet: '收藏' };
const tabNamesEn: Record<Tab, string> = { tour: 'Tour', weekly: 'Weekly', endless: 'Endless', closet: 'Closet' };
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
const starCascade = (n: number) =>
  [0, 1, 2]
    .map((i) => `<span class="rt-star${i < n ? ' on' : ''}" style="--i:${i}">${i < n ? '★' : '☆'}</span>`)
    .join('');
const pad = (n: number) => String(n).padStart(2, '0');
const cloud = (x: number, y: number) =>
  `<path transform="translate(${x} ${y})" fill="#fff" opacity=".35" d="M0 10h10V4h16V0h17v5h11v5h13v6H0Z"/>`;
const worldName = (w: number) => (isEn() ? WORLD_NAMES_EN[w] : worlds[w].name);
const stageTitle = (s: TourStage) => (isEn() ? stageTitleEn(s.world, s.id) : s.title);
const stageGoal = (s: TourStage, i: number) => (isEn() ? goalLabelEn(s.targets[i].kind, s.targets[i].value) : s.goals[i]);
const stageTips = (s: TourStage) =>
  isEn() ? [...s.route].map((p, j) => PART_EN[j][p === 'S' ? 0 : 1].name).join(' › ') : s.tips.join(' › ');
const skinName = (i: number) =>
  isEn() ? `${PAINT_NAMES_EN[i % 4]} · ${ROOF_NAMES_EN[Math.floor(i / 4)]}` : skins[i].name;
const goalProgText = (s: TourStage, run: RallyRun, i: number) => {
  const raw = goalProgress(s, run, i);
  if (!isEn()) return raw;
  return raw
    .replace('已冲线', 'Done')
    .replace('未冲线', 'Missed')
    .replace('已碰撞', 'Hit')
    .replace('无伤', 'Clean')
    .replace('秒', 's');
};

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
  const en = isEn();
  const nodes = stages
    .slice(first, first + 8)
    .map((level, i) => {
      const locked = !season.unlocked(level.id);
      const label = en
        ? `Stage ${level.id + 1} ${stageTitle(level)}${locked ? ' Locked' : ''}`
        : `第${level.id + 1}关 ${level.title}${locked ? ' 未解锁' : ''}`;
      return `<button data-do="level" data-value="${level.id}" aria-label="${label}" aria-pressed="${s === level}" class="${locked ? 'locked' : ''}" style="grid-column:${i < 4 ? i + 1 : 8 - i};grid-row:${i < 4 ? 1 : 2}">
       <strong>${locked ? '<i class="rt-lock"></i>' : pad(level.id + 1)}</strong>
       <small>${locked ? pad(level.id + 1) : stars(season.stars[level.id])}</small></button>`;
    })
    .join('');
  return `<div class="rt-world">
    <button data-do="world" data-value="-1" aria-label="${t('上一章', 'Previous World')}">‹</button>
    <b>${pad(s.world + 1)}　${worldName(s.world)}</b>
    <span>★ ${season.stars.slice(first, first + 8).reduce((sum, x) => sum + x, 0)}/24</span>
    <button data-do="world" data-value="1" aria-label="${t('下一章', 'Next World')}">›</button>
  </div><div class="rt-map">${skyline(s.world)}${nodes}</div>`;
}

function chassis(tSeason: TourSeason) {
  const en = isEn();
  const names = en ? CHASSIS_NAMES_EN : chassisNames;
  const hints = en ? CHASSIS_HINTS_EN : chassisHints;
  return `<div class="rt-tuning">
    <div>${names.map((name, i) => `<button data-do="chassis" data-value="${i}" aria-pressed="${i === tSeason.chassis}">${name}</button>`).join('')}</div>
    <small>${hints[tSeason.chassis]} <button data-do="showroom">${t('实车试装 ›', 'Fit Car ›')}</button></small></div>`;
}
function wardrobe(tSeason: TourSeason, id: number, design: string, canTrial: boolean) {
  const en = isEn();
  const item = skins[id],
    owned = tSeason.skins.has(id),
    equipped = item.design === design;
  const roof = (n: number) =>
    `<span class="rt-roof" style="--base:${paints[n % 4]}">${[...skins[n].design.slice(1)].map((x) => `<i class="block${x}"></i>`).join('')}</span>`;
  return `<div>
    <div class="rt-sub"><b>${t('积木车顶', 'Brick Roofs')}</b><small>${t('已收藏', 'Owned')} ${tSeason.skins.size}/32</small></div>
    <div class="rt-swatches">${skins.map((_, i) => `<button data-do="skin" data-value="${i}" aria-label="${skinName(i)}" aria-pressed="${id === i}" class="${tSeason.skins.has(i) ? 'owned' : ''}">${roof(i)}</button>`).join('')}</div>
    <div class="rt-kit">${roof(id)}<div><b>${skinName(id)}</b><small>${t('装车后可在造车台继续改装', 'Equip to customize further in Garage')}</small></div></div>
    <button class="rr-button primary" data-do="equip" ${equipped || (!owned && tSeason.coins < item.price) ? 'disabled' : ''}>${equipped ? t('已装车', 'Equipped') : owned ? t('装上车顶', 'Equip Roof') : tSeason.coins >= item.price ? (en ? `Unlock & Equip (${item.price} Coins)` : '用 ' + item.price + ' 枚金币兑换并装车') : en ? `Need ${item.price - tSeason.coins} more Coins` : '还差 ' + (item.price - tSeason.coins) + ' 枚金币'}</button>
    ${canTrial && !owned && !equipped ? `<button data-do="trialSkin" class="rt-quiet">${en ? `Try Roof on Stage ${tSeason.next + 1}` : '看视频试驾一局 · 第 ' + (tSeason.next + 1) + ' 关'}</button>` : ''}</div>
    <div><div class="rt-sub"><b>${t('车型图鉴', 'Vehicle Dex')}</b><small>${t('已冲线', 'Cleared')} ${tSeason.catalogue.size}/32</small></div>
    ${chassis(tSeason)}<div class="rt-cars">${combinations.map((route, i) => `<button data-do="showroom" data-value="${i}" class="${tSeason.catalogue.has(8 * tSeason.chassis + i) ? 'got' : ''}">${tSeason.catalogue.has(8 * tSeason.chassis + i) ? '★' : '☆'} ${en ? CAR_NAMES_EN[i] : carName(route)}</button>`).join('')}</div>
    <div class="rt-pass"><b>${t('本季车手奖励', 'Season Pass')}　${tSeason.tier}/10</b><progress max="1000" value="${tSeason.seasonXp}"></progress>
    <small>${en ? `25 Coins every 100 XP · 4-week season.<br>Week ${(tSeason.week % 4) + 1} · ${tSeason.seasonXp} XP · ${(tSeason.totalDistance / 1000).toFixed(1)} km total` : `每 100 经验自动领 25 金币，四周一季。<br>当前第 ${(tSeason.week % 4) + 1} 周 · ${tSeason.seasonXp} 经验 · 累计 ${(tSeason.totalDistance / 1000).toFixed(1)} km`}</small></div>
    <button class="rt-quiet" data-do="metrics">${t('查看本机试玩记录', 'Local Stats')}</button></div>`;
}
function weekly(tSeason: TourSeason, notice: string, opponent: string) {
  const en = isEn();
  return `<div><div class="rt-sub"><b>${t('好友周榜', 'Weekly Board')}</b><small>${t('仅本机 · 周一更新', 'Local · Resets Monday')}</small></div>
    <div class="rt-scroll">${tSeason.board.map((r, i) => `<button data-do="opponent" data-value="${r.owner}" aria-pressed="${opponent === r.hash}"><em>${pad(i + 1)}</em><b>${r.owner ? (en ? `Rival ${r.owner}` : '对手 ' + r.owner) : t('我', 'You')}</b><span>${r.goal.seconds.toFixed(2)}s</span>${r.goal.score} ${t('分', 'pts')}</button>`).join('') || `<p>${t('冲线后在这里留下第一条纪录。<br>邀请朋友比一比谁的总分更高！', 'Finish a run to set your first record.<br>Invite friends and race their ghosts!')}</p>`}</div>
    <div class="rt-input"><input id="rt-code" aria-label="${t('周赛挑战码', 'Weekly Cup Code')}" placeholder="${t('粘贴本周挑战码或链接', 'Paste weekly cup code')}" maxlength="2048"><button data-do="acceptCup">${t('加入', 'Add')}</button></div>
    <small aria-live="polite">${notice || t('点榜单选幽灵车，最多保存 8 条对手成绩。', 'Tap any entry to race its ghost (up to 8 rivals).')}</small>
    ${tSeason.cup ? `<button class="rt-quiet" data-do="shareCup">${t('分享我的周赛纪录', 'Share My Cup Record')}</button>` : ''}
    <div class="rr-share" aria-live="polite"></div></div>`;
}

export function tourPanel(
  tSeason: TourSeason,
  tab: Tab,
  id: number,
  skinId: number,
  design: string,
  notice: string,
  opponent: string,
  canTrial = false,
) {
  const en = isEn();
  const names = en ? tabNamesEn : tabNames;
  const s = tab === 'weekly' ? cupStage(tSeason.week) : tab === 'endless' ? legStage(0) : stages[id];
  const w = worlds[s.world],
    locked = tab === 'tour' && !tSeason.unlocked(s.id);
  const head = `<div class="rt-header"><button data-do="home" aria-label="${t('返回首页', 'Home')}">‹</button>
    <h2>${t('世界巡回赛', 'World Tour')}</h2><span>Lv.${tSeason.level}</span><strong>★ ${tSeason.total}</strong><strong><i class="rt-coin"></i> ${tSeason.coins}</strong></div>
    <nav>${(Object.keys(tabNames) as Tab[]).map((k) => `<button data-do="tourTab" data-value="${k}" aria-pressed="${k === tab}">${names[k]}</button>`).join('')}</nav>`;
  const launch = `<button class="rr-button primary" data-do="${locked ? 'tour' : 'launchTour'}">${locked ? (en ? `Go to Stage ${tSeason.next + 1}` : '前往第 ' + (tSeason.next + 1) + ' 关') : tab === 'weekly' ? t('挑战周赛', 'Race Weekly') : tab === 'endless' ? t('开始接力', 'Start Relay') : t('出发　›', 'LAUNCH ›')}</button>`;
  let body;
  if (tab === 'closet') body = wardrobe(tSeason, skinId, design, canTrial);
  else {
    const left =
      tab === 'tour'
        ? `<div>${stageMap(tSeason, s)}
        <div class="rt-sub"><span>${tSeason.stars.filter(Boolean).length} / 64 ${t('关', 'Stages')}</span><span>${tSeason.total} / 192 ★</span></div>
        <progress max="64" value="${tSeason.stars.filter(Boolean).length}"></progress></div>`
        : tab === 'weekly'
          ? weekly(tSeason, notice, opponent)
          : `<div><div class="rt-sub"><b>${t('三颗心，能跑多远？', '3 Hearts — How Far Can You Go?')}</b></div><div class="rt-distance"><b>${tSeason.endless}</b> ${t('米', 'm')}<small>${t('个人最远距离', 'Personal Best Distance')}</small></div>
        <p>${t('冲线就能进入下一棒，掉落的车轮不会复原。每一棒都能换一组零件，坚持到最后一个轮子！', 'Finish each leg to roll into the next. Lost wheels carry over — pick fresh parts every leg and survive!')}</p></div>`;
    const right = `<div class="rt-brief">
      <h3><i class="rr-check"></i> ${tab === 'tour' ? chapter(s) : worldName(s.world)}　${stageTitle(s)}</h3>
      ${
        tab === 'tour'
          ? `<ul>${s.goals.map((_, i) => `<li><b>${i ? '★' : t('必达', 'Goal')}</b> ${stageGoal(s, i)} </li>`).join('')}</ul>
       ${locked ? `<small>${t('先通过上一关才能出发', 'Clear previous stage to unlock')}</small>` : tSeason.best[id] ? `<small>${t('最佳', 'Best')} ${tSeason.best[id]} ${t('分', 'pts')}　${stars(tSeason.stars[id])}</small>` : ''}`
          : tab === 'weekly'
            ? `<p>${t('统一使用标准底盘，限时与碰撞限制取消。完赛按总分排名，同分用时短者胜。每周首次有效上榜另得 30 金币。', 'Standard chassis only — no timer or hit caps. Ranked by score (fastest tiebreaker). +30 Coins on first weekly entry.')}</p>`
            : `<p>${t('全程不限时。每棒冲线都能获得金币和经验，重开会从第一棒计起。', 'No timer. Earn Coins and XP every leg — restarting resets to Leg 1.')}</p>`
      }
      <div class="rt-route">${t('推荐', 'Best Kit')}　${stageTips(s)}</div>
      ${tab !== 'weekly' ? chassis(tSeason) : opponent ? `<small>${t('已选幽灵车 · 再点一次可取消', 'Ghost selected · Tap again to clear')}</small>` : ''}${launch}</div>`;
    body = left + right;
  }
  return `<div class="rr-overlay rt-overlay" style="--sea:${w.color};--ink2:${w.ink};--sky:${cssHex(w.sky[1])}"><section class="rt-page rt-${tab}" role="dialog" aria-label="${t('世界巡回赛', 'World Tour')}">${head}<div class="rt-body">${body}</div></section></div>`;
}

export function tourResults(
  run: RallyRun,
  p: Payout,
  mode: TourMode,
  tSeason: TourSeason,
  distance: number,
  canDouble: boolean,
  opponentScore?: number,
  analysis = '',
) {
  const en = isEn();
  const names = en ? tabNamesEn : tabNames;
  const s = run.stage!,
    cup = mode === 'weekly',
    relay = mode === 'endless',
    clear = !!p.stars;
  const tourFail =
    en && run.tourFailure === '超时'
      ? 'Time Up'
      : en && run.tourFailure === '碰撞超限'
        ? 'Too Many Hits'
        : run.tourFailure;
  const headline =
    tourFail ||
    (!run.finished
      ? t('车身散架了', 'Truck Wrecked')
      : cup
        ? t('周赛冲线', 'Cup Finished')
        : relay
          ? t('接力成功', 'Leg Cleared!')
          : clear
            ? run.wheels === 1
              ? t('独轮冲线！', 'One-Wheel Finish!')
              : t('挑战成功', 'Stage Clear!')
            : t('差一点达标', 'Almost There'));
  const next = clear && !cup && (relay || s.id + 1 < stages.length);
  const diff = run.score - (opponentScore ?? 0);
  const report = cup
    ? opponentScore && clear
      ? diff === 0
        ? t('与对手同分', 'Tied with Rival')
        : en
          ? `${diff > 0 ? 'Ahead by' : 'Behind by'} ${Math.abs(diff)} pts`
          : (diff > 0 ? '领先对手 ' : '落后对手 ') + Math.abs(diff) + ' 分'
      : en
        ? `Weekly Best ${tSeason.board.find((entry) => !entry.owner)?.goal.score || 0} pts`
        : '本周个人最佳 ' + (tSeason.board.find((entry) => !entry.owner)?.goal.score || 0) + ' 分'
    : relay
      ? en
        ? `Total ${Math.floor(distance + run.d)} m · Best ${tSeason.endless} m`
        : '累计 ' + Math.floor(distance + run.d) + ' 米 · 最远 ' + tSeason.endless + ' 米'
      : s.goals
          .map(
            (_, i) =>
              `<span class="${goalMet(s, run, i) && run.finished ? 'ok' : ''}">${stageGoal(s, i)} <b>${goalProgText(s, run, i)}</b></span>`,
          )
          .join('');
  return `<div class="rr-overlay rr-podium rt-end"><section class="rr-sheet result">
      <b class="rr-ribbon">${headline}</b>
      <h3>${cup || relay ? worldName(s.world) : chapter(s)} · ${stageTitle(s)}</h3>
      <strong class="rt-stars">${cup || relay ? `${run.score} ${t('分', 'pts')}` : starCascade(p.stars)}</strong>
      <div class="rt-report">${report}</div>
      <small>${run.time.toFixed(2)} s　${run.bricks} ${t('金砖', 'Bricks')}　${run.boosts} / 6 ${t('绿门', 'Gates')}${mode === 'tour' ? `　${run.score} ${t('分', 'pts')}` : ''}</small>
      ${p.coins ? `<div class="rt-loot">${p.discovered ? t('新车入册 · ', 'New Build · ') : ''}${p.levelUp ? t('升级！ ', 'Level Up! ') : ''}${t('经验', 'XP')} +${p.xp}　${t('金币', 'Coins')} +${p.coins * (p.doubled ? 2 : 1) + p.bonus}</div>` : analysis ? '' : `<small>${t('跟随绿门提示，试试推荐的零件组合', 'Follow green arrows & try the recommended kit')}</small>`}
      ${analysis}
      ${p.coins && canDouble && !p.doubled ? `<button data-do="double" class="rt-quiet">${en ? `Double Reward (+${p.coins} Coins)` : `看视频再领 ${p.coins} 金币`}</button>` : ''}
      <button class="rr-button primary" data-do="${next ? 'tourNext' : 'retry'}">${next ? (relay ? t('继续接力', 'Next Leg ›') : t('下一关　›', 'Next Stage ›')) : relay ? t('从头挑战', 'Restart Relay') : t('再来一局', 'Race Again')}</button>
      <div class="rr-row"><button class="rr-link" data-do="tourBack">${names[mode]}</button>${next ? `<button class="rr-link" data-do="retry">${relay ? t('从头挑战', 'Restart') : t('再挑战', 'Retry')}</button>` : ''}
      ${run.finished ? `<button class="rr-link" data-do="replay">${t('精彩回放', 'Replay')}</button>` : ''}${cup && tSeason.cup ? `<button class="rr-link" data-do="shareCup">${t('分享最佳', 'Share Best')}</button>` : ''}<button class="rr-link" data-do="home">${t('首页', 'Home')}</button></div>
      <div class="rr-share" aria-live="polite"></div>
    </section></div>`;
}
