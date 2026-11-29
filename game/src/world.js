// The game's rules and state, with no drawing and no browser in it: the three levels, the
// player's build (budget, parts, clearing), the goals, the score, and the debris a snap leaves
// behind. step() advances one fixed step and returns what happened as bit flags, so the caller
// can react without the world knowing about screens or sound.
import { FIELD, LEVELS, STEP } from './config.js';
import { createPhysics } from './physics.js';
import { TOOL_BALL, TOOL_BEAM, TOOL_BLOCK, TOOL_ERASER, TOOL_ROPE, TOOL_WHEEL, createParts, partCost } from './parts.js';

export const EVENT_BREAK = 1;
export const EVENT_CLEAR = 2;
export const EVENT_PLACE = 4;

const GROUP_PLAYER = 1;
const GROUP_CART = 2;
const GROUP_YARD = 3;
const GROUP_DEBRIS = 4;

const MAX_DEBRIS = 60;

export function createWorld(random) {
  const physics = createPhysics();
  const parts = createParts(physics);
  const state = {
    levelIndex: 0,
    level: LEVELS[0],
    physics,
    running: false,
    partsUsed: 0,
    score: 0,
    breaks: 0,
    elapsed: 0,
    cleared: false,
    clearTime: 0,
    bestHeight: FIELD.groundY,
    cart: null,
    wreckingBall: null,
    built: [],
    debris: [],
    message: '',
  };

  function buildStatic() {
    const level = state.level;
    if (level.gap) {
      // The ground is two cliffs with a pit between them; the pit floor catches the debris.
      physics.addSegment(0, FIELD.groundY, level.gap.left, FIELD.groundY);
      physics.addSegment(level.gap.right, FIELD.groundY, FIELD.width, FIELD.groundY);
      physics.addSegment(level.gap.left, FIELD.groundY, level.gap.left, level.pitY);
      physics.addSegment(level.gap.right, FIELD.groundY, level.gap.right, level.pitY);
      physics.addSegment(level.gap.left, level.pitY, level.gap.right, level.pitY);
    } else {
      physics.addSegment(0, FIELD.groundY, FIELD.width, FIELD.groundY);
    }
    physics.addSegment(0, 0, 0, FIELD.height);
    physics.addSegment(FIELD.width, 0, FIELD.width, FIELD.height);
    if (level.ramp) physics.addSegment(level.ramp.x1, level.ramp.y1, level.ramp.x2, level.ramp.y2);
    for (const a of level.anchors) {
      const p = physics.addParticle(a.x, a.y, { fixed: true, radius: 6 });
      p.anchor = true;
    }
    if (level.cartStart) state.cart = parts.addCart(level.cartStart.x, FIELD.groundY, GROUP_CART);
    if (level.id === 'yard') {
      // A wrecking ball hangs from the crane anchor, ready to be swung into a tower.
      const rope = parts.addRope(640, 96, 640, 300, GROUP_YARD);
      const end = rope.points[rope.points.length - 1];
      const ball = physics.addParticle(640, 316, { radius: 15, mass: 4, ball: true, group: GROUP_YARD });
      physics.addConstraint(end, ball, { kind: 'rope', rest: 16, group: GROUP_YARD, breakStrain: Infinity });
      state.wreckingBall = ball;
    }
  }

  function reset(levelIndex = state.levelIndex) {
    physics.particles.length = 0;
    physics.constraints.length = 0;
    physics.segments.length = 0;
    state.levelIndex = levelIndex;
    state.level = LEVELS[levelIndex];
    state.running = false;
    state.partsUsed = 0;
    state.score = 0;
    state.breaks = 0;
    state.elapsed = 0;
    state.cleared = false;
    state.clearTime = 0;
    state.bestHeight = FIELD.groundY;
    state.cart = null;
    state.wreckingBall = null;
    state.built = [];
    state.debris = [];
    state.message = state.level.goal;
    buildStatic();
  }

  function budgetLeft() {
    return state.level.budget - state.partsUsed;
  }

  /** Place one part. Returns the built part, or null when the budget or the shape refuses. */
  function place(tool, x1, y1, x2, y2, free = false, options = {}) {
    if (!free && partCost(tool) > budgetLeft()) return null;
    let built = null;
    if (tool === TOOL_BEAM) built = parts.addBeam(x1, y1, x2, y2, GROUP_PLAYER, options);
    else if (tool === TOOL_BLOCK) built = parts.addBlock(x1, y1, GROUP_PLAYER);
    else if (tool === TOOL_WHEEL) built = parts.addWheel(x1, y1, GROUP_PLAYER);
    else if (tool === TOOL_ROPE) built = parts.addRope(x1, y1, x2, y2, GROUP_PLAYER);
    else if (tool === TOOL_BALL) built = parts.addBall(x1, y1, GROUP_PLAYER);
    if (!built) return null;
    built.tool = tool;
    state.built.push(built);
    if (!free) state.partsUsed += partCost(tool);
    return built;
  }

  /**
   * Erase the player-built part nearest (x, y) and refund its cost. A beam or block is
   * removed by its constraints, never by its joints: joints are shared between beams, so
   * pulling one out would tear the neighbours apart. Joints left with no constraint are
   * swept away afterwards. A wheel or ball is a lone point and is removed whole.
   */
  function eraseAt(x, y) {
    let bestConstraint = null;
    let bestDist = 16;
    for (const c of physics.constraints) {
      if (c.dead || c.group !== GROUP_PLAYER) continue;
      if (c.kind !== 'beam' && c.kind !== 'block' && c.kind !== 'diag') continue;
      const ex = c.b.x - c.a.x;
      const ey = c.b.y - c.a.y;
      const len2 = ex * ex + ey * ey;
      let t = len2 === 0 ? 0 : ((x - c.a.x) * ex + (y - c.a.y) * ey) / len2;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (c.a.x + ex * t), y - (c.a.y + ey * t));
      if (d < bestDist) {
        bestDist = d;
        bestConstraint = c;
      }
    }
    let bestPoint = null;
    bestDist = 30;
    for (const p of physics.particles) {
      if (p.fixed || p.group !== GROUP_PLAYER) continue;
      if (!p.wheel && !p.ball) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist + p.radius) {
        bestDist = d;
        bestPoint = p;
      }
    }
    let removed = null;
    if (bestConstraint) {
      removed = state.built.find((b) => b.constraints?.includes(bestConstraint) || b.constraint === bestConstraint);
      if (removed?.constraints) for (const c of removed.constraints) physics.removeConstraint(c);
      else if (removed?.constraint) physics.removeConstraint(removed.constraint);
      else physics.removeConstraint(bestConstraint);
    } else if (bestPoint) {
      removed = state.built.find((b) => b.points?.includes(bestPoint));
      physics.removeParticle(bestPoint);
    }
    if (!removed) return false;
    state.built = state.built.filter((b) => b !== removed);
    state.partsUsed = Math.max(0, state.partsUsed - partCost(removed.tool));
    // Sweep joints that no live constraint holds any more.
    for (let i = physics.particles.length - 1; i >= 0; i -= 1) {
      const p = physics.particles[i];
      if (p.group !== GROUP_PLAYER || p.fixed || p.wheel || p.ball) continue;
      const held = physics.constraints.some((c) => !c.dead && (c.a === p || c.b === p));
      if (!held) physics.removeParticle(p);
    }
    return true;
  }

  /** Remove every player-built part, leaving the cart, anchors and scenery alone. */
  function clearBuild() {
    for (let i = physics.particles.length - 1; i >= 0; i -= 1) {
      const p = physics.particles[i];
      if (p.group === GROUP_PLAYER) physics.removeParticle(p);
    }
    state.built = [];
    state.partsUsed = 0;
    state.breaks = 0;
  }

  function spawnDebris(x, y) {
    for (let i = 0; i < 2; i += 1) {
      if (state.debris.length >= MAX_DEBRIS) {
        const old = state.debris.shift();
        physics.removeParticle(old);
      }
      const d = physics.addParticle(x + (random() - 0.5) * 10, y + (random() - 0.5) * 10, {
        radius: 3,
        mass: 0.3,
      });
      d.group = GROUP_DEBRIS;
      // A kick in a random direction, set through the previous position (verlet velocity).
      d.px = d.x - (random() - 0.5) * 260 * STEP;
      d.py = d.y - (random() * 200 + 40) * STEP;
      state.debris.push(d);
    }
  }

  function checkGoals() {
    const level = state.level;
    if (state.cleared) return 0;
    if (level.id === 'span' && state.cart) {
      const [a, b] = state.cart.chassis;
      const cx = (a.x + b.x) / 2;
      const cy = (a.y + b.y) / 2;
      if (cx > level.goalX && cy < FIELD.groundY - 4) {
        state.cleared = true;
        state.clearTime = state.elapsed;
        state.score = Math.max(100, 1000 - 25 * state.partsUsed - Math.round(8 * state.elapsed));
        state.message = `Cleared in ${state.clearTime.toFixed(1)}s with ${state.partsUsed} parts!`;
        return EVENT_CLEAR;
      }
    }
    if (level.id === 'tower') {
      let top = FIELD.groundY;
      for (const p of physics.particles) {
        if (p.group === GROUP_PLAYER && !p.fixed) top = Math.min(top, p.y);
      }
      state.bestHeight = Math.min(state.bestHeight, top);
      state.score = Math.max(0, Math.round(FIELD.groundY - state.bestHeight));
      if (top < level.heightLineY) {
        state.cleared = true;
        state.clearTime = state.elapsed;
        state.score += 500;
        state.message = `Tower reached the line! Height ${Math.round(FIELD.groundY - top)}px.`;
        return EVENT_CLEAR;
      }
    }
    if (level.id === 'yard') state.score = state.breaks * 10 + state.partsUsed;
    return 0;
  }

  /** One fixed step. Returns bit flags for what happened (breaks, goal reached). */
  function step(dt) {
    let events = 0;
    if (!state.running) return events;
    state.elapsed += dt;
    const broken = physics.step(dt);
    for (const c of broken) {
      state.breaks += 1;
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      spawnDebris(mx, my);
      events |= EVENT_BREAK;
    }
    events |= checkGoals();
    return events;
  }

  reset(0);
  return { state, physics, parts, reset, place, eraseAt, clearBuild, budgetLeft, step };
}
