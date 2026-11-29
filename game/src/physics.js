// The verlet physics engine: points, distance constraints that can snap, and collisions
// against static segments and against the beams and blocks themselves. No drawing and no
// browser in here; world.js owns the rules, this file only moves points around.
import {
  BALL_RADIUS,
  BEAM_BREAK_LOAD,
  BEAM_BREAK_STRAIN,
  BEAM_FATIGUE_LIMIT,
  BEAM_FATIGUE_LOAD,
  BEAM_HALF_THICK,
  BLOCK_BREAK_LOAD,
  BLOCK_BREAK_STRAIN,
  BLOCK_FATIGUE_LIMIT,
  BLOCK_FATIGUE_LOAD,
  BLOCK_HALF_THICK,
  DAMPING,
  FRICTION,
  GRAVITY,
  JOINT_RADIUS,
  RESTITUTION,
  ROPE_BREAK_STRAIN,
  SOLVER_PASSES,
  WHEEL_DRIVE,
  WHEEL_RADIUS,
} from './config.js';

export const KIND_BEAM = 'beam';
export const KIND_BLOCK_EDGE = 'block';
export const KIND_BLOCK_DIAG = 'diag';
export const KIND_ROPE = 'rope';
export const KIND_AXLE = 'axle';

export function createPhysics() {
  const particles = [];
  const constraints = [];
  const segments = [];
  let nextParticleId = 1;
  let nextConstraintId = 1;

  /** A point mass. `fixed` never moves; `drive` is -1/0/1 for a motorised wheel. */
  function addParticle(x, y, options = {}) {
    const p = {
      id: nextParticleId,
      x,
      y,
      px: x,
      py: y,
      invMass: options.fixed ? 0 : 1 / (options.mass ?? 1),
      radius: options.radius ?? JOINT_RADIUS,
      fixed: Boolean(options.fixed),
      drive: options.drive ?? 0,
      wheel: Boolean(options.wheel),
      ball: Boolean(options.ball),
      contact: false,
      spin: 0,
      group: options.group ?? 0,
    };
    nextParticleId += 1;
    particles.push(p);
    return p;
  }

  /** A distance constraint. Ropes only pull (never push); others push and pull. */
  function addConstraint(a, b, options = {}) {
    const kind = options.kind ?? KIND_BEAM;
    const rest = options.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
    const c = {
      id: nextConstraintId,
      a,
      b,
      rest,
      stiff: options.stiff ?? 0.9,
      kind,
      breakStrain:
        options.breakStrain ??
        (kind === KIND_ROPE ? ROPE_BREAK_STRAIN : kind === KIND_BLOCK_EDGE || kind === KIND_BLOCK_DIAG ? BLOCK_BREAK_STRAIN : BEAM_BREAK_STRAIN),
      // How much solver correction, in px per step, the constraint takes before it snaps.
      // Strain alone barely moves under a load (a stiff beam sags a percent or two), while
      // the correction the solver must apply each step grows with the load it carries.
      breakLoad:
        options.breakLoad ??
        (kind === KIND_BEAM ? BEAM_BREAK_LOAD : kind === KIND_BLOCK_EDGE || kind === KIND_BLOCK_DIAG ? BLOCK_BREAK_LOAD : Infinity),
      // Fatigue: a beam carrying a heavy load every step wears out and snaps, while a
      // brief spike (a landing, a jolt) is forgiven. This is what makes an overloaded
      // single chord fail where a truss holding the same cart holds.
      fatigueLoad:
        options.fatigueLoad ??
        (kind === KIND_BEAM ? BEAM_FATIGUE_LOAD : kind === KIND_BLOCK_EDGE || kind === KIND_BLOCK_DIAG ? BLOCK_FATIGUE_LOAD : Infinity),
      fatigueLimit:
        options.fatigueLimit ??
        (kind === KIND_BEAM ? BEAM_FATIGUE_LIMIT : kind === KIND_BLOCK_EDGE || kind === KIND_BLOCK_DIAG ? BLOCK_FATIGUE_LIMIT : Infinity),
      fatigue: 0,
      dead: false,
      strain: 0,
      load: 0,
      group: options.group ?? 0,
      collide: options.collide ?? (kind === KIND_BEAM || kind === KIND_BLOCK_EDGE),
      halfThick: kind === KIND_BEAM ? BEAM_HALF_THICK : BLOCK_HALF_THICK,
    };
    nextConstraintId += 1;
    constraints.push(c);
    return c;
  }

  /** A static line segment the world collides with (ground, cliff wall, ramp). */
  function addSegment(x1, y1, x2, y2) {
    const s = { x1, y1, x2, y2 };
    segments.push(s);
    return s;
  }

  function removeParticle(p) {
    for (const c of constraints) if (!c.dead && (c.a === p || c.b === p)) c.dead = true;
    const index = particles.indexOf(p);
    if (index !== -1) particles.splice(index, 1);
  }

  function removeConstraint(c) {
    c.dead = true;
  }

  function integrate(dt) {
    const g = GRAVITY * dt * dt;
    const driveStep = WHEEL_DRIVE * dt * dt;
    for (const p of particles) {
      const wasContact = p.contact;
      p.contact = false;
      if (p.fixed) {
        p.px = p.x;
        p.py = p.y;
        continue;
      }
      const vx = (p.x - p.px) * DAMPING;
      const vy = (p.y - p.py) * DAMPING;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + g;
      if (p.drive !== 0 && wasContact) p.x += p.drive * driveStep;
      p.spin = vx;
    }
  }

  function solveConstraints() {
    for (const c of constraints) c.load = 0;
    for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
      for (const c of constraints) {
        if (c.dead) continue;
        const a = c.a;
        const b = c.b;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist === 0) continue;
        if (c.kind === KIND_ROPE && dist < c.rest) continue;
        const w = a.invMass + b.invMass;
        if (w === 0) continue;
        dx /= dist;
        dy /= dist;
        const corr = ((dist - c.rest) * c.stiff) / w;
        c.load += Math.abs(corr);
        const ox = dx * corr;
        const oy = dy * corr;
        a.x += ox * a.invMass;
        a.y += oy * a.invMass;
        b.x -= ox * b.invMass;
        b.y -= oy * b.invMass;
      }
    }
    // A constraint snaps when it is stretched past its limit, when one step's load passes
    // what the material takes, or when a heavy load wears it out over time.
    const broken = [];
    for (const c of constraints) {
      if (c.dead) continue;
      const dist = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y);
      const strain = c.rest === 0 ? 0 : Math.abs(dist - c.rest) / c.rest;
      c.strain = strain;
      if (c.fatigueLoad !== Infinity) c.fatigue += Math.max(0, c.load - c.fatigueLoad);
      if (
        (c.breakStrain !== Infinity && strain > c.breakStrain) ||
        (c.breakLoad !== Infinity && c.load > c.breakLoad) ||
        (c.fatigueLimit !== Infinity && c.fatigue > c.fatigueLimit)
      ) {
        c.dead = true;
        broken.push(c);
      }
    }
    return broken;
  }

  /** Push a point out of a segment and scrub its sliding velocity with friction. */
  function collidePointSegment(p, x1, y1, x2, y2, radius) {
    const ex = x2 - x1;
    const ey = y2 - y1;
    const len2 = ex * ex + ey * ey;
    let t = len2 === 0 ? 0 : ((p.x - x1) * ex + (p.y - y1) * ey) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + ex * t;
    const cy = y1 + ey * t;
    let dx = p.x - cx;
    let dy = p.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = radius + p.radius;
    if (dist >= minDist || dist === 0) return;
    dx /= dist;
    dy /= dist;
    const push = minDist - dist;
    p.x += dx * push;
    p.y += dy * push;
    // Kill the velocity into the surface, keep a damped slide along it.
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    const vn = vx * dx + vy * dy;
    if (vn < 0) {
      p.px += dx * vn * (1 + RESTITUTION);
      p.py += dy * vn * (1 + RESTITUTION);
    }
    const tx = -dy;
    const ty = dx;
    const vt = (p.x - p.px) * tx + (p.y - p.py) * ty;
    p.px += tx * vt * FRICTION;
    p.py += ty * vt * FRICTION;
    p.contact = true;
  }

  function collideSegments() {
    for (const p of particles) {
      if (p.fixed) continue;
      for (const s of segments) collidePointSegment(p, s.x1, s.y1, s.x2, s.y2, 0);
      for (const c of constraints) {
        if (!c.collide || c.dead) continue;
        // A beam never collides with its own joints.
        if (c.a === p || c.b === p) continue;
        collidePointSegment(p, c.a.x, c.a.y, c.b.x, c.b.y, c.halfThick);
      }
    }
  }

  function collideParticles() {
    // Pairs a live constraint already joins are held by that constraint; colliding them
    // too would fight it (a wheel overlapping its own chassis joint explodes).
    const joined = new Set();
    for (const c of constraints) {
      if (c.dead) continue;
      const lo = Math.min(c.a.id, c.b.id);
      const hi = Math.max(c.a.id, c.b.id);
      joined.add(`${lo}-${hi}`);
    }
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        const w = a.invMass + b.invMass;
        if (w === 0) continue;
        const lo = Math.min(a.id, b.id);
        const hi = Math.max(a.id, b.id);
        if (joined.has(`${lo}-${hi}`)) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius;
        if (dist >= minDist || dist === 0) continue;
        dx /= dist;
        dy /= dist;
        const push = (minDist - dist) / w;
        a.x -= dx * push * a.invMass;
        a.y -= dy * push * a.invMass;
        b.x += dx * push * b.invMass;
        b.y += dy * push * b.invMass;
        a.contact = true;
        b.contact = true;
      }
    }
  }

  /** One fixed step. Returns the constraints that snapped during it. */
  function step(dt) {
    integrate(dt);
    for (let pass = 0; pass < 2; pass += 1) {
      collideSegments();
      collideParticles();
    }
    const broken = solveConstraints();
    collideSegments();
    return broken;
  }

  return {
    particles,
    constraints,
    segments,
    addParticle,
    addConstraint,
    addSegment,
    removeParticle,
    removeConstraint,
    step,
  };
}

/** Wheel and ball helpers live here so both world.js and shots.js share them. */
export function wheelMass() {
  return 1.6;
}

export function ballMass() {
  return 2.2;
}

export { BALL_RADIUS, WHEEL_RADIUS };
