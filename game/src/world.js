// The race itself: car physics, the AI field, laps, boost, drift, collisions and particles.
// A car has a heading and a velocity vector; grip pulls the velocity toward the heading.
// Drifting drops the grip so the tail steps out — and charges the boost meter.
import { STEP, LAPS, FIELD_SIZE, PHYSICS, TRACK_WIDTH, CAR_LENGTH, CAR_WIDTH } from './config.js';
import { nearestIndex, indexDelta, trackHeading, lateralDistance } from './tracks.js';
import { carById } from './cars.js';

export const EVENT_FINISH = 1;
export const EVENT_OVERTAKE = 2;
export const EVENT_SCRAPE = 4;
export const EVENT_BOOST = 8;
export const EVENT_DRIFT = 16;

const TWO_PI = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TWO_PI;
  while (a < -Math.PI) a += TWO_PI;
  return a;
}

function makeCar(track, def, gridSlot, totalGrid) {
  const n = track.centre.length;
  const startIndex = 0;
  const behind = 2 + Math.floor(gridSlot / 2) * 2;
  const side = gridSlot % 2 === 0 ? -1 : 1;
  const index = (((startIndex - behind) % n) + n) % n;
  const p = track.centre[index];
  const heading = trackHeading(track, index);
  const nx = Math.cos(heading + Math.PI / 2);
  const ny = Math.sin(heading + Math.PI / 2);
  return {
    name: def.name,
    car: def.car,
    color: def.color,
    isPlayer: def.isPlayer === true,
    skill: def.skill ?? 1,
    x: p.x + nx * side * (TRACK_WIDTH / 4),
    y: p.y + ny * side * (TRACK_WIDTH / 4),
    angle: heading,
    vx: 0,
    vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    drifting: false,
    boost: 0,
    boostTimer: 0,
    padTimer: 0,
    lap: 1,
    progress: 0,
    index,
    lapTimes: [],
    lapStart: 0,
    finished: false,
    finishTime: 0,
    offTrack: false,
    slipstream: false,
    scrapeCooldown: 0,
    smokeTimer: 0,
    totalGrid,
  };
}

export function createWorld(random, track, playerCarId, difficulty, seed) {
  const state = {
    track,
    difficulty,
    seed,
    time: 0,
    countdown: 3.6,
    phase: 'countdown',
    cars: [],
    particles: [],
    skidMarks: [],
    lapFlash: 0,
    message: '',
    messageTimer: 0,
    playerRank: FIELD_SIZE,
    bestLap: 0,
    finishedCount: 0,
    results: null,
  };

  const playerDef = { name: 'YOU', car: carById(playerCarId), color: carById(playerCarId).color, isPlayer: true, skill: 1 };
  const defs = [playerDef];
  const rivals = [
    { name: 'VEX', car: carById('falcon'), color: '#22d3ee', skill: 0.97 },
    { name: 'NOVA', car: carById('comet'), color: '#b06bff', skill: 0.94 },
    { name: 'ORION', car: carById('badger'), color: '#3dff8e', skill: 0.92 },
    { name: 'JINX', car: carById('falcon'), color: '#ff7a1a', skill: 0.9 },
    { name: 'MIRA', car: carById('comet'), color: '#f4f6ff', skill: 0.88 },
  ];
  // Shuffle the grid a little so every race starts differently.
  for (let i = rivals.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [rivals[i], rivals[j]] = [rivals[j], rivals[i]];
  }
  for (const r of rivals) defs.push(r);
  // Shuffle the whole grid (player included) for the start order.
  for (let i = defs.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [defs[i], defs[j]] = [defs[j], defs[i]];
  }
  state.cars = defs.map((d, i) => makeCar(track, d, i, FIELD_SIZE));
  return state;
}

/** Reset the world for a fresh race on the same track/car/difficulty. */
export function resetWorld(state, random, playerCarId) {
  const fresh = createWorld(random, state.track, playerCarId, state.difficulty, state.seed);
  Object.assign(state, fresh);
}

function addParticles(state, x, y, count, color, spread, life, size) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * TWO_PI;
    const s = Math.random() * spread;
    state.particles.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: life * (0.6 + Math.random() * 0.4),
      maxLife: life,
      size: size * (0.7 + Math.random() * 0.6),
      color,
    });
  }
}

function stepParticles(state, dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.skidMarks.length > 400) state.skidMarks.splice(0, state.skidMarks.length - 400);
}

/** AI steering: aim at a look-ahead point on the centreline, brake for sharp corners. */
function aiDrive(state, car, dt) {
  const track = state.track;
  const diff = state.difficulty;
  // Short look-ahead: pure pursuit converges on the racing line instead of running
  // parallel to it off the asphalt.
  const lookAhead = 5 + Math.floor(car.speed * 0.01);
  const targetIndex = (car.index + lookAhead) % track.centre.length;
  const target = track.centre[targetIndex];
  const heading = trackHeading(track, car.index);
  const wantAngle = Math.atan2(target.y - car.y, target.x - car.x);
  const turn = wrapAngle(wantAngle - car.angle);
  car.steer = Math.max(-1, Math.min(1, turn * 2.2));
  // Brake when the corner ahead is sharp and we are carrying speed.
  const aheadIndex = (car.index + 26) % track.centre.length;
  const corner = track.curvature[aheadIndex];
  const cornerSpeed = 560 - Math.min(330, corner * 5.2);
  car.throttle = 1;
  car.brake = car.speed > cornerSpeed * car.skill;
  car.drifting = corner > 55 && car.speed > 300 && Math.abs(turn) > 0.35;
  // Rubber band: the field stays close for a whole race.
  const player = state.cars.find((c) => c.isPlayer);
  if (player && !car.isPlayer) {
    const gap = player.progress - car.progress;
    if (gap > 900) car.rubber = 1 + diff.rubberBand * 2.2;
    else if (gap < -900) car.rubber = 1 - diff.rubberBand;
    else car.rubber = 1;
  } else {
    car.rubber = 1;
  }
}

function driveCar(state, car, input, dt) {
  const track = state.track;
  const stats = car.car;
  const topSpeed = car.isPlayer
    ? stats.topSpeed
    : stats.topSpeed * state.difficulty.aiTop * car.skill;
  const accel = PHYSICS.accel * stats.accel * (car.rubber ?? 1);

  // Steering: sharper at low speed, steadier at full speed; drift turns harder.
  const speedRatio = Math.min(1, Math.abs(car.speed) / 500);
  const steerAuthority = PHYSICS.steerRate * (1 - speedRatio * 0.55) * stats.grip;
  car.angle += car.steer * steerAuthority * (car.drifting ? 1.45 : 1) * dt * (car.speed >= 0 ? 1 : -1);

  // Longitudinal: throttle, brake, reverse, drag.
  if (car.throttle > 0 && car.speed < topSpeed) {
    car.speed += accel * car.throttle * dt;
  }
  if (car.brake) {
    if (car.speed > 20) car.speed -= PHYSICS.brake * dt;
    else car.speed -= PHYSICS.reverseAccel * dt;
  }
  car.speed -= car.speed * PHYSICS.drag * dt * 0.35;
  if (car.padTimer > 0) {
    car.speed += PHYSICS.boostPadAccel * dt;
    car.padTimer -= dt;
  }
  if (car.boostTimer > 0) {
    car.speed += PHYSICS.boostAccel * dt;
    car.boostTimer -= dt;
  }
  if (car.slipstream) car.speed += PHYSICS.slipstreamAccel * dt;
  if (car.speed > topSpeed + 260) car.speed = topSpeed + 260;
  if (car.speed < -PHYSICS.maxReverse) car.speed = -PHYSICS.maxReverse;

  // Velocity follows the heading, pulled in by grip; drift loosens that pull.
  const grip = car.drifting ? PHYSICS.driftGrip : PHYSICS.grip * stats.grip;
  const hx = Math.cos(car.angle);
  const hy = Math.sin(car.angle);
  const forwardSpeed = car.vx * hx + car.vy * hy;
  const latX = car.vx - hx * forwardSpeed;
  const latY = car.vy - hy * forwardSpeed;
  const pull = Math.min(1, grip * dt);
  // Forward speed is the scalar the car carries; the sideways slide decays with grip.
  car.vx = hx * car.speed + latX * (1 - pull);
  car.vy = hy * car.speed + latY * (1 - pull);

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Off-track: the car slows and scrapes the barrier.
  const lateral = lateralDistance(track, car.x, car.y, car.index);
  car.offTrack = lateral > track.width / 2;
  if (car.offTrack) {
    car.speed -= car.speed * PHYSICS.offTrackDrag * dt;
    if (Math.abs(car.speed) > PHYSICS.offTrackMax) car.speed = Math.sign(car.speed) * PHYSICS.offTrackMax;
    if (lateral > track.width / 2 + 60) {
      // Barrier scrape: push back toward the centreline and spark.
      const p = track.centre[car.index];
      const dx = p.x - car.x;
      const dy = p.y - car.y;
      const d = Math.hypot(dx, dy) || 1;
      car.x += (dx / d) * 90 * dt;
      car.y += (dy / d) * 90 * dt;
      car.speed *= 1 - 1.6 * dt;
      if (car.scrapeCooldown <= 0) {
        car.scrapeCooldown = 0.4;
        addParticles(state, car.x, car.y, 6, '#ffd166', 160, 0.4, 3);
        if (car.isPlayer) car.scrapeEvent = true;
      }
    }
  }
  if (car.scrapeCooldown > 0) car.scrapeCooldown -= dt;

  // Drift charges the boost meter; drifting lays skid marks and smoke.
  if (car.drifting && Math.abs(car.speed) > 180) {
    car.boost = Math.min(100, car.boost + 42 * dt);
    car.smokeTimer -= dt;
    if (car.smokeTimer <= 0) {
      car.smokeTimer = 0.05;
      const bx = car.x - Math.cos(car.angle) * 16;
      const by = car.y - Math.sin(car.angle) * 16;
      addParticles(state, bx, by, 2, 'rgba(200, 210, 235, 0.5)', 40, 0.7, 7);
      state.skidMarks.push({ x: bx, y: by, angle: car.angle, life: 5 });
      if (car.isPlayer) car.driftEvent = true;
    }
  }
  // Boost pads on the track give a burst.
  for (const pad of track.boostPads) {
    if (Math.abs(indexDelta(track, car.index, pad)) < 3 && car.padTimer <= 0) {
      car.padTimer = PHYSICS.boostPadTime;
      addParticles(state, car.x, car.y, 10, '#22d3ee', 200, 0.5, 4);
      if (car.isPlayer) car.padEvent = true;
    }
  }
}

/** Advance the race by one fixed step. Returns event flags (see EVENT_*). */
export function stepWorld(state, input, dt) {
  let events = 0;
  stepParticles(state, dt);
  if (state.messageTimer > 0) state.messageTimer -= dt;
  if (state.lapFlash > 0) state.lapFlash -= dt;

  if (state.phase === 'countdown') {
    const before = Math.ceil(state.countdown);
    state.countdown -= dt;
    const after = Math.ceil(state.countdown);
    if (after < before && after >= 0) state.countdownBeep = after;
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.time = 0;
      for (const car of state.cars) car.lapStart = 0;
      state.message = 'GO!';
      state.messageTimer = 0.8;
    }
    return events;
  }
  if (state.phase !== 'racing') return events;

  state.time += dt;
  const player = state.cars.find((c) => c.isPlayer);

  for (const car of state.cars) {
    if (car.finished) continue;
    if (car.isPlayer) {
      car.steer = input ? input.steer() : 0;
      car.throttle = input ? input.throttle() : 0;
      car.brake = input ? input.braking() : false;
      car.drifting = input ? input.drifting() && Math.abs(car.speed) > 160 : false;
      if (input && input.boostQueued() && car.boost >= 50 && car.boostTimer <= 0) {
        car.boost -= 50;
        car.boostTimer = PHYSICS.boostTime;
        addParticles(state, car.x, car.y, 14, '#ff2e88', 260, 0.5, 4);
        events |= EVENT_BOOST;
      }
    } else {
      aiDrive(state, car, dt);
    }
    // Slipstream: tucked behind a rival, a car picks up speed.
    car.slipstream = false;
    for (const other of state.cars) {
      if (other === car || other.finished) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 90 && dist > 10) {
        const ahead = Math.cos(car.angle) * dx + Math.sin(car.angle) * dy;
        if (ahead > 0) {
          car.slipstream = true;
          break;
        }
      }
    }
    car.scrapeEvent = false;
    car.driftEvent = false;
    car.padEvent = false;
    driveCar(state, car, input, dt);
    if (car.scrapeEvent) events |= EVENT_SCRAPE;
    if (car.driftEvent) events |= EVENT_DRIFT;
    if (car.padEvent) events |= EVENT_BOOST;

    // Progress along the centreline, then laps.
    const nextIndex = nearestIndex(state.track, car.x, car.y, car.index);
    const delta = indexDelta(state.track, car.index, nextIndex);
    if (Math.abs(delta) < 20) {
      const stepDist = (delta / state.track.centre.length) * state.track.length;
      car.progress += stepDist;
      car.index = nextIndex;
    }
    const lapLength = state.track.length;
    const lapNow = Math.floor(car.progress / lapLength) + 1;
    if (lapNow > car.lap && lapNow <= LAPS) {
      const lapTime = state.time - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lapStart = state.time;
      car.lap = lapNow;
      if (car.isPlayer) {
        state.lapFlash = 1.6;
        state.message = lapNow === LAPS ? 'FINAL LAP!' : `LAP ${lapNow}/${LAPS}`;
        state.messageTimer = 1.6;
        if (state.bestLap === 0 || lapTime < state.bestLap) state.bestLap = lapTime;
      }
    }
    if (car.progress >= lapLength * LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = state.time;
      // The final lap's time counts too, even though there is no next lap to open it.
      if (car.lapTimes.length < LAPS) {
        car.lapTimes.push(state.time - car.lapStart);
      }
      state.finishedCount += 1;
      if (car.isPlayer) {
        events |= EVENT_FINISH;
        state.message = 'FINISH!';
        state.messageTimer = 2;
      }
    }
  }

  // Car-to-car contact: soft push-apart, no spin-outs.
  for (let i = 0; i < state.cars.length; i += 1) {
    for (let j = i + 1; j < state.cars.length; j += 1) {
      const a = state.cars[i];
      const b = state.cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = CAR_LENGTH * 0.9;
      if (dist > 0.01 && dist < minDist) {
        const push = ((minDist - dist) / dist) * PHYSICS.collisionPush * dt;
        a.x -= dx * push * 0.5;
        a.y -= dy * push * 0.5;
        b.x += dx * push * 0.5;
        b.y += dy * push * 0.5;
        const tmpVx = a.vx;
        const tmpVy = a.vy;
        a.vx = b.vx * 0.92;
        a.vy = b.vy * 0.92;
        b.vx = tmpVx * 0.92;
        b.vy = tmpVy * 0.92;
      }
    }
  }

  // Rank by progress (finished cars first, by finish time).
  const ranked = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  const newRank = ranked.indexOf(player) + 1;
  if (newRank < state.playerRank) events |= EVENT_OVERTAKE;
  state.playerRank = newRank;

  if (player.finished || state.finishedCount >= FIELD_SIZE) {
    state.phase = 'results';
    const results = ranked.map((car, i) => ({
      position: i + 1,
      name: car.name,
      car: car.car.name,
      color: car.color,
      lapTimes: car.lapTimes,
      total: car.finishTime || 0,
      finished: car.finished,
      lap: car.lap,
      best: car.lapTimes.length ? Math.min(...car.lapTimes) : 0,
    }));
    state.results = results;
  }
  return events;
}

/** The player's car, for the HUD and camera. */
export function playerCar(state) {
  return state.cars.find((c) => c.isPlayer);
}
