import type { RallyRun } from './RallyRun';
import type { DriverCoach } from './DriverCoach';
import { chassisNames, chassisHints, moduleNames, moduleHints } from './TourStages';
import { carName, combinations } from './Workshop';
import { CAR_NAMES_EN, CHASSIS_HINTS_EN, CHASSIS_NAMES_EN, isEn, MODULE_HINTS_EN, MODULE_NAMES_EN, t } from './i18n';

export function showroomPanel(run: RallyRun, closet: boolean, rotate: boolean) {
  const en = isEn();
  const id = run.chassis;
  const names = en ? MODULE_NAMES_EN[id] : moduleNames[id];
  const hints = en ? MODULE_HINTS_EN[id] : moduleHints[id];
  const cNames = en ? CHASSIS_NAMES_EN : chassisNames;
  const cHints = en ? CHASSIS_HINTS_EN : chassisHints;
  const slots = names
    .map((name, index) => {
      const key = index % 2 ? 'W' : 'S';
      const fork = Math.floor(index / 2);
      const recommended = !closet && run.stage?.route[fork] === key;
      return `<button data-do="samplePart" data-value="${index}" aria-pressed="${run.route[fork] === key}">
      <strong>${recommended ? '<i>★</i>' : ''}${name}</strong>
      <small>${hints[index]}</small></button>`;
    })
    .join('');
  const title = en ? CAR_NAMES_EN[combinations.indexOf(run.route)] || 'Custom Build' : carName(run.route);
  return `<section class="rr-studio rt-fit" aria-label="${t('实车试装', 'Vehicle Fitting')}">
    <header><button data-do="tourBack" aria-label="${t('取消试装', 'Back')}">‹</button><h2>${title}</h2>
      <small>${rotate ? t('拖动车身旋转', 'Drag to rotate') : t('实车预览', 'Preview')}</small></header>
    <div class="rt-tuning"><div>${cNames.map((name, i) => `<button data-do="sampleChassis" data-value="${i}" aria-pressed="${i === id}">${name}</button>`).join('')}</div></div>
    <small>${cHints[id]}</small>
    <div class="rt-modules">${slots}</div>
    <small>${closet ? t('车顶仅供预览', 'Roof preview only') : t('★ 本关推荐', '★ Recommended')} · ${t('零件在比赛中手动选装', 'Swap parts live mid-race')}</small>
    <button class="rr-button primary" data-do="chassis" data-value="${id}">${en ? `Use ${cNames[id]} Chassis` : `使用${cNames[id]}底盘`}</button>
  </section>`;
}

export function debrief(coach: DriverCoach, showPoster: boolean) {
  if (!coach.summary) return '';
  const strip = coach.splits
    .map((x) => `<i class="${x}">${x === 'pass' ? '✓' : x === 'miss' ? '×' : '·'}</i>`)
    .join('');
  const tag = showPoster ? 'button' : 'div';
  return `<${tag} class="rt-review" ${showPoster ? 'data-do="card"' : ''}>
    <span><b aria-label="${t('过门记录', 'Gate Splits')}">${strip}</b>${showPoster ? `<strong>${t('生成战报 ›', 'Race Card ›')}</strong>` : ''}</span>
    <small>${coach.summary}</small></${tag}>`;
}

export function practiceReport(run: RallyRun, coach: DriverCoach) {
  const en = isEn();
  const labels = en
    ? ['Gold-Zone Mount', 'Stunt Boost', 'Center Gate', 'Right Gate']
    : ['金区选件', '触发特技', '中路过门', '右转过门'];
  const passed = [!!run.perfectCount, !!run.tricks, ...coach.splits.slice(0, 2).map((x) => x === 'pass')];
  const advice = en
    ? !passed[2]
      ? 'Tap Center after the split to hit Gate 1.'
      : !passed[3]
        ? 'Tap Right right after Gate 1 to align early.'
        : !passed[0]
          ? 'Wait for the needle to hit the gold zone for a launch boost.'
          : !passed[1]
            ? 'Tap the gold Stunt button on the split for extra speed!'
            : '4/4 nailed! Ready to smash through all 6 green gates.'
    : !passed[2]
      ? '过完岔路，点中路回到第一道绿门。'
      : !passed[3]
        ? '过了中门马上点右转，提前对准第二道门。'
        : !passed[0]
          ? '等指针进金区再选零件，起步更快。'
          : !passed[1]
            ? '上岔路时点金色键做特技，落地再加一次速。'
            : '四项全中！下一步，试试连续通过六道绿门。';
  return `<div class="rr-overlay"><section class="rr-sheet rt-lesson">
    <div class="rr-ribbon">${t('练车完成', 'Practice Done')} · ${passed.filter(Boolean).length} / 4</div>
    <h2>${passed.every(Boolean) ? t('漂亮！', 'Nailed It!') : run.boosts === 2 ? t('连续过门！', 'Double Gate!') : t('再试一次换道', 'Try Steering Again')}</h2>
    <div>${labels.map((label, i) => `<span class="${passed[i] ? 'ok' : ''}">${passed[i] ? '✓' : '○'} ${label}</span>`).join('')}</div>
    <p>${advice}</p>
    <button class="rr-button primary" data-do="tour">${t('进入巡回赛　›', 'World Tour ›')}</button>
    <div class="rr-row"><button class="rr-link" data-do="home">${t('回首页', 'Home')}</button>
      <button class="rr-link" data-do="practice">${t('再练一次', 'Retry')}</button></div>
    <small>${t('练车不计成绩', 'Practice runs are unranked')}</small>
  </section></div>`;
}
