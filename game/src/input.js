// Keyboard and pointer input for building. A drag draws a beam or a rope; a click places a
// block, wheel or ball; the eraser removes the part under the cursor. One-shot presses (run,
// pause, clear, reset) are queued as bit flags and taken once by the loop, so a press between
// two frames is never lost and never counted twice. The toolbar lives at the bottom of the
// field; its buttons are hit-tested here and drawn by render.js from the same layout.
import { FIELD } from './config.js';
import { TOOL_BALL, TOOL_BEAM, TOOL_BLOCK, TOOL_ERASER, TOOL_ROPE, TOOL_WHEEL, TOOLS } from './parts.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_TOGGLE_RUN = 4;
export const ACTION_CLEAR = 8;
export const ACTION_RESET = 16;
export const ACTION_NEXT_LEVEL = 32;

export const TOOLBAR = { y: 648, height: 72, x0: 24, buttonWidth: 129, gap: 8 };
/** The toolbar's buttons in order: the six tools, then Run, Clear and Reset. */
export const TOOLBAR_BUTTONS = [
  ...TOOLS.map((tool) => ({ kind: 'tool', tool })),
  { kind: 'run' },
  { kind: 'clear' },
  { kind: 'reset' },
];

export function toolbarButtonAt(x, y) {
  if (y < TOOLBAR.y || y > TOOLBAR.y + TOOLBAR.height) return null;
  for (let i = 0; i < TOOLBAR_BUTTONS.length; i += 1) {
    const bx = TOOLBAR.x0 + i * (TOOLBAR.buttonWidth + TOOLBAR.gap);
    if (x >= bx && x <= bx + TOOLBAR.buttonWidth) return { index: i, button: TOOLBAR_BUTTONS[i] };
  }
  return null;
}

const TOOL_KEYS = {
  Digit1: TOOL_BEAM,
  Digit2: TOOL_BLOCK,
  Digit3: TOOL_WHEEL,
  Digit4: TOOL_ROPE,
  Digit5: TOOL_BALL,
  Digit6: TOOL_ERASER,
};

export function createInput(canvas) {
  let actions = 0;
  let selectedTool = TOOL_BEAM;
  const mouse = { x: 0, y: 0, down: false, dragStart: null, dragCurrent: null };
  /** Placement requests the loop drains: { tool, x1, y1, x2, y2 }. */
  const placements = [];
  /** Erase requests the loop drains: { x, y }. */
  const erases = [];

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return { x: (event.clientX - rect.left - ox) / scale, y: (event.clientY - rect.top - oy) / scale };
  }

  function onPointerDown(event) {
    const at = toField(event);
    mouse.x = at.x;
    mouse.y = at.y;
    mouse.down = true;
    const hit = toolbarButtonAt(at.x, at.y);
    if (hit) {
      if (hit.button.kind === 'tool') selectedTool = hit.button.tool;
      else if (hit.button.kind === 'run') actions |= ACTION_TOGGLE_RUN;
      else if (hit.button.kind === 'clear') actions |= ACTION_CLEAR;
      else if (hit.button.kind === 'reset') actions |= ACTION_RESET;
      return;
    }
    if (selectedTool === TOOL_BEAM || selectedTool === TOOL_ROPE) {
      mouse.dragStart = { x: at.x, y: at.y };
      mouse.dragCurrent = { x: at.x, y: at.y };
    } else if (selectedTool === TOOL_BLOCK || selectedTool === TOOL_WHEEL || selectedTool === TOOL_BALL) {
      placements.push({ tool: selectedTool, x1: at.x, y1: at.y, x2: at.x, y2: at.y });
    } else if (selectedTool === TOOL_ERASER) {
      erases.push({ x: at.x, y: at.y });
    }
    actions |= ACTION_CONFIRM;
  }

  function onPointerMove(event) {
    const at = toField(event);
    mouse.x = at.x;
    mouse.y = at.y;
    if (mouse.dragStart) mouse.dragCurrent = { x: at.x, y: at.y };
  }

  function onPointerUp(event) {
    const at = toField(event);
    mouse.x = at.x;
    mouse.y = at.y;
    mouse.down = false;
    if (mouse.dragStart) {
      placements.push({
        tool: selectedTool,
        x1: mouse.dragStart.x,
        y1: mouse.dragStart.y,
        x2: at.x,
        y2: at.y,
      });
      mouse.dragStart = null;
      mouse.dragCurrent = null;
    }
  }

  window.addEventListener('keydown', (event) => {
    if (TOOL_KEYS[event.code]) {
      selectedTool = TOOL_KEYS[event.code];
      return;
    }
    if (event.code === 'Space') {
      if (!event.repeat) actions |= ACTION_TOGGLE_RUN;
      event.preventDefault();
    } else if (event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyC') {
      if (!event.repeat) actions |= ACTION_CLEAR;
    } else if (event.code === 'KeyR') {
      if (!event.repeat) actions |= ACTION_RESET;
    } else if (event.code === 'KeyN') {
      if (!event.repeat) actions |= ACTION_NEXT_LEVEL;
    }
  });
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('blur', () => {
    mouse.down = false;
    mouse.dragStart = null;
    mouse.dragCurrent = null;
  });

  return {
    mouse,
    get selectedTool() {
      return selectedTool;
    },
    set selectedTool(tool) {
      selectedTool = tool;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Drain the placement requests queued since the last call. */
    takePlacements() {
      return placements.splice(0, placements.length);
    },
    /** Drain the erase requests queued since the last call. */
    takeErases() {
      return erases.splice(0, erases.length);
    },
  };
}
