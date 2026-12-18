import type { RallyRun } from './RallyRun';
import type { DriverCoach } from './DriverCoach';
import { chassisNames, chassisHints, moduleNames, moduleHints } from './TourStages';
import { carName } from './Workshop';

export function showroomPanel(run: RallyRun, closet: boolean, rotate: boolean) {
  const id = run.chassis;
  const slots = moduleNames[id]
    .map((name, index) => {
      const key = index % 2 ? 'W' : 'S';
      const fork = Math.floor(index / 2);
      const recommended = !closet && run.stage?.route[fork] === key;
      return `<button data-do="samplePart" data-value="${index}" aria-pressed="${run.route[fork] === key}">
      <strong>${recommended ? '<i>★</i>' : ''}${name}</strong>
      <small>${moduleHints[id][index]}</small></button>`;
    })
    .join('');
  return `<section class="rr-studio rt-fit" aria-label="实车试装">
    <header><button data-do="tourBack" aria-label="取消试装">‹</button><h2>${carName(run.route)}</h2>
      <small>${rotate ? '拖动车身旋转' : '实车预览'}</small></header>
    <div class="rt-tuning"><div>${chassisNames.map((name, i) => `<button data-do="sampleChassis" data-value="${i}" aria-pressed="${i === id}">${name}</button>`).join('')}</div></div>
    <small>${chassisHints[id]}</small>
    <div class="rt-modules">${slots}</div>
    <small>${closet ? '车顶仅供预览' : '★ 本关推荐'} · 零件在比赛中手动选装</small>
    <button class="rr-button primary" data-do="chassis" data-value="${id}">使用${chassisNames[id]}底盘</button>
  </section>`;
}

export function debrief(coach: DriverCoach, showPoster: boolean) {
  if (!coach.summary) return '';
  const strip = coach.splits
    .map((x) => `<i class="${x}">${x === 'pass' ? '✓' : x === 'miss' ? '×' : '·'}</i>`)
    .join('');
  const tag = showPoster ? 'button' : 'div';
  return `<${tag} class="rt-review" ${showPoster ? 'data-do="card"' : ''}>
    <span><b aria-label="过门记录">${strip}</b>${showPoster ? '<strong>生成战报 ›</strong>' : ''}</span>
    <small>${coach.summary}</small></${tag}>`;
}

export function practiceReport(run: RallyRun, coach: DriverCoach) {
  const labels = ['金区选件', '触发特技', '中路过门', '右转过门'];
  const passed = [!!run.perfectCount, !!run.tricks, ...coach.splits.slice(0, 2).map((x) => x === 'pass')];
  const advice = !passed[2]
    ? '过完岔路，点中路回到第一道绿门。'
    : !passed[3]
      ? '过了中门马上点右转，提前对准第二道门。'
      : !passed[0]
        ? '等指针进金区再选零件，起步更快。'
        : !passed[1]
          ? '上岔路时点金色键做特技，落地再加一次速。'
          : '四项全中！下一步，试试连续通过六道绿门。';
  return `<div class="rr-overlay"><section class="rr-sheet rt-lesson">
    <div class="rr-ribbon">练车完成 · ${passed.filter(Boolean).length} / 4</div>
    <h2>${passed.every(Boolean) ? '漂亮！' : run.boosts === 2 ? '连续过门！' : '再试一次换道'}</h2>
    <div>${labels.map((label, i) => `<span class="${passed[i] ? 'ok' : ''}">${passed[i] ? '✓' : '○'} ${label}</span>`).join('')}</div>
    <p>${advice}</p>
    <button class="rr-button primary" data-do="tour">进入巡回赛　›</button>
    <div class="rr-row"><button class="rr-link" data-do="home">回首页</button>
      <button class="rr-link" data-do="practice">再练一次</button></div>
    <small>练车不计成绩</small>
  </section></div>`;
}
