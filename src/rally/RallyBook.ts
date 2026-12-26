import { combinations, moduleAt, equipment, carName, courses } from './Workshop';
import { challengeHash, parseChallenge, RallyRecords, RallyResult } from './RallyRecords';
import { readReplay } from './TimeTrial';
import { CAR_NAMES_EN, COURSE_EN, isEn, PART_EN, t } from './i18n';

export const routes = combinations;
export const routeText = (route: string) =>
  route
    .split('')
    .map((letter) => (isEn() ? (letter === 'S' ? 'Spring' : 'Wide Tires') : letter === 'S' ? '弹簧' : '宽胎'))
    .join(' → ');

export function equipmentLocalized(route: string, modern = true): string {
  if (!isEn()) return equipment(route, modern);
  return [...route].map((letter, i) => PART_EN[modern ? i : 0][letter === 'S' ? 0 : 1].name).join(' + ');
}

// Only well-formed challenges enter the game. Never render the pasted text as HTML.
export function readChallengeInput(text: string): RallyResult | null {
  return readDuel(text)?.goal ?? null;
}

export function readDuel(text: string) {
  const trimmed = text.trim();
  const hash = trimmed.includes('#') ? trimmed.slice(trimmed.indexOf('#')) : trimmed;
  if (hash.length > 1160) return null;
  const [head, code, extra] = hash.split('~');
  const goal = parseChallenge(head);
  if (!goal || extra !== undefined) return null;
  const replay = code ? readReplay(code, goal) : null;
  if (code !== undefined && !replay) return null;
  return { goal, replay, hash: challengeHash(goal) + (code ? '~' + code : '') };
}

export function nextRoute(visited: string[], current: string) {
  const remaining = routes.filter((route) => !visited.includes(route));
  return remaining.find((route) => route[0] !== current[0]) || remaining[0];
}

export function routeBook(records: RallyRecords, goal: RallyResult | null) {
  const en = isEn();
  const modern = records.course !== undefined;
  const name = (route: string) => (modern ? equipmentLocalized(route) : routeText(route));
  const visited = records.playedRoutes;
  const best = records.best;
  const rows = routes
    .map((r) => {
      const got = visited.includes(r);
      const cName = en ? CAR_NAMES_EN[combinations.indexOf(r)] || 'Custom' : carName(r);
      return `<li class="${got ? 'found' : ''}">
      ${r
        .split('')
        .map((c, i) => {
          const tag = en ? PART_EN[modern ? i : 0][c === 'S' ? 0 : 1].tag : moduleAt(i, c, modern).tag;
          return '<b class="' + (c === 'S' ? '' : 'wheel') + '">' + tag + '</b>';
        })
        .join('')}
      <span>${modern ? (got ? cName : t('未收集', 'Locked')) : best?.route === r ? t('最佳', 'Best') : got ? t('完成', 'Cleared') : t('待探索', 'New')}</span>
    </li>`;
    })
    .join('');
  const cTitle = modern ? (en ? COURSE_EN[records.course!].name : courses[records.course!].name) : '';
  return `<div class="rr-overlay"><section class="rr-sheet rr-book" role="dialog" aria-label="${t('路线册', 'Route Book')}">
    <h2>${modern ? `${cTitle} · ${t('图鉴', 'Collection')}` : t('路线册', 'Route Book')} <small>${visited.length}/8</small></h2>
    <p>${best ? `${t('最佳', 'Best')} ${best.score} ${t('分', 'pts')} · ${name(best.route)}` : modern ? t('每次冲线收藏一款拼装车，金色和蓝色代表两种选择。', 'Finish runs to collect all 8 brick builds.') : t('三次装配，开出八条路线。', '3 swaps, 8 unique builds.')}</p>
    <ul>${rows}</ul>
    <label for="rr-code">${goal ? `${t('好友目标', 'Friend Goal')} ${goal.score} ${t('分', 'pts')} · ${equipmentLocalized(goal.route, !!goal.build)}` : t('好友挑战', 'Friend Challenge')}</label>
    <div class="rr-code"><input id="rr-code" maxlength="2048" placeholder="${t('粘贴挑战码或链接', 'Paste duel code or link')}" autocomplete="off"><button data-do="accept">${t('载入', 'Load')}</button></div>
    <div class="rr-share" role="status"></div>
    <div class="rr-row">${records.playtest ? `<button data-do="stats" class="rr-link">${t('本机记录', 'Local Stats')}</button>` : ''}${goal ? `<button class="rr-link" data-do="clear">${t('退出挑战', 'Exit Duel')}</button>` : ''}
    <button class="rr-button primary" data-do="home">${t('返回首页', 'Home')}</button></div>
  </section></div>`;
}
