// Astral Drift — keyboard and mouse input. Tracks held keys and one-frame
// "pressed" edges so menus can act on a single tap without repeating.

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyE: 'scan',
  Space: 'brake',
  Enter: 'confirm',
  KeyM: 'mute',
  KeyP: 'pause',
  Escape: 'escape',
  Digit0: 'zero',
  Digit1: 'one',
  Digit2: 'two',
  Digit3: 'three',
  Digit4: 'four',
  Digit5: 'five',
};

export function createInput() {
  return {
    held: { up: false, down: false, left: false, right: false, scan: false, brake: false },
    pressed: new Set(),
    mouse: { x: 0, y: 0, clicked: false },
  };
}

/** Wire window listeners into `input`. Returns a function that un-wires them. */
export function attachInput(input) {
  const down = (event) => {
    const name = KEYMAP[event.code];
    if (!name) return;
    if (['up', 'down', 'left', 'right', 'scan', 'brake'].includes(name)) input.held[name] = true;
    if (!event.repeat) input.pressed.add(name);
    if (name === 'brake' || name.startsWith('up') || name.startsWith('down')) event.preventDefault();
  };
  const up = (event) => {
    const name = KEYMAP[event.code];
    if (!name) return;
    if (['up', 'down', 'left', 'right', 'scan', 'brake'].includes(name)) input.held[name] = false;
  };
  const blur = () => {
    for (const key of Object.keys(input.held)) input.held[key] = false;
  };
  const move = (event) => {
    input.mouse.x = event.clientX;
    input.mouse.y = event.clientY;
  };
  const click = (event) => {
    input.mouse.x = event.clientX;
    input.mouse.y = event.clientY;
    input.mouse.clicked = true;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  window.addEventListener('mousemove', move);
  window.addEventListener('click', click);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
    window.removeEventListener('mousemove', move);
    window.removeEventListener('click', click);
  };
}

/** True once for the frame after the key went down, then clears it. */
export function wasPressed(input, name) {
  if (input.pressed.has(name)) {
    input.pressed.delete(name);
    return true;
  }
  return false;
}

/** Clear all one-frame presses (call once per frame after the game reads them). */
export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}
