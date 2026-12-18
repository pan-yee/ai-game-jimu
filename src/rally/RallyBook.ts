import { combinations, moduleAt, equipment, carName, courses } from './Workshop';
import { challengeHash, parseChallenge, RallyRecords, RallyResult } from './RallyRecords';
import { readReplay } from './TimeTrial';

export const routes = combinations;
export const routeText = (route: string) =>
  route
    .split('')
    .map((letter) => (letter === 'S' ? '弹簧' : '宽胎'))
    .join(' → ');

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
  const modern = records.course !== undefined;
  const name = (route: string) => (modern ? equipment(route) : routeText(route));
  const visited = records.playedRoutes;
  const best = records.best;
  const rows = routes
    .map((r) => {
      const got = visited.includes(r);
      return `<li class="${got ? 'found' : ''}">
      ${r
        .split('')
        .map(
          (c, i) => '<b class="' + (c === 'S' ? '' : 'wheel') + '">' + moduleAt(i, c, modern).tag + '</b>',
        )
        .join('')}
      <span>${modern ? (got ? carName(r) : '未收集') : best?.route === r ? '最佳' : got ? '完成' : '待探索'}</span>
    </li>`;
    })
    .join('');
  return `<div class="rr-overlay"><section class="rr-sheet rr-book" role="dialog" aria-label="路线册">
    <h2>${modern ? courses[records.course!].name + ' · 图鉴' : '路线册'} <small>${visited.length}/8</small></h2>
    <p>${best ? '最佳 ' + best.score + ' 分 · ' + name(best.route) : modern ? '每次冲线收藏一款拼装车，金色和蓝色代表两种选择。' : '三次装配，开出八条路线。'}</p>
    <ul>${rows}</ul>
    <label for="rr-code">${goal ? '好友目标 ' + goal.score + ' 分 · ' + equipment(goal.route, !!goal.build) : '好友挑战'}</label>
    <div class="rr-code"><input id="rr-code" maxlength="2048" placeholder="粘贴挑战码或链接" autocomplete="off"><button data-do="accept">载入</button></div>
    <div class="rr-share" role="status"></div>
    <div class="rr-row">${records.playtest ? '<button data-do="stats" class="rr-link">本机记录</button>' : ''}${goal ? '<button class="rr-link" data-do="clear">退出挑战</button>' : ''}
    <button class="rr-button primary" data-do="home">返回首页</button></div>
  </section></div>`;
}
