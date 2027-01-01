// Mouse and keyboard, translated into stage coordinates and named actions.
// The game logic in main.js decides what each action means in each phase.
import { STAGE } from './config.js';

export const ACTION = {
  deliver: 'deliver',
  curlLeft: 'curlLeft',
  curlRight: 'curlRight',
  weightUp: 'weightUp',
  weightDown: 'weightDown',
  preset: 'preset',
  pause: 'pause',
  help: 'help',
  mute: 'mute',
  restart: 'restart',
  skipCall: 'skip-call',
  confirm: 'confirm',
};

export function createInput(canvas) {
  const state = {
    mouseX: STAGE.width / 2,
    mouseY: STAGE.height / 2,
    mouseDown: false,
    mouseMovedAt: 0,
    sweepWiggle: 0,   // how hard the mouse is being worked while held down
    keys: new Set(),
    actions: [],
    clicks: [],
  };
  let lastMouseY = state.mouseY;

  function toStage(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / STAGE.width, rect.height / STAGE.height);
    const offsetX = rect.left + (rect.width - STAGE.width * scale) / 2;
    const offsetY = rect.top + (rect.height - STAGE.height * scale) / 2;
    return {
      x: (event.clientX - offsetX) / scale,
      y: (event.clientY - offsetY) / scale,
    };
  }

  canvas.addEventListener('pointermove', (event) => {
    const pos = toStage(event);
    state.sweepWiggle = Math.min(1, state.sweepWiggle + Math.abs(pos.y - lastMouseY) / 90);
    lastMouseY = pos.y;
    state.mouseX = pos.x;
    state.mouseY = pos.y;
    state.mouseMovedAt = performance.now();
  });

  canvas.addEventListener('pointerdown', (event) => {
    const pos = toStage(event);
    state.mouseX = pos.x;
    state.mouseY = pos.y;
    state.mouseDown = true;
    state.clicks.push(pos);
  });
  window.addEventListener('pointerup', () => { state.mouseDown = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    state.actions.push(event.deltaY < 0 ? ACTION.weightUp : ACTION.weightDown);
  }, { passive: false });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
      return;
    }
    state.keys.add(event.key.toLowerCase());
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'enter') {
      event.preventDefault();
      state.actions.push(ACTION.deliver);
      state.actions.push(ACTION.confirm);
    } else if (key === 'a' || key === 'q') state.actions.push(ACTION.curlLeft);
    else if (key === 'd' || key === 'e') state.actions.push(ACTION.curlRight);
    else if (key === 'w') state.actions.push(ACTION.weightUp);
    else if (key === 's') state.actions.push(ACTION.weightDown);
    else if (key >= '1' && key <= '4') state.actions.push(`${ACTION.preset}:${key}`);
    else if (key === 'p' || key === 'escape') state.actions.push(ACTION.pause);
    else if (key === 'h' || key === '?') state.actions.push(ACTION.help);
    else if (key === 'm') state.actions.push(ACTION.mute);
    else if (key === 'r') state.actions.push(ACTION.restart);
    else if (key === 'g') state.actions.push(ACTION.skipCall);
    if (key.startsWith('arrow')) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    state.keys.delete(event.key.toLowerCase());
  });

  return {
    state,
    takeActions() {
      const actions = state.actions;
      state.actions = [];
      return actions;
    },
    takeClicks() {
      const clicks = state.clicks;
      state.clicks = [];
      return clicks;
    },
    /** Sweeping effort right now: held mouse worked up and down, or held Space. */
    sweepIntensity() {
      state.sweepWiggle *= 0.92;
      const byMouse = state.mouseDown ? 0.45 + state.sweepWiggle * 0.55 : 0;
      const byKey = state.keys.has(' ') ? 0.85 : 0;
      return Math.min(1, Math.max(byMouse, byKey));
    },
    /** Directional sweeping: hold A or D while sweeping to coax the line. */
    sweepBias() {
      if (state.keys.has('a') || state.keys.has('q')) return -1;
      if (state.keys.has('d') || state.keys.has('e')) return 1;
      return 0;
    },
    /** Hold F while a stone runs to hurry it along. */
    fastForward() {
      return state.keys.has('f');
    },
    aimKeyVector() {
      let x = 0;
      let y = 0;
      if (state.keys.has('arrowleft')) x -= 1;
      if (state.keys.has('arrowright')) x += 1;
      if (state.keys.has('arrowup')) y -= 1;
      if (state.keys.has('arrowdown')) y += 1;
      return { x, y };
    },
  };
}
