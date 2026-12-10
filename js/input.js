"use strict";
// Keyboard and gamepad input. Input.update() is called once per game step.

const KEYMAP = {
  left: ["KeyA"],
  right: ["KeyD"],
  up: ["KeyW"],    // aim attacks up
  down: ["KeyS"],  // aim attacks down, drop through platforms
  jump: ["KeyW"],  // the same key as up: holding W while attacking also aims up
  attack: ["Space"],
  heal: ["KeyH"],
  bolt: ["KeyV"],
};

// Standard gamepad layout: A = jump, X or B = attack, Y = heal, RB = fire bolt, d-pad = move.
const PADMAP = { jump: [0], attack: [2, 1], heal: [3], bolt: [5], up: [12], down: [13], left: [14], right: [15] };

const GAME_KEYS = new Set(Object.values(KEYMAP).flat());

const Input = {
  keys: new Set(),
  now: {},
  before: {},

  update() {
    const pad = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
    const now = {};
    for (const action in KEYMAP) {
      now[action] = KEYMAP[action].some(k => this.keys.has(k)) ||
        (!!pad && PADMAP[action].some(b => pad.buttons[b] && pad.buttons[b].pressed));
    }
    if (pad) {
      const [ax, ay] = pad.axes;
      if (ax < -0.4) now.left = true;
      if (ax > 0.4) now.right = true;
      if (ay < -0.5) now.up = true;
      if (ay > 0.5) now.down = true;
    }
    this.before = this.now;
    this.now = now;
  },

  down(action) { return !!this.now[action]; },
  pressed(action) { return !!this.now[action] && !this.before[action]; },
};

addEventListener("keydown", e => {
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  Input.keys.add(e.code);
});
addEventListener("keyup", e => Input.keys.delete(e.code));
addEventListener("blur", () => Input.keys.clear());
