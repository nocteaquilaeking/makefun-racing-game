// Keyboard + mouse + touch input. One job: read the controls, expose one clean state.
// Keys: Arrows/WASD drive, Space handbrake-drift, Shift boost, P pause, M mute, Enter confirm.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';
export const ACTION_BOOST = 'boost';

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'drift',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyM: ACTION_MUTE,
  Digit1: 'diff-rookie',
  Digit2: 'diff-pro',
  Digit3: 'diff-legend',
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();

  function onKeyDown(event) {
    const action = KEYMAP[event.code];
    if (action === undefined) return;
    event.preventDefault();
    if (!event.repeat) pressed.add(action);
    held.add(action);
  }
  function onKeyUp(event) {
    const action = KEYMAP[event.code];
    if (action === undefined) return;
    held.delete(action);
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Mouse: click = confirm (menus), hold left = accelerate on touch layouts.
  const pointer = { x: 0, y: 0, down: false, clicked: false };
  function onPointerDown(event) {
    pointer.down = true;
    pointer.clicked = true;
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
  }
  function onPointerUp() {
    pointer.down = false;
  }
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  return {
    /** -1 left, 0 none, +1 right, from keys. */
    steer() {
      return (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    },
    throttle() {
      return held.has('up') ? 1 : 0;
    },
    braking() {
      return held.has('down');
    },
    drifting() {
      return held.has('drift');
    },
    boostQueued() {
      return held.has('boost');
    },
    /** True once for the frame the action was pressed; consumed by the caller. */
    take(action) {
      if (pressed.has(action)) {
        pressed.delete(action);
        return true;
      }
      return false;
    },
    pointerDown() {
      return pointer.down;
    },
    takeClick() {
      if (pointer.clicked) {
        pointer.clicked = false;
        return { x: pointer.x, y: pointer.y };
      }
      return null;
    },
    /** Clear per-frame edge state; call once per frame after the game reads input. */
    endFrame() {
      pressed.clear();
      pointer.clicked = false;
    },
  };
}
