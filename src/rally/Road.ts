// Static ground and animated scenery use the same alternating island layout.
export const SCENERY_SPAN = 80;
export const VENTS = [
  { distance: 24, x: -18, scale: 1.08 },
  { distance: 58, x: 15.7, scale: 0.79 },
];

// [metres along the run, world X]. Broad linked bends at the coast, an even
// slalom on ice and alternating tight and long turns through the caldera.
const profiles = [
  [
    [10, 0],
    [38, 6],
    [90, -5.8],
    [145, 6.5],
    [201, -6.1],
    [258, 6],
    [310, -5.7],
    [346, 0],
  ],
  [
    [10, 0],
    [32, -4.5],
    [70, 5],
    [108, -5.2],
    [146, 5.1],
    [184, -5.3],
    [222, 5],
    [260, -4.8],
    [298, 5.1],
    [329, -3.1],
    [346, 0],
  ],
  // Exit the first switchback before the left-hand speed strip comes into view.
  [
    [10, 0],
    [32, 4.9],
    [55, -2.45],
    [76, 3.95],
    [117, -5.4],
    [146, 3.9],
    [171, -4.1],
    [209, 5.9],
    [237, -3],
    [260, 3.5],
    [293, -6],
    [327, 4.5],
    [346, 0],
  ],
] as const;

// X is an offset from the original simulation. Cross-sections remain parallel
// to the world X axis, preserving lane centres and collision widths at every d.
function sample(d: number, course: number | undefined, heading: boolean) {
  if (course === undefined || d <= 10 || d >= 346) return 0;
  const profile = profiles[course];
  if (!profile) return 0;
  for (let i = 1; i < profile.length; i++) {
    const next = profile[i];
    if (d > next[0]) continue;
    const prev = profile[i - 1];
    const rate = Math.PI / (next[0] - prev[0]);
    const angle = (d - prev[0]) * rate;
    const half = (next[1] - prev[1]) / 2;
    // The car faces -Z at rest. A positive dX/dd rotates it clockwise from above.
    if (heading) return -Math.atan(half * rate * Math.sin(angle));
    return prev[1] + half * (1 - Math.cos(angle));
  }
  return 0;
}

export function roadX(d: number, course?: number): number {
  return sample(d, course, false);
}

export function roadYaw(d: number, course?: number): number {
  return sample(d, course, true);
}
