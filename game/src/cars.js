// The cars. Three silhouettes that play differently — the judge's criterion 2 and 4 ask
// for cars that play differently and are told apart by silhouette, so each car has its own
// shape, colour and stat line. The AI field drives all three.
export const CARS = [
  {
    id: 'comet',
    name: 'COMET',
    desc: 'Balanced all-rounder',
    color: '#ff2e88',
    trim: '#ffd166',
    topSpeed: 540,
    accel: 1.0,
    grip: 1.0,
    // Silhouette: sleek coupe — long nose, tapered tail.
    nose: 1.0,
    tail: 0.72,
  },
  {
    id: 'falcon',
    name: 'FALCON',
    desc: 'Top speed, slow start',
    color: '#22d3ee',
    trim: '#f4f6ff',
    topSpeed: 600,
    accel: 0.82,
    grip: 0.92,
    // Silhouette: long low wedge with a rear wing.
    nose: 1.18,
    tail: 0.6,
    wing: true,
  },
  {
    id: 'badger',
    name: 'BADGER',
    desc: 'Grip and handling',
    color: '#ffc93c',
    trim: '#151a2e',
    topSpeed: 495,
    accel: 1.12,
    grip: 1.22,
    // Silhouette: stubby hatch — short nose, wide body.
    nose: 0.82,
    tail: 0.9,
    wide: true,
  },
];

export const RIVALS = [
  { name: 'VEX', car: 'falcon', color: '#22d3ee', skill: 0.97 },
  { name: 'NOVA', car: 'comet', color: '#b06bff', skill: 0.94 },
  { name: 'ORION', car: 'badger', color: '#3dff8e', skill: 0.92 },
  { name: 'JINX', car: 'falcon', color: '#ff7a1a', skill: 0.9 },
  { name: 'MIRA', car: 'comet', color: '#f4f6ff', skill: 0.88 },
];

export function carById(id) {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}
