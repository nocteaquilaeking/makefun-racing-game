// NEON DRIFT: Midnight Grand Prix — shared constants.
// One palette, one night city: deep indigo asphalt, hot magenta and cyan neon, gold finish.
export const VIEW = { width: 1280, height: 800 };

export const STEP = 1 / 60;
export const LAPS = 3;
export const FIELD_SIZE = 6;

export const COLORS = {
  asphalt: '#151a2e',
  asphaltEdge: '#232a4a',
  grass: '#0b0e1e',
  kerbRed: '#ff2e88',
  kerbWhite: '#f4f6ff',
  neonMagenta: '#ff2e88',
  neonCyan: '#22d3ee',
  neonGold: '#ffc93c',
  neonGreen: '#3dff8e',
  white: '#f4f6ff',
  dim: '#8b93b8',
  smoke: 'rgba(200, 210, 235, 0.55)',
  spark: '#ffd166',
};

export const BEST_KEY = 'neon-drift-best';

// Physics tuning: speeds are world units per second; 1 unit ≈ 1/8 m, so 100 u/s ≈ 29 km/h.
// Top speed ~ 560 u/s reads as ~200 km/h on the HUD (displayed speed = speed * 0.36, rounded).
export const PHYSICS = {
  accel: 260,
  brake: 520,
  reverseAccel: 140,
  maxReverse: 120,
  drag: 0.55,
  offTrackDrag: 2.4,
  offTrackMax: 170,
  steerRate: 2.6,
  grip: 8.5,
  driftGrip: 2.1,
  driftTurn: 3.6,
  boostAccel: 420,
  boostTime: 1.6,
  boostPadAccel: 500,
  boostPadTime: 0.9,
  slipstreamAccel: 90,
  collisionPush: 60,
};

export const DIFFICULTY = {
  rookie: { label: 'ROOKIE', aiSkill: 0.82, aiTop: 0.86, rubberBand: 0.10 },
  pro: { label: 'PRO', aiSkill: 0.94, aiTop: 0.96, rubberBand: 0.07 },
  legend: { label: 'LEGEND', aiSkill: 1.04, aiTop: 1.04, rubberBand: 0.04 },
};

export const TRACK_WIDTH = 150;
export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;
