import { parseChallenge, RallyRecords, RallyResult } from './RallyRecords';

export const routes = ['SSS', 'SSW', 'SWS', 'SWW', 'WSS', 'WSW', 'WWS', 'WWW'];
export const routeText = (route: string) =>
  route
    .split('')
    .map((letter) => (letter === 'S' ? '弹簧' : '宽胎'))
    .join(' → ');

// Only well-formed challenges enter the game. Never render the pasted text as HTML.
export function readChallengeInput(text: string): RallyResult | null {
  const trimmed = text.trim();
  return parseChallenge(trimmed.includes('#') ? trimmed.slice(trimmed.indexOf('#')) : trimmed);
}

export function nextRoute(visited: string[], current: string) {
  const remaining = routes.filter((route) => !visited.includes(route));
  return remaining.find((route) => route[0] !== current[0]) || remaining[0];
}

export function routeBook(records: RallyRecords, goal: RallyResult | null) {
  const visited = records.playedRoutes;
  const best = records.best;
  const rows = routes
    .map((r) => {
      const got = visited.includes(r);
      return `<li class="${got ? 'found' : ''}">
      ${r
        .split('')
        .map((c) => (c === 'S' ? '<b>弹</b>' : '<b class="wheel">轮</b>'))
        .join('')}
      <span>${best?.route === r ? '最佳' : got ? '完成' : '待探索'}</span>
    </li>`;
    })
    .join('');
  return `<div class="rr-overlay"><section class="rr-sheet rr-book" role="dialog" aria-label="路线册">
    <h2>路线册 <small>${visited.length}/8</small></h2>
    <p>${best ? '最佳 ' + best.score + ' 分 · ' + routeText(best.route) : '三次装配，开出八条路线。金色是弹簧，蓝色是宽胎。'}</p>
    <ul>${rows}</ul>
    <label for="rr-code">${goal ? '好友目标 ' + goal.score + ' 分 · ' + routeText(goal.route) : '好友挑战'}</label>
    <div class="rr-code"><input id="rr-code" maxlength="2048" placeholder="粘贴挑战码或链接" autocomplete="off"><button data-do="accept">载入</button></div>
    <div class="rr-share" role="status"></div>
    <div class="rr-row">${goal ? '<button class="rr-link" data-do="clear">退出挑战</button>' : ''}
    <button class="rr-button primary" data-do="home">返回首页</button></div>
  </section></div>`;
}
