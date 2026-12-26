// 共享进度与云存档桥接（Feed 与详情页共用同一份 Workshop / TourSeason / RallyRecords 状态）
// 全部跨次进度通过 dy.loadArchive() / dy.saveArchive() 持久化，不依赖 localStorage。

import { createCloudProgress } from '../cloud-progress.js';
import {
  Workshop,
  TourSeason,
  RallyRecords,
  TimeTrial,
  BlueprintTracker,
  STOCK,
  STARTER_TRUCK_DESIGN,
  BOOSTER_SLOT_INDEX,
  attachBoosterToDesign,
  hasBoosterMounted,
  getBlueprintProgress,
  validDesign,
} from './jimu-sim.js';

export function createJimuStore(onExternalRestore) {
  const kv = new Map();
  let saveEnabled = false;
  let cloud = null;

  const storageAdapter = {
    getItem(key) {
      return kv.has(key) ? kv.get(key) : null;
    },
    setItem(key, value) {
      const str = String(value);
      if (kv.get(key) === str) return;
      kv.set(key, str);
      if (saveEnabled) cloud?.changed();
    },
  };

  let workshop = new Workshop(storageAdapter);
  let season = new TourSeason(storageAdapter);
  let blueprints = new BlueprintTracker(storageAdapter);
  let recordsByCourse = Object.create(null);
  let trialsByCourse = Object.create(null);

  const session = {
    previewPart: 'wide', // 'wide' | 'spring'
    feedBricks: 0,
    feedDashes: 0,
    feedScore: 0,
    bestScore: 0,
  };

  function getRecords(course = workshop.build.course) {
    const key = String(course ?? 0);
    if (!recordsByCourse[key]) {
      recordsByCourse[key] = new RallyRecords('manual', storageAdapter, course);
    }
    return recordsByCourse[key];
  }

  function getTrial(course = workshop.build.course) {
    const key = String(course ?? 0);
    if (!trialsByCourse[key]) {
      trialsByCourse[key] = new TimeTrial(course, storageAdapter);
    }
    return trialsByCourse[key];
  }

  function computeBestScore() {
    let best = session.bestScore;
    for (let c = 0; c < 3; c++) {
      const r = getRecords(c).best;
      if (r && r.score > best) best = r.score;
    }
    for (let i = 0; i < season.best.length; i++) {
      if (season.best[i] > best) best = season.best[i];
    }
    session.bestScore = best;
    return best;
  }

  function snapshot() {
    const entries = {};
    for (const [k, v] of kv.entries()) {
      entries[k] = v;
    }
    return {
      v: 1,
      previewPart: session.previewPart,
      feedBricks: session.feedBricks,
      feedDashes: session.feedDashes,
      bestScore: computeBestScore(),
      kv: entries,
    };
  }

  function restore(data) {
    if (!data || typeof data !== 'object') return;
    if (data.previewPart === 'spring' || data.previewPart === 'wide') {
      session.previewPart = data.previewPart;
    }
    if (Number.isSafeInteger(data.feedBricks) && data.feedBricks > session.feedBricks) {
      session.feedBricks = data.feedBricks;
    }
    if (Number.isSafeInteger(data.feedDashes) && data.feedDashes > session.feedDashes) {
      session.feedDashes = data.feedDashes;
    }
    if (Number.isSafeInteger(data.bestScore) && data.bestScore > session.bestScore) {
      session.bestScore = data.bestScore;
    }
    if (data.kv && typeof data.kv === 'object') {
      const prevSave = saveEnabled;
      saveEnabled = false;
      for (const [k, v] of Object.entries(data.kv)) {
        if (typeof v === 'string' && !kv.has(k)) {
          kv.set(k, v);
        }
      }
      workshop = new Workshop(storageAdapter);
      season = new TourSeason(storageAdapter);
      blueprints = new BlueprintTracker(storageAdapter);
      recordsByCourse = Object.create(null);
      trialsByCourse = Object.create(null);
      computeBestScore();
      saveEnabled = prevSave;
    }
    onExternalRestore?.();
  }

  cloud = createCloudProgress(snapshot, restore);
  saveEnabled = true;

  function markChanged() {
    computeBestScore();
    cloud.changed();
  }

  function setPreviewPart(part) {
    if (part !== 'spring' && part !== 'wide') return;
    session.previewPart = part;
    markChanged();
  }

  function cyclePaintAndPattern() {
    const curDesign = validDesign(workshop.build.design) ? workshop.build.design : STARTER_TRUCK_DESIGN;
    const nextPaint = (Number(curDesign[0]) + 1) % 4;
    const roofs = ['101012131211010', '011101233101110', '300032232230003', '123210131000100'];
    const nextDesign = String(nextPaint) + roofs[nextPaint];
    workshop.save({ course: workshop.build.course, design: nextDesign }, true);
    blueprints.markBoosterMounted(true);
    markChanged();
    return nextPaint;
  }

  function toggleRocketBooster() {
    const cur = validDesign(workshop.build.design) ? workshop.build.design : STOCK;
    let nextDesign;
    if (hasBoosterMounted(cur)) {
      const base = cur === STOCK ? STARTER_TRUCK_DESIGN : cur;
      nextDesign = base.slice(0, BOOSTER_SLOT_INDEX) + '1' + base.slice(BOOSTER_SLOT_INDEX + 1);
      blueprints.markBoosterMounted(false);
    } else {
      nextDesign = attachBoosterToDesign(cur);
      blueprints.markBoosterMounted(true);
    }
    workshop.save({ course: workshop.build.course, design: nextDesign }, true);
    markChanged();
    return hasBoosterMounted(nextDesign);
  }

  function equipBlueprint(milestone) {
    if (!milestone) return false;
    workshop.save({ course: workshop.build.course, design: milestone.design }, true);
    if (Number.isInteger(milestone.chassisIndex)) {
      season.select(milestone.chassisIndex);
    }
    if (hasBoosterMounted(milestone.design)) blueprints.markBoosterMounted(true);
    markChanged();
    return true;
  }

  function totalStars() {
    return season.total + workshop.medals;
  }

  function getBlueprintSummary() {
    return getBlueprintProgress(blueprints.destroyedBricks, totalStars());
  }

  function recordDemolition(bricks) {
    const newlyUnlocked = blueprints.recordDemolition(bricks, totalStars());
    markChanged();
    return newlyUnlocked;
  }

  function recordFeedDash(bricks, score, smashedCount = 0) {
    session.feedDashes += 1;
    session.feedBricks += Math.max(0, Math.round(bricks));
    session.feedScore = Math.max(session.feedScore, Math.round(score));
    if (score > session.bestScore) session.bestScore = Math.round(score);
    // Reward real tour coins & demolition progress from Feed quick skirmish so progress carries into Detail!
    const coinGain = Math.max(2, Math.floor(bricks / 4) + smashedCount);
    season.coins += coinGain;
    season.select(season.chassis);
    const demoGain = Math.max(2, Math.floor(bricks / 3) + smashedCount * 6);
    blueprints.recordDemolition(demoGain, totalStars());
    markChanged();
    return coinGain;
  }

  return {
    get workshop() { return workshop; },
    get season() { return season; },
    get blueprints() { return blueprints; },
    get totalStars() { return totalStars(); },
    get boosterMounted() { return hasBoosterMounted(workshop.build.design); },
    get previewPart() { return session.previewPart; },
    get feedBricks() { return session.feedBricks; },
    get feedDashes() { return session.feedDashes; },
    get feedScore() { return session.feedScore; },
    get bestScore() { return computeBestScore(); },
    getRecords,
    getTrial,
    getBlueprintSummary,
    setPreviewPart,
    cyclePaintAndPattern,
    toggleRocketBooster,
    equipBlueprint,
    recordDemolition,
    recordFeedDash,
    markChanged,
    startCloud: () => cloud.start(),
  };
}
