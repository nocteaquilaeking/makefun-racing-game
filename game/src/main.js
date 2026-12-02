// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, countdown/race, paused and results.
//
// ?seed=N fixes the race. ?shot=start|play|drift|end (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, DIFFICULTY } from './config.js';
import { createRandom } from './random.js';
import { TRACKS } from './tracks.js';
import { CARS } from './cars.js';
import { createWorld, resetWorld, stepWorld, playerCar, EVENT_BOOST, EVENT_DRIFT, EVENT_FINISH, EVENT_OVERTAKE, EVENT_SCRAPE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);

const selection = {
  track: 0,
  car: 0,
  difficulty: 'pro',
};

let world = null;
let screen = SCREEN_TITLE;

function newRace() {
  const random = createRandom(seed);
  world = createWorld(random, TRACKS[selection.track], CARS[selection.car].id, DIFFICULTY[selection.difficulty], seed);
  screen = SCREEN_PLAY;
  status.textContent = `Racing ${TRACKS[selection.track].name} in the ${CARS[selection.car].name}.`;
}

function titleState() {
  return {
    tracks: TRACKS,
    cars: CARS,
    difficulty: DIFFICULTY[selection.difficulty],
  };
}

function runShot(name) {
  const random = createRandom(seed);
  world = createWorld(random, TRACKS[0], CARS[0].id, DIFFICULTY.pro, seed);
  const scene = stageShot(name, world, random);
  screen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world, screen, titleState());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownBeep = null;

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    // Only the race consumes time: time spent on the title screen, paused or on the
    // results must not pile up in the accumulator and fast-forward the race.
    if (screen === SCREEN_PLAY) accumulator += elapsed;
    else accumulator = 0;

    // Menu keys on the title screen.
    if (screen === SCREEN_TITLE) {
      const click = input.takeClick();
      if (click) {
        // Track cards: y 300..430, three columns starting x 190, width 280.
        for (let i = 0; i < TRACKS.length; i += 1) {
          const x = 190 + i * 320;
          if (click.x >= x && click.x <= x + 280 && click.y >= 300 && click.y <= 430) selection.track = i;
        }
        // Car cards: y 470..580, three columns starting x 330, width 190.
        for (let i = 0; i < CARS.length; i += 1) {
          const x = 330 + i * 220;
          if (click.x >= x && click.x <= x + 190 && click.y >= 470 && click.y <= 580) selection.car = i;
        }
        if (click.y >= 665 && click.y <= 710) newRace();
      }
      if (input.take(ACTION_CONFIRM)) newRace();
      if (input.take('diff-rookie')) selection.difficulty = 'rookie';
      if (input.take('diff-pro')) selection.difficulty = 'pro';
      if (input.take('diff-legend')) selection.difficulty = 'legend';
    }

    if (input.take(ACTION_MUTE)) {
      const muted = audio.toggleMute();
      status.textContent = muted ? 'Sound off.' : 'Sound on.';
    }
    if (input.take(ACTION_PAUSE) && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      screen = screen === SCREEN_PLAY ? SCREEN_PAUSED : SCREEN_PLAY;
      status.textContent = screen === SCREEN_PAUSED ? 'Paused.' : 'Racing.';
    }

    if (screen === SCREEN_PLAY && world !== null) {
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const events = stepWorld(world, input, STEP);
        if (world.countdownBeep !== undefined && world.countdownBeep !== lastCountdownBeep) {
          lastCountdownBeep = world.countdownBeep;
          audio.countdown(world.countdownBeep === 0);
        }
        if (events & EVENT_SCRAPE) audio.scrape();
        if (events & EVENT_DRIFT) audio.drift();
        if (events & EVENT_BOOST) audio.boost();
        if (events & EVENT_OVERTAKE) audio.overtake();
        if (events & EVENT_FINISH) {
          audio.finish();
          screen = SCREEN_RESULTS;
          const player = playerCar(world);
          try {
            const prev = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
            if (player && player.finishTime > 0 && (prev === 0 || player.finishTime < prev)) {
              window.localStorage.setItem(BEST_KEY, String(Math.round(player.finishTime * 1000)));
            }
          } catch {
            // Storage can be off (private windows): the best time then lasts this visit only.
          }
        }
      }
      const player = playerCar(world);
      if (player) audio.engine(Math.min(1, Math.abs(player.speed) / 560), world.phase === 'racing');
    }

    if (screen === SCREEN_RESULTS && input.take(ACTION_CONFIRM)) {
      newRace();
    }

    renderer.draw(world ?? titleState(), screen, titleState());
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
