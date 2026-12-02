// The three circuits. Each track is a closed Catmull-Rom loop through control points,
// sampled into a dense centreline the physics, AI and minimap all share. The shapes are
// deliberately different: a hairpin city loop, a fast harbour sweeper, a technical snake.
import { TRACK_WIDTH } from './config.js';

function catmullRom(points, samplesPerSegment) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < samplesPerSegment; s += 1) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  return out;
}

function buildTrack(def) {
  const centre = catmullRom(def.control, 24);
  // Cumulative distance along the loop, and curvature at each sample (for braking zones).
  const cum = [0];
  for (let i = 1; i <= centre.length; i += 1) {
    const a = centre[i - 1];
    const b = centre[i % centre.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = cum[centre.length];
  const curvature = centre.map((_, i) => {
    const a = centre[(i - 6 + centre.length) % centre.length];
    const b = centre[(i + 6) % centre.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const ahead = centre[(i + 12) % centre.length];
    const cross = (dx * (ahead.y - a.y) - dy * (ahead.x - a.x)) / Math.max(1, Math.hypot(dx, dy));
    return Math.abs(cross);
  });
  return {
    id: def.id,
    name: def.name,
    tagline: def.tagline,
    width: TRACK_WIDTH,
    centre,
    cum,
    length,
    curvature,
    boostPads: def.boostPads.map((t) => Math.floor(t * centre.length)),
    bounds: def.bounds,
    accent: def.accent,
  };
}

export const TRACKS = [
  buildTrack({
    id: 'neon-loop',
    name: 'NEON LOOP',
    tagline: 'Tight hairpins, brake early',
    accent: '#ff2e88',
    bounds: { x: 0, y: 0, w: 3400, h: 2400 },
    control: [
      { x: 600, y: 1200 }, { x: 900, y: 500 }, { x: 1700, y: 350 },
      { x: 2500, y: 450 }, { x: 3000, y: 900 }, { x: 2900, y: 1500 },
      { x: 2400, y: 1950 }, { x: 2400, y: 1450 }, { x: 1900, y: 1300 },
      { x: 1500, y: 1700 }, { x: 1100, y: 2050 }, { x: 500, y: 1800 },
    ],
    boostPads: [0.22, 0.62],
  }),
  buildTrack({
    id: 'harbour-sweep',
    name: 'HARBOUR SWEEP',
    tagline: 'Fast sweepers, long straight',
    accent: '#22d3ee',
    bounds: { x: 0, y: 0, w: 3600, h: 2200 },
    control: [
      { x: 500, y: 1100 }, { x: 1000, y: 400 }, { x: 2200, y: 350 },
      { x: 3200, y: 500 }, { x: 3300, y: 1300 }, { x: 2600, y: 1800 },
      { x: 1500, y: 1850 }, { x: 700, y: 1600 },
    ],
    boostPads: [0.18, 0.55],
  }),
  buildTrack({
    id: 'dockyard-snake',
    name: 'DOCKYARD SNAKE',
    tagline: 'Technical S-curves, rhythm',
    accent: '#ffc93c',
    bounds: { x: 0, y: 0, w: 3400, h: 2400 },
    control: [
      { x: 500, y: 600 }, { x: 1300, y: 450 }, { x: 1800, y: 900 },
      { x: 1300, y: 1300 }, { x: 1900, y: 1650 }, { x: 2600, y: 1300 },
      { x: 3000, y: 1800 }, { x: 2400, y: 2100 }, { x: 1300, y: 2000 },
      { x: 600, y: 1500 },
    ],
    boostPads: [0.3, 0.72],
  }),
];

/** Nearest centreline index to (x, y), searched around `hint` so it stays cheap and stable. */
export function nearestIndex(track, x, y, hint) {
  const n = track.centre.length;
  let best = hint;
  let bestD = Infinity;
  for (let k = -48; k <= 48; k += 1) {
    const i = (((hint + k) % n) + n) % n;
    const p = track.centre[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Distance from (x, y) to the centreline at index i (used for off-track checks). */
export function lateralDistance(track, x, y, index) {
  const p = track.centre[index];
  return Math.hypot(p.x - x, p.y - y);
}

/** Heading of the centreline at index i, in radians. */
export function trackHeading(track, index) {
  const n = track.centre.length;
  const a = track.centre[index];
  const b = track.centre[(index + 4) % n];
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/** Signed progress (in centreline samples) from `from` to `to`, wrapped to [-n/2, n/2]. */
export function indexDelta(track, from, to) {
  const n = track.centre.length;
  let d = (to - from) % n;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  return d;
}
