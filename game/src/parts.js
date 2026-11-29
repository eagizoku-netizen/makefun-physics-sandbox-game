// Placing and removing the player's parts. Every part is built from the physics engine's
// points and constraints, so a beam the player drags out is the same kind of object as the
// bridge in the screenshot scenes: parts.js only decides where the points go and what they
// cost, physics.js decides how they move.
import {
  BALL_RADIUS,
  JOINT_RADIUS,
  MAX_BEAM_LENGTH,
  PART_COST,
  SNAP_GRID,
  SNAP_RADIUS,
  WHEEL_RADIUS,
} from './config.js';
import { KIND_AXLE, KIND_BEAM, KIND_BLOCK_DIAG, KIND_BLOCK_EDGE, KIND_ROPE, ballMass, wheelMass } from './physics.js';

export const TOOL_BEAM = 'beam';
export const TOOL_BLOCK = 'block';
export const TOOL_WHEEL = 'wheel';
export const TOOL_ROPE = 'rope';
export const TOOL_BALL = 'ball';
export const TOOL_ERASER = 'eraser';

export const TOOLS = [TOOL_BEAM, TOOL_BLOCK, TOOL_WHEEL, TOOL_ROPE, TOOL_BALL, TOOL_ERASER];

/** Cost of one part, in budget points. */
export function partCost(tool) {
  return PART_COST[tool] ?? 0;
}

export function createParts(physics) {
  /** The nearest joint, anchor or wheel centre to (x, y), or null when nothing is near. */
  function nearestJoint(x, y, radius = SNAP_RADIUS, exclude = null) {
    let best = null;
    let bestDist = radius;
    for (const p of physics.particles) {
      if (exclude && exclude.has(p)) continue;
      if (p.fixed && p.anchor !== true) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  function snapFree(x, y) {
    return { x: Math.round(x / SNAP_GRID) * SNAP_GRID, y: Math.round(y / SNAP_GRID) * SNAP_GRID };
  }

  /** A joint at (x, y): an existing one nearby, or a fresh point. */
  function jointAt(x, y, exclude = null, group = 0) {
    const near = nearestJoint(x, y, SNAP_RADIUS, exclude);
    if (near) return near;
    const at = snapFree(x, y);
    return physics.addParticle(at.x, at.y, { radius: JOINT_RADIUS, mass: 0.6, group });
  }

  function addBeam(x1, y1, x2, y2, group, options = {}) {
    const a = jointAt(x1, y1, null, group);
    const b = jointAt(x2, y2, null, group);
    if (a === b) return null;
    const rest = Math.hypot(b.x - a.x, b.y - a.y);
    if (rest < 12 || rest > MAX_BEAM_LENGTH) return null;
    const c = physics.addConstraint(a, b, { kind: KIND_BEAM, rest, group, collide: options.collide ?? true });
    return { part: TOOL_BEAM, constraint: c, points: [a, b] };
  }

  /** A steel block: four joints, four edges and two diagonals, so it holds its shape.
   * The corners snap to joints that are already there, so blocks stacked on each other
   * share their corners and stand as one frame instead of a pile of loose squares. */
  function addBlock(cx, cy, group) {
    const half = 26;
    const pts = [
      jointAt(cx - half, cy - half, null, group),
      jointAt(cx + half, cy - half, null, group),
      jointAt(cx + half, cy + half, null, group),
      jointAt(cx - half, cy + half, null, group),
    ];
    const edges = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ];
    const constraints = [];
    for (const [i, j] of edges) constraints.push(physics.addConstraint(pts[i], pts[j], { kind: KIND_BLOCK_EDGE, group }));
    constraints.push(physics.addConstraint(pts[0], pts[2], { kind: KIND_BLOCK_DIAG, group }));
    constraints.push(physics.addConstraint(pts[1], pts[3], { kind: KIND_BLOCK_DIAG, group }));
    return { part: TOOL_BLOCK, constraint: constraints[0], points: pts, constraints };
  }

  /** A motorised wheel: one heavy point that drives when it touches a surface. */
  function addWheel(x, y, group) {
    const at = snapFree(x, y);
    const w = physics.addParticle(at.x, at.y, {
      radius: WHEEL_RADIUS,
      mass: wheelMass(),
      wheel: true,
      drive: 1,
      group,
    });
    return { part: TOOL_WHEEL, constraint: null, points: [w] };
  }

  /** A rope: a chain of small joints, pulled taut only when stretched. */
  function addRope(x1, y1, x2, y2, group) {
    const a = jointAt(x1, y1, null, group);
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < 20 || length > 320) return null;
    const links = Math.max(2, Math.round(length / 26));
    const points = [a];
    let prev = a;
    const constraints = [];
    for (let i = 1; i <= links; i += 1) {
      const t = i / links;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      let p;
      if (i === links) {
        // The far end may snap to an anchor or a joint, but never to one of this rope's
        // own links: that would make a zero-length constraint and a NaN strain.
        p = jointAt(x2, y2, new Set(points), group);
        if (p === a) return null;
      } else {
        p = physics.addParticle(px, py, { radius: 3, mass: 0.3, group });
      }
      constraints.push(physics.addConstraint(prev, p, { kind: KIND_ROPE, group }));
      points.push(p);
      prev = p;
    }
    return { part: TOOL_ROPE, constraint: constraints[0], points, constraints };
  }

  /** A heavy ball, free to roll and smash. */
  function addBall(x, y, group) {
    const at = snapFree(x, y);
    const b = physics.addParticle(at.x, at.y, {
      radius: BALL_RADIUS,
      mass: ballMass(),
      ball: true,
      group,
    });
    return { part: TOOL_BALL, constraint: null, points: [b] };
  }

  /** A motorised cart: a wooden chassis beam on two driven wheels. */
  function addCart(x, groundY, group) {
    // The chassis rides 20 px above the wheel centres: any lower and its front joint
    // catches the face of a ramp the wheels are climbing and is shoved underneath it.
    const chassisY = groundY - WHEEL_RADIUS - 20;
    const left = physics.addParticle(x - 34, chassisY, { radius: JOINT_RADIUS, mass: 0.8, group });
    const right = physics.addParticle(x + 34, chassisY, { radius: JOINT_RADIUS, mass: 0.8, group });
    const wheelL = physics.addParticle(x - 24, groundY - WHEEL_RADIUS, {
      radius: WHEEL_RADIUS,
      mass: wheelMass(),
      wheel: true,
      drive: 1,
      group,
    });
    const wheelR = physics.addParticle(x + 24, groundY - WHEEL_RADIUS, {
      radius: WHEEL_RADIUS,
      mass: wheelMass(),
      wheel: true,
      drive: 1,
      group,
    });
    // The chassis never collides: its own wheels sit inside its collision zone (the beam
    // is 12 px above the wheel centres, closer than wheel radius plus beam thickness),
    // so a colliding chassis would shove its own wheels down through the floor.
    const chassis = physics.addConstraint(left, right, {
      kind: KIND_BEAM,
      group,
      collide: false,
      breakStrain: Infinity,
      breakLoad: Infinity,
      fatigueLoad: Infinity,
    });
    const axleL = physics.addConstraint(left, wheelL, {
      kind: KIND_AXLE,
      group,
      stiff: 1,
      breakStrain: Infinity,
      breakLoad: Infinity,
      fatigueLoad: Infinity,
    });
    const axleR = physics.addConstraint(right, wheelR, {
      kind: KIND_AXLE,
      group,
      stiff: 1,
      breakStrain: Infinity,
      breakLoad: Infinity,
      fatigueLoad: Infinity,
    });
    const brace = physics.addConstraint(left, wheelR, {
      kind: KIND_AXLE,
      group,
      stiff: 0.6,
      breakStrain: Infinity,
      breakLoad: Infinity,
      fatigueLoad: Infinity,
    });
    return {
      part: 'cart',
      points: [left, right, wheelL, wheelR],
      constraints: [chassis, axleL, axleR, brace],
      chassis: [left, right],
      wheels: [wheelL, wheelR],
    };
  }

  return { nearestJoint, jointAt, addBeam, addBlock, addWheel, addRope, addBall, addCart };
}
