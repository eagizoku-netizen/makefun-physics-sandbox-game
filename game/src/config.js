// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 580 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Verlet gravity, px per second squared. */
export const GRAVITY = 1500;
/** How much velocity survives each step (air drag). */
export const DAMPING = 0.999;
/** Solver passes per step. */
export const SOLVER_PASSES = 10;
/** Tangential velocity kept after sliding on a surface (1 = frictionless). */
export const FRICTION = 0.05;
/** Extra bounce kept on hard impacts. */
export const RESTITUTION = 0.12;

export const PART_COST = { beam: 1, block: 2, wheel: 2, rope: 1, ball: 1 };

/** Beam wood: how far past its rest length a beam stretches before it snaps (a backstop). */
export const BEAM_BREAK_STRAIN = 0.35;
export const BLOCK_BREAK_STRAIN = 0.6;
export const ROPE_BREAK_STRAIN = 0.35;
/** How much solver correction, in px per step, a beam or block edge takes before it snaps. */
export const BEAM_BREAK_LOAD = 25;
export const BLOCK_BREAK_LOAD = 60;
/** A beam carrying more than this load every step fatigues and eventually snaps. */
export const BEAM_FATIGUE_LOAD = 2.5;
export const BEAM_FATIGUE_LIMIT = 60;
export const BLOCK_FATIGUE_LOAD = 12;
export const BLOCK_FATIGUE_LIMIT = 240;
/** Half thickness of a beam or block edge when things rest on it. */
export const BEAM_HALF_THICK = 5;
export const BLOCK_HALF_THICK = 5;

export const WHEEL_RADIUS = 16;
export const BALL_RADIUS = 13;
export const JOINT_RADIUS = 4;
/** Motor push on a driven wheel that touches a surface, px per second squared. */
export const WHEEL_DRIVE = 2400;
/** How close a drag endpoint must be to an existing joint or anchor to snap to it. */
export const SNAP_RADIUS = 26;
/** Grid the free endpoints snap to, in px. */
export const SNAP_GRID = 8;
/** Longest a beam may be drawn in one drag, in px. */
export const MAX_BEAM_LENGTH = 260;

export const LEVELS = [
  {
    id: 'span',
    name: 'First Span',
    goal: 'Bridge the gap, drive the cart over.',
    budget: 26,
    gap: { left: 420, right: 860 },
    pitY: 628,
    anchors: [
      { x: 420, y: 580 },
      { x: 860, y: 580 },
    ],
    cartStart: { x: 300, y: 580 },
    goalX: 920,
  },
  {
    id: 'tower',
    name: 'Sky Tower',
    goal: 'Build a tower to the red line.',
    budget: 30,
    gap: null,
    pitY: 628,
    anchors: [{ x: 640, y: 580 }],
    cartStart: null,
    heightLineY: 160,
  },
  {
    id: 'yard',
    name: 'Free Yard',
    goal: 'No budget, no goal. Just build and break.',
    budget: Infinity,
    gap: null,
    pitY: 628,
    anchors: [{ x: 640, y: 96 }],
    cartStart: null,
    ramp: { x1: 180, y1: 580, x2: 520, y2: 508 },
  },
];

export const PALETTE = {
  skyTop: '#2b3a55',
  skyBottom: '#8fa3c0',
  cloud: 'rgba(255,255,255,0.55)',
  ground: '#5d7a45',
  groundDark: '#4a6338',
  cliff: '#7a5c40',
  cliffDark: '#5f4630',
  pit: '#3d5a74',
  wood: '#b98a4e',
  woodDark: '#8a6334',
  woodLight: '#d9ab6d',
  steel: '#7d8aa0',
  steelDark: '#55627a',
  steelLight: '#a7b4c8',
  rope: '#c9a86a',
  wheel: '#2e3138',
  wheelHub: '#c8ccd4',
  ball: '#e5534b',
  ballDark: '#b03a34',
  joint: '#3a3f4a',
  anchor: '#f2c94c',
  flag: '#e5534b',
  goal: '#58c472',
  panel: 'rgba(20,24,34,0.88)',
  panelEdge: '#3a4356',
  text: '#eef1f5',
  muted: '#9aa3b2',
  accent: '#f2c94c',
  danger: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'spanwright.best';
