// The screenshot scenes behind ?shot=cover|collapse|tower|vehicle. Each one builds with the
// same place() calls a player makes, then plays the real rules forward for a fixed number of
// steps, so the frame is what a short game really looks like and the same seed always gives
// the same frame. The renderer draws the HUD and toolbar over every scene.
import { FIELD, STEP } from './config.js';
import { SCREEN_PLAY } from './render.js';

/** Seconds each scene plays forward before the frame is taken. */
const COVER_SECONDS = 1.2;
const COLLAPSE_SECONDS = 2.3;
const TOWER_SECONDS = 0.55;
const VEHICLE_SECONDS = 2.25;

/** A Warren truss across the gap: bottom chord, top chord and diagonals, 15 beams. */
export function buildTruss(world) {
  const bottom = [420, 530, 640, 750, 860];
  const top = [475, 585, 695, 805];
  const ground = FIELD.groundY;
  const chord = ground - 64;
  for (let i = 0; i < bottom.length - 1; i += 1) {
    world.place('beam', bottom[i], ground, bottom[i + 1], ground);
  }
  for (let i = 0; i < top.length - 1; i += 1) {
    world.place('beam', top[i], chord, top[i + 1], chord, false, { collide: false });
  }
  for (let i = 0; i < top.length; i += 1) {
    world.place('beam', bottom[i], ground, top[i], chord, false, { collide: false });
    world.place('beam', top[i], chord, bottom[i + 1], ground, false, { collide: false });
  }
}

/** A single chord with no truss: it cannot hold the cart and the dropped balls. */
export function buildWeakBridge(world) {
  const ground = FIELD.groundY;
  const span = [420, 530, 640, 750, 860];
  for (let i = 0; i < span.length - 1; i += 1) {
    world.place('beam', span[i], ground, span[i + 1], ground);
  }
  // Balls dropped mid-span, where a single chord bends the most.
  for (const [x, y] of [[475, 440], [585, 400], [640, 380], [695, 440], [805, 440]]) {
    world.place('ball', x, y, x, y);
  }
}

/** Two steel columns with a beam truss above them, reaching for the height line. The
 * truss posts stand on the columns' outer corners, so the frame is anchored to the blocks
 * instead of sliding on top of them. */
export function buildTower(world) {
  const ground = FIELD.groundY;
  for (let row = 0; row < 4; row += 1) {
    const cy = ground - 26 - row * 52;
    world.place('block', 614, cy, 614, cy);
    world.place('block', 666, cy, 666, cy);
  }
  const baseY = ground - 4 * 52;
  for (const x of [588, 692]) {
    world.place('beam', x, baseY, x, baseY - 120);
  }
  world.place('beam', 588, baseY - 120, 692, baseY - 120);
  world.place('beam', 588, baseY, 692, baseY - 120);
  world.place('beam', 692, baseY, 588, baseY - 120);
  for (const x of [588, 692]) {
    world.place('beam', x, baseY - 120, x, baseY - 240);
  }
  world.place('beam', 588, baseY - 240, 692, baseY - 240);
  world.place('beam', 588, baseY - 120, 692, baseY - 240);
  world.place('beam', 692, baseY - 120, 588, baseY - 240);
  // A ball dropped beside the tower, caught mid-flight.
  world.place('ball', 900, 200, 900, 200);
}

function runSteps(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP);
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score
 * to show. Any other name stages the cover.
 */
export function stageShot(name, world) {
  if (name === 'collapse') {
    world.reset(0);
    buildWeakBridge(world);
    world.state.running = true;
    runSteps(world, COLLAPSE_SECONDS);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'tower') {
    world.reset(1);
    buildTower(world);
    world.state.running = true;
    runSteps(world, TOWER_SECONDS);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'vehicle') {
    world.reset(2);
    // A cart at the foot of the ramp drives up it and launches off the top.
    world.parts.addCart(210, FIELD.groundY, 2);
    world.state.running = true;
    runSteps(world, VEHICLE_SECONDS);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  world.reset(0);
  buildTruss(world);
  world.state.running = true;
  runSteps(world, COVER_SECONDS);
  return { screen: SCREEN_PLAY, best: world.state.score };
}
