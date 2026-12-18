import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

// Only compile the local validator. Submitted files are data, parsed strictly as JSON.
const { outputFiles } = buildSync({
  stdin: {
    contents: "export { isMetricsSnapshot } from '../src/rally/RallyMetrics.ts';",
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
  },
  bundle: true,
  write: false,
  format: 'esm',
});
const { isMetricsSnapshot } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

const sum = (items, fn) => items.reduce((total, x) => total + fn(x), 0);
const ratio = (yes, eligible, pending = 0) => ({
  yes,
  eligible,
  pending,
  pct: eligible ? Math.round((yes * 10000) / eligible) / 100 : null,
});
const byStart = (a, b) => a.firstAt - b.firstAt || a.id.localeCompare(b.id);

// Choose a single cumulative snapshot per browser before joining an explicitly paired set.
function participants(rows) {
  const devices = new Map();
  let empty = 0;
  for (const [i, { data: v, group }] of rows.entries()) {
    if (!isMetricsSnapshot(v)) throw new Error('试玩记录格式或计数异常，请检查第 ' + (i + 1) + ' 份导出。');
    if (!v.starts) {
      empty++;
      continue;
    }
    const old = devices.get(v.id);
    if (old) {
      if (old.group !== group || old.data.firstAt !== v.firstAt || old.data.firstDay !== v.firstDay)
        throw new Error('同一份本机记录出现在不同分组或首局时间冲突，请核对原始导出。');
      if (
        old.data.revision > v.revision ||
        (old.data.revision === v.revision &&
          (old.data.observedDay > v.observedDay ||
            (old.data.observedDay === v.observedDay && old.data.quickReady)))
      )
        continue;
    }
    devices.set(v.id, { data: v, group });
  }
  const groups = new Map();
  for (const { data, group } of devices.values()) {
    const key = group === undefined ? 'single-' + data.id : 'paired-' + group;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(data);
  }
  const people = Array.from(groups.values(), (all) => {
    all.sort(byStart);
    const first = all[0];
    // Do not silently count a stale device as a non-return. A device which first
    // appears after the observation day cannot affect that day's denominator.
    const observed = (offset) =>
      all.every((v) => v.firstDay > first.firstDay + offset || v.observedDay > first.firstDay + offset);
    const returned = (offset) =>
      all.some((v) => {
        const n = first.firstDay + offset - v.firstDay;
        return n >= 0 && n < 8 && !!(v.dayMask & (1 << n));
      });
    const otherStartSec = all.length < 2 ? Infinity : (all[1].firstAt - first.firstAt) / 1000;
    return {
      all,
      first,
      observed,
      returned,
      quick:
        otherStartSec <= 180 && otherStartSec < (first.secondAfterSec ?? Infinity) ? 'other' : first.quick,
      day0Ms: sum(all, (v) => (v.firstDay === first.firstDay ? v.dailyMs[0] : 0)),
    };
  }).sort((a, b) => byStart(a.first, b.first));
  return {
    people: people.slice(0, 100),
    sample: {
      files: rows.length,
      empty,
      duplicateSnapshots: rows.length - empty - devices.size,
      devices: devices.size,
      participants: groups.size,
      included: Math.min(100, people.length),
      remainingTo100: Math.max(0, 100 - people.length),
    },
  };
}

export function summarize(rows) {
  const { people, sample } = participants(rows);
  const all = people.flatMap((p) => p.all);
  const rate = (pass, ready = () => true) => {
    const eligible = people.filter(ready);
    return ratio(eligible.filter(pass).length, eligible.length, people.length - eligible.length);
  };
  const totals = (keys) => Object.fromEntries(keys.map((key) => [key, sum(all, (v) => v[key])]));
  const stages = new Map();
  for (const v of all)
    for (const [id, stage] of Object.entries(v.tour)) {
      if (!stages.has(id)) stages.set(id, { stageId: Number(id) });
      const row = stages.get(id);
      for (const [k, n] of Object.entries(stage)) row[k] = (row[k] || 0) + n;
    }
  const day0 = people.filter((p) => p.observed(0));
  const reached = people.filter((p) => p.first.firstGate !== null);
  return {
    sample,
    firstFinish: rate(
      (p) => p.first.firstFinish,
      (p) => p.first.firstFinish !== null,
    ),
    firstGateReached: rate(
      (p) => p.first.firstGate !== null,
      (p) => p.first.firstGate !== null || p.first.firstFinish !== null,
    ),
    firstGatePassedOfReached: ratio(reached.filter((p) => p.first.firstGate).length, reached.length),
    secondStart180s: rate(
      (p) => p.quick,
      (p) => p.first.quickReady,
    ),
    secondStartAfterResult180s: rate(
      (p) => p.quick === 'replay',
      (p) => p.first.quickReady,
    ),
    secondStartMidRun180s: rate(
      (p) => p.quick === 'restart',
      (p) => p.first.quickReady,
    ),
    d1: rate(
      (p) => p.returned(1),
      (p) => p.observed(1),
    ),
    d7: rate(
      (p) => p.returned(7),
      (p) => p.observed(7),
    ),
    day0ActiveSeconds: {
      eligible: day0.length,
      pending: people.length - day0.length,
      mean: day0.length ? Math.round(sum(day0, (p) => p.day0Ms) / day0.length / 1000) : null,
    },
    shareIntent: rate((p) => p.all.some((v) => v.shares > 0)),
    friendStarts: rate((p) => p.all.some((v) => v.modes.friend > 0)),
    totals: {
      ...totals(['starts', 'finished', 'crashed', 'restarted', 'replays', 'quit', 'shares']),
      activeSeconds: Math.round(sum(all, (v) => v.activeMs) / 1000),
      modes: Object.fromEntries(
        ['race', 'tour', 'friend', 'weekly', 'endless'].map((k) => [k, sum(all, (v) => v.modes[k])]),
      ),
    },
    tour: [...stages.values()]
      .sort((a, b) => a.stageId - b.stageId)
      .map((s) => ({
        ...s,
        failuresOfSettled: ratio(s.crashed + s.unmet, s.cleared + s.crashed + s.unmet),
        missedOfGates: ratio(s.missed, s.gates),
      })),
  };
}

function readRows(paths, grouped) {
  const rows = [];
  function read(file, group) {
    const stat = fs.lstatSync(file);
    if (stat.isSymbolicLink()) return;
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(file).sort()) {
        const child = path.join(file, name);
        read(child, grouped && group === undefined && fs.lstatSync(child).isDirectory() ? child : group);
      }
    } else if (stat.isFile() && /\.json$/i.test(file)) {
      if (stat.size > 256 * 1024) throw new Error('单份记录超过 256 KiB。');
      let data;
      try {
        data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
      } catch {
        throw new Error('第 ' + (rows.length + 1) + ' 份文件不是有效的 JSON。');
      }
      rows.push({ data, group });
    }
  }
  for (const file of paths) read(path.resolve(file));
  if (!rows.length) throw new Error('未找到 JSON 文件，请指定文件或目录。');
  return rows;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.length === 0) {
    console.log(
      'node scripts/rally-metrics.mjs [--by-player] <目录或 JSON 文件> ...\n--by-player 将每个一级子目录视作一名玩家，只能用于已人工核对的匿名分组。',
    );
    if (!args.length) process.exitCode = 1;
  } else {
    try {
      const grouped = args[0] === '--by-player';
      const report = summarize(readRows(grouped ? args.slice(1) : args, grouped));
      console.log(JSON.stringify(report, null, 2));
    } catch (err) {
      console.error(err.code ? '读取失败，请检查路径和权限。' : err.message);
      process.exitCode = 1;
    }
  }
}
