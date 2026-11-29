// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// The game moves between four screens: title, play, paused and goal reached.
//
// ?seed=N fixes the random pattern. ?shot=cover|collapse|tower|vehicle (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_BREAK, EVENT_CLEAR, createWorld } from './world.js';
import { ACTION_CLEAR, ACTION_CONFIRM, ACTION_NEXT_LEVEL, ACTION_PAUSE, ACTION_RESET, ACTION_TOGGLE_RUN, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_CLEARED, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, TITLE_CARDS } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const ui = { ghost: null, selectedTool: 'beam', budgetLeft: world.budgetLeft() };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each event.
  function announce(message) {
    status.textContent = message;
  }

  function startLevel(index) {
    world.reset(index);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing ${world.state.level.name}. ${world.state.level.goal}`);
  }

  function reachGoal() {
    screen = SCREEN_CLEARED;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    audio.chime();
    announce(`Goal reached. Score ${world.state.score}. Best ${best}.`);
  }

  function levelCardAt(x, y) {
    for (const card of TITLE_CARDS) {
      if (x >= card.x && x <= card.x + card.width && y >= card.y && y <= card.y + card.height) return card.levelIndex;
    }
    return null;
  }

  function handleActions() {
    const actions = input.takeActions();
    for (const placement of input.takePlacements()) {
      if (screen !== SCREEN_PLAY) continue;
      const built = world.place(placement.tool, placement.x1, placement.y1, placement.x2, placement.y2);
      if (built) audio.place();
    }
    for (const erase of input.takeErases()) {
      if (screen !== SCREEN_PLAY) continue;
      if (world.eraseAt(erase.x, erase.y)) audio.place();
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        const card = levelCardAt(input.mouse.x, input.mouse.y);
        if (card !== null) startLevel(card);
      }
      return;
    }
    if (actions & ACTION_RESET) {
      startLevel(world.state.levelIndex);
      return;
    }
    if (actions & ACTION_CLEAR) {
      world.clearBuild();
      announce('Build cleared.');
      return;
    }
    if (screen === SCREEN_CLEARED) {
      if (actions & ACTION_NEXT_LEVEL) startLevel((world.state.levelIndex + 1) % 3);
      else if (actions & ACTION_CONFIRM) screen = SCREEN_PLAY;
      return;
    }
    if (actions & ACTION_TOGGLE_RUN) {
      world.state.running = !world.state.running;
      announce(world.state.running ? 'Running.' : 'Building. Physics paused.');
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    const events = world.step(STEP);
    if (events & EVENT_BREAK) audio.snap();
    if (events & EVENT_CLEAR) reachGoal();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    const ghost = (() => {
      const mouse = input.mouse;
      if (!mouse.dragStart || !mouse.dragCurrent) return null;
      if (input.selectedTool !== 'beam' && input.selectedTool !== 'rope') return null;
      return {
        tool: input.selectedTool,
        x1: mouse.dragStart.x,
        y1: mouse.dragStart.y,
        x2: mouse.dragCurrent.x,
        y2: mouse.dragCurrent.y,
      };
    })();
    renderer.draw(world.state, screen, best, {
      ghost,
      selectedTool: input.selectedTool,
      budgetLeft: world.budgetLeft(),
    });
  }

  // Leaving the tab pauses a running game rather than letting physics run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Spanwright. Click a level to start building.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
