// Screenshot scenes behind ?shot=start|play|drift|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot (aim at a
// look-ahead point on the centreline, brake for sharp corners, drift the hairpins), so the
// frame is what a real race looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { stepWorld } from './world.js';
import { SCREEN_RESULTS, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 38;
const DRIFT_SECONDS = 24;
const END_SECONDS = 600;
const SAMPLE = 1 / 30;

/** Steer toward a centreline point ahead; brake when the corner ahead is sharp. */
function autopilot(state, car, driftHairpins) {
  const track = state.track;
  // Short look-ahead: pure pursuit converges on the racing line instead of running
  // parallel to it off the asphalt.
  const lookAhead = 5 + Math.floor(Math.abs(car.speed) * 0.01);
  const target = track.centre[(car.index + lookAhead) % track.centre.length];
  const wantAngle = Math.atan2(target.y - car.y, target.x - car.x);
  let turn = wantAngle - car.angle;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, turn * 2.4));
  const aheadCorner = track.curvature[(car.index + 26) % track.centre.length];
  const cornerSpeed = 560 - Math.min(330, aheadCorner * 5.2);
  const braking = car.speed > cornerSpeed;
  const drifting = driftHairpins && aheadCorner > 48 && car.speed > 280 && Math.abs(turn) > 0.3;
  return { steer, throttle: 1, braking, drifting };
}

/** A fake input object that drives the player car with the autopilot. */
function pilotInput(state, driftHairpins) {
  return {
    steer() {
      const car = state.cars.find((c) => c.isPlayer);
      return autopilot(state, car, driftHairpins).steer;
    },
    throttle() {
      return 1;
    },
    braking() {
      const car = state.cars.find((c) => c.isPlayer);
      return autopilot(state, car, driftHairpins).braking;
    },
    drifting() {
      const car = state.cars.find((c) => c.isPlayer);
      return autopilot(state, car, driftHairpins).drifting;
    },
    boostQueued() {
      const car = state.cars.find((c) => c.isPlayer);
      return car.boost >= 50;
    },
  };
}

function runSteps(state, seconds, driftHairpins) {
  const input = pilotInput(state, driftHairpins);
  for (let t = 0; t < seconds; t += SAMPLE) {
    stepWorld(state, input, SAMPLE);
    if (state.phase === 'results') break;
  }
}

/** Run until the player is mid-drift (smoke and skid marks on screen), or the cap hits. */
function runToDrift(state, capSeconds) {
  const input = pilotInput(state, true);
  for (let t = 0; t < capSeconds; t += SAMPLE) {
    stepWorld(state, input, SAMPLE);
    const player = state.cars.find((c) => c.isPlayer);
    if (player.drifting && Math.abs(player.speed) > 200 && state.skidMarks.length > 4) break;
    if (state.phase === 'results') break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: title screen. play: mid-race lap 2, pack close. drift: hairpin drift with smoke.
 * end: the results screen after a finished race.
 */
export function stageShot(name, world, random) {
  if (name === 'play') {
    runSteps(world, PLAY_SECONDS, true);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'drift') {
    runToDrift(world, 70);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    runSteps(world, END_SECONDS, true);
    return { screen: world.phase === 'results' ? SCREEN_RESULTS : SCREEN_PLAY };
  }
  runSteps(world, START_SECONDS, false);
  return { screen: SCREEN_TITLE };
}

// Keep the starter's exports available for the main loop's screen names.
export { SCREEN_TITLE, SCREEN_PLAY };
