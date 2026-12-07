// Monsoon Cup — input: keyboard and mouse, turned into one small state the
// main loop reads each frame. No input code lives anywhere else.

export function makeInput() {
  return {
    keys: new Set(),
    mouse: { x: 640, y: 360, down: false, clicked: false, clickX: 0, clickY: 0 },
    // Edge-triggered actions, set by handlers and consumed by the loop.
    pressed: new Set(),
  };
}

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function attachInput(input, canvas, callbacks) {
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    input.keys.add(e.code);
    input.pressed.add(e.code);
    if (callbacks.onKey) callbacks.onKey(e.code);
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    input.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    input.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
    input.mouse.down = true;
    input.mouse.clicked = true;
    input.mouse.clickX = input.mouse.x;
    input.mouse.clickY = input.mouse.y;
    if (callbacks.onClick) callbacks.onClick(input.mouse.x, input.mouse.y);
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
}

// The current movement direction from held keys, normalised.
export function moveVector(input) {
  let x = 0, y = 0;
  for (const code of input.keys) {
    const v = MOVE_KEYS[code];
    if (v) { x += v[0]; y += v[1]; }
  }
  const len = Math.hypot(x, y);
  if (len < 0.01) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}

export function sprintHeld(input) {
  return input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
}

export function shootHeld(input) {
  return input.keys.has('Space');
}

// Was this key pressed since the last frame? Consumes it.
export function wasPressed(input, code) {
  if (input.pressed.has(code)) { input.pressed.delete(code); return true; }
  return false;
}

export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}
