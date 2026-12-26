import { clamp, type RallyRun } from './RallyRun';

/** Crisp cinematic slow-motion impact window (~0.55s) when smashing the finish castle. */
export const CASTLE_SLOWMO_DURATION = 0.55;
export const CASTLE_SLOWMO_MIN_SCALE = 0.24;
export const CASTLE_ENDING_DURATION = 1.15;

export interface SmashFinaleMetrics {
  active: boolean;
  timeScale: number;
  cameraPunch: number;
  demolishedBricks: number;
  powerTier: number;
}

/**
 * Compute smooth time-scale dip during the 0.55s castle-smash slow-mo finale.
 * Immediately drops to 0.24x at impact and smoothly accelerates back to 1.0x.
 */
export function castleSlowMoScale(smashAge: number, reducedMotion = false, oneWheel = false): number {
  if (reducedMotion || smashAge < 0 || smashAge >= CASTLE_SLOWMO_DURATION) return 1;
  const u = clamp(smashAge / CASTLE_SLOWMO_DURATION, 0, 1);
  const floor = oneWheel ? 0.2 : CASTLE_SLOWMO_MIN_SCALE;
  // Hold deepest impact for the opening 35%, then ease smoothly back to real-time.
  const ease = u < 0.35 ? 0 : Math.pow((u - 0.35) / 0.65, 1.8);
  return floor + (1 - floor) * ease;
}

/**
 * Deterministic celebratory brick demolition count for the finish castle impact.
 * Scales with castle impact power (1-3), collected bricks, green gates, and tricks.
 */
export function computeDemolishedBricks(run: Pick<RallyRun, 'smashed' | 'bricks' | 'boosts' | 'tricks' | 'hits'>): number {
  if (!run.smashed) return 0;
  const base = 36 + run.smashed * 18;
  const speedBonus = run.boosts * 5 + run.tricks * 4;
  const cargoBonus = Math.min(28, Math.floor(run.bricks * 0.45));
  const integrityBonus = Math.max(0, 3 - run.hits) * 4;
  return base + speedBonus + cargoBonus + integrityBonus;
}

/** Compute camera shake micro-punch amplitude for the castle impact. */
export function castleImpactShake(smashed: number, hits: number): number {
  if (!smashed) return 0;
  return 0.34 + 0.08 * smashed + 0.04 * hits;
}

export function evaluateSmashFinale(run: RallyRun, reducedMotion = false): SmashFinaleMetrics {
  const active = run.smashed > 0 && run.smashAge < CASTLE_SLOWMO_DURATION;
  return {
    active,
    timeScale: run.smashed ? castleSlowMoScale(run.smashAge, reducedMotion, run.wheels === 1) : 1,
    cameraPunch: castleImpactShake(run.smashed, run.hits),
    demolishedBricks: computeDemolishedBricks(run),
    powerTier: run.smashed,
  };
}
