// Keyboard and mouse input. Held keys steer the controlled player; one-shot presses
// (pass, shoot release, restart, pause, mute, confirm) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost and never counted twice. A mouse
// click picks the teammate to pass to next (or a spot to aim a pass at); the shooter aims a
// shot at the clicked height of the goal when one is set.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_PASS = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const PASS = new Set(['KeyX', 'KeyJ']);
const SHOOT = new Set(['KeyC', 'KeyK']);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let shootHeld = false;
  /** The last click in logical field coordinates, or null. */
  let click = null;
  /** Where the next pass should go: a teammate index, or null for automatic. */
  let passTarget = null;

  function viewPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code) || SPRINT.has(event.code)) {
      held.add(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (SHOOT.has(event.code)) {
      if (!event.repeat) shootHeld = true;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (SHOOT.has(event.code)) shootHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    shootHeld = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    click = viewPoint(event);
    actions |= ACTION_CONFIRM;
  });

  function hasAny(codes) {
    for (const code of codes) if (held.has(code)) return true;
    return false;
  }

  return {
    /** Steering: -1..1 on each axis, from WASD or the arrow keys. */
    move() {
      const x = (hasAny(RIGHT) ? 1 : 0) - (hasAny(LEFT) ? 1 : 0);
      const y = (hasAny(DOWN) ? 1 : 0) - (hasAny(UP) ? 1 : 0);
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    sprint() {
      return hasAny(SPRINT);
    },
    shootDown() {
      return shootHeld;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The latest click (logical coordinates), consumed by the caller. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
    setPassTarget(index) {
      passTarget = index;
    },
    takePassTarget() {
      const taken = passTarget;
      passTarget = null;
      return taken;
    },
  };
}
