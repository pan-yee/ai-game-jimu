import { dayTask } from './Workshop';

// One local player per storage area. Only manual v2 starts enter this cohort.
// There is no device identifier, account lookup or network transport.
const key = 'block_squad_playtest_v2';
function empty() {
  return {
    firstAt: 0,
    firstDay: 0,
    starts: 0,
    finishes: 0,
    crashes: 0,
    firstWin: false,
    quickRetry: false,
    day1: false,
    day7: false,
    activeDay: 0,
    settledSeconds: 0,
    challengeStarts: 0,
  };
}
type Stats = ReturnType<typeof empty>;
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
export class Playtest {
  private value = empty();
  constructor(private store?: StorageLike) {
    try {
      const data = JSON.parse((store ?? localStorage).getItem(key) || 'null');
      const fields = Object.keys(this.value) as (keyof Stats)[];
      if (
        data &&
        fields.every((k) =>
          typeof this.value[k] === 'boolean'
            ? typeof data[k] === 'boolean'
            : Number.isSafeInteger(data[k]) && data[k] >= 0,
        )
      ) {
        for (const k of fields) Object.assign(this.value, { [k]: data[k] });
      }
    } catch {
      /* fall back to in-memory records */
    }
  }
  private save() {
    try {
      (this.store ?? localStorage).setItem(key, JSON.stringify(this.value));
    } catch {
      /* no persistent storage */
    }
  }
  start(challenge: boolean) {
    const v = this.value,
      now = Date.now(),
      day = dayTask().day;
    if (v.starts === 0) {
      v.firstAt = now;
      v.firstDay = day;
    }
    if (v.starts === 1) v.quickRetry = now >= v.firstAt && now - v.firstAt <= 180000;
    if (day === v.firstDay + 1) v.day1 = true;
    if (day === v.firstDay + 7) v.day7 = true;
    if (v.activeDay !== day) {
      v.activeDay = day;
      v.settledSeconds = 0;
    }
    if (challenge) v.challengeStarts++;
    v.starts++;
    this.save();
  }
  settle(win: boolean, seconds: number) {
    const v = this.value;
    if (win) v.finishes++;
    else v.crashes++;
    if (v.starts === 1) v.firstWin = win;
    if (Number.isFinite(seconds) && seconds >= 0) v.settledSeconds += Math.round(seconds);
    this.save();
  }
  get lines() {
    const v = this.value,
      day = dayTask().day;
    const yes = (b: boolean) => (b ? '是' : '否');
    const returned = (n: number, b: boolean) =>
      b ? '是' : !v.starts || day <= v.firstDay + n ? '待观察' : '否';
    return [
      '开局 ' + v.starts + '   冲线 ' + v.finishes + '   散架 ' + v.crashes,
      '首局冲线 ' +
        (v.starts ? yes(v.firstWin) : '—') +
        '   3 分钟再开 ' +
        (v.starts > 1 || (v.starts && Date.now() - v.firstAt > 180000) ? yes(v.quickRetry) : '待观察'),
      '次日回玩 ' + returned(1, v.day1) + '   第 7 日回玩 ' + returned(7, v.day7),
      '今日已结算 ' +
        (v.activeDay === day ? v.settledSeconds : 0) +
        ' 秒   好友挑战 ' +
        v.challengeStarts +
        ' 局',
    ];
  }
}
