// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Materials are drawn with texture (wood grain, steel rivets, rock speckle) and a
// beam's colour warms toward red as its strain nears the snap point, so force is visible.
import { BALL_RADIUS, FIELD, FONT, JOINT_RADIUS, LEVELS, PALETTE, WHEEL_RADIUS } from './config.js';
import { TOOLBAR, TOOLBAR_BUTTONS } from './input.js';
import { TOOL_BALL, TOOL_BEAM, TOOL_BLOCK, TOOL_ERASER, TOOL_ROPE, TOOL_WHEEL, partCost } from './parts.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CLEARED = 'cleared';

const PANEL = { width: 620, top: 150, line: 32, bottom: 64 };
const CLOUDS = [
  { x: 120, y: 90, s: 1.2 },
  { x: 480, y: 60, s: 0.9 },
  { x: 1060, y: 80, s: 1.4 },
  { x: 240, y: 180, s: 0.7 },
  { x: 1150, y: 250, s: 0.9 },
  { x: 700, y: 250, s: 0.8 },
];
export const TITLE_CARDS = LEVELS.map((level, i) => ({
  levelIndex: i,
  x: 190 + i * 320,
  y: 330,
  width: 280,
  height: 150,
}));

const TOOL_LABELS = {
  [TOOL_BEAM]: 'Beam',
  [TOOL_BLOCK]: 'Block',
  [TOOL_WHEEL]: 'Wheel',
  [TOOL_ROPE]: 'Rope',
  [TOOL_BALL]: 'Ball',
  [TOOL_ERASER]: 'Erase',
};

function strainColor(ratio) {
  // Wood warms from its own colour toward red as the strain nears the snap point.
  const t = Math.max(0, Math.min(1, ratio));
  if (t < 0.55) return null;
  const a = ((t - 0.55) / 0.45) * 0.85;
  return `rgba(229,83,75,${a.toFixed(2)})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let skyGradient = null;
  const wheelAngles = new Map();
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    skyGradient = null;
  }

  function text(value, x, y, size, color, align = 'left', baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function line(x1, y1, x2, y2, width, color) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  }

  function drawSky() {
    if (!skyGradient) {
      skyGradient = context.createLinearGradient(0, 0, 0, FIELD.height);
      skyGradient.addColorStop(0, PALETTE.skyTop);
      skyGradient.addColorStop(1, PALETTE.skyBottom);
    }
    context.fillStyle = skyGradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.cloud;
    for (const cloud of CLOUDS) {
      context.beginPath();
      context.ellipse(cloud.x, cloud.y, 52 * cloud.s, 16 * cloud.s, 0, 0, Math.PI * 2);
      context.ellipse(cloud.x + 34 * cloud.s, cloud.y + 5, 38 * cloud.s, 13 * cloud.s, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawGround(state) {
    const level = state.level;
    context.fillStyle = PALETTE.ground;
    if (level.gap) {
      context.fillRect(0, FIELD.groundY, level.gap.left, FIELD.height - FIELD.groundY);
      context.fillRect(level.gap.right, FIELD.groundY, FIELD.width - level.gap.right, FIELD.height - FIELD.groundY);
      // Cliff faces: rock with speckle, and the pit water below.
      context.fillStyle = PALETTE.cliff;
      context.fillRect(0, FIELD.groundY, level.gap.left, 8);
      context.fillRect(level.gap.right, FIELD.groundY, FIELD.width - level.gap.right, 8);
      context.fillStyle = PALETTE.cliffDark;
      context.fillRect(level.gap.left - 26, FIELD.groundY, 26, FIELD.height - FIELD.groundY);
      context.fillRect(level.gap.right, FIELD.groundY, 26, FIELD.height - FIELD.groundY);
      context.fillStyle = PALETTE.pit;
      context.fillRect(level.gap.left, level.pitY, level.gap.right - level.gap.left, FIELD.height - level.pitY);
      context.fillStyle = 'rgba(255,255,255,0.25)';
      context.fillRect(level.gap.left, level.pitY, level.gap.right - level.gap.left, 3);
    } else {
      context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
      context.fillStyle = PALETTE.groundDark;
      context.fillRect(0, FIELD.groundY, FIELD.width, 6);
    }
    // Grass tufts along the ground line.
    context.strokeStyle = PALETTE.groundDark;
    context.lineWidth = 2;
    for (let x = 14; x < FIELD.width; x += 46) {
      if (level.gap && x > level.gap.left - 20 && x < level.gap.right + 20) continue;
      context.beginPath();
      context.moveTo(x, FIELD.groundY);
      context.lineTo(x - 4, FIELD.groundY - 8);
      context.moveTo(x + 6, FIELD.groundY);
      context.lineTo(x + 9, FIELD.groundY - 7);
      context.stroke();
    }
    if (level.ramp) {
      line(level.ramp.x1, level.ramp.y1, level.ramp.x2, level.ramp.y2, 10, PALETTE.cliff);
      line(level.ramp.x1, level.ramp.y1, level.ramp.x2, level.ramp.y2, 4, PALETTE.woodLight);
    }
    if (level.heightLineY !== undefined) {
      context.setLineDash([10, 8]);
      line(40, level.heightLineY, FIELD.width - 40, level.heightLineY, 3, PALETTE.danger);
      context.setLineDash([]);
      text('HEIGHT LINE', FIELD.width - 48, level.heightLineY - 10, 18, PALETTE.danger, 'right');
    }
    if (level.goalX !== undefined) {
      line(level.goalX, FIELD.groundY, level.goalX, FIELD.groundY - 92, 4, PALETTE.steelDark);
      context.fillStyle = PALETTE.flag;
      context.beginPath();
      context.moveTo(level.goalX, FIELD.groundY - 92);
      context.lineTo(level.goalX + 44, FIELD.groundY - 80);
      context.lineTo(level.goalX, FIELD.groundY - 68);
      context.closePath();
      context.fill();
      text('GOAL', level.goalX + 22, FIELD.groundY - 100, 16, PALETTE.text, 'center');
    }
  }

  function drawBeam(a, b, strainRatio, thick = 10) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) return;
    const nx = -dy / len;
    const ny = dx / len;
    const half = thick / 2;
    context.fillStyle = PALETTE.wood;
    context.beginPath();
    context.moveTo(a.x + nx * half, a.y + ny * half);
    context.lineTo(b.x + nx * half, b.y + ny * half);
    context.lineTo(b.x - nx * half, b.y - ny * half);
    context.lineTo(a.x - nx * half, a.y - ny * half);
    context.closePath();
    context.fill();
    // Grain along the beam.
    context.strokeStyle = PALETTE.woodDark;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(a.x + nx * half * 0.4, a.y + ny * half * 0.4);
    context.lineTo(b.x + nx * half * 0.4, b.y + ny * half * 0.4);
    context.stroke();
    const hot = strainColor(strainRatio);
    if (hot) {
      context.fillStyle = hot;
      context.beginPath();
      context.moveTo(a.x + nx * half, a.y + ny * half);
      context.lineTo(b.x + nx * half, b.y + ny * half);
      context.lineTo(b.x - nx * half, b.y - ny * half);
      context.lineTo(a.x - nx * half, a.y - ny * half);
      context.closePath();
      context.fill();
    }
  }

  function drawBlockQuad(points) {
    context.fillStyle = PALETTE.steel;
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i].x, points[i].y);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.steelDark;
    context.lineWidth = 3;
    context.stroke();
    // Rivets at the corners.
    context.fillStyle = PALETTE.steelLight;
    for (const p of points) {
      context.beginPath();
      context.arc(p.x, p.y, 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawWheel(p) {
    const angle = (wheelAngles.get(p.id) ?? 0) + p.spin / p.radius;
    wheelAngles.set(p.id, angle);
    context.fillStyle = PALETTE.wheel;
    context.beginPath();
    context.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.wheelHub;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(p.x, p.y, p.radius - 5, 0, Math.PI * 2);
    context.stroke();
    // Spokes, turning with the wheel's roll.
    for (let i = 0; i < 3; i += 1) {
      const a = angle + (i * Math.PI * 2) / 3;
      line(p.x, p.y, p.x + Math.cos(a) * (p.radius - 4), p.y + Math.sin(a) * (p.radius - 4), 3, PALETTE.wheelHub);
    }
    context.fillStyle = PALETTE.steelDark;
    context.beginPath();
    context.arc(p.x, p.y, 4, 0, Math.PI * 2);
    context.fill();
  }

  function drawBall(p) {
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.35)';
    context.beginPath();
    context.arc(p.x - p.radius * 0.3, p.y - p.radius * 0.35, p.radius * 0.35, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.ballDark;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    context.stroke();
  }

  function drawParts(state) {
    const physics = state.physics;
    const drawnConstraints = new Set();
    // Player blocks first, as filled steel quads.
    for (const built of state.built) {
      if (built.tool === 'block' && built.points.length === 4) drawBlockQuad(built.points);
    }
    for (const c of physics.constraints) {
      if (c.dead) continue;
      if (c.kind === 'beam') {
        const loadRatio = c.breakLoad === Infinity ? 0 : c.load / c.breakLoad;
        const fatigueRatio = c.fatigueLimit === Infinity ? 0 : c.fatigue / c.fatigueLimit;
        drawBeam(c.a, c.b, Math.max(c.strain / c.breakStrain, loadRatio, fatigueRatio));
        drawnConstraints.add(c.id);
      } else if (c.kind === 'rope') {
        line(c.a.x, c.a.y, c.b.x, c.b.y, 2, PALETTE.rope);
        drawnConstraints.add(c.id);
      } else if (c.kind === 'axle') {
        line(c.a.x, c.a.y, c.b.x, c.b.y, 3, PALETTE.joint);
        drawnConstraints.add(c.id);
      }
    }
    for (const p of physics.particles) {
      if (p.wheel) drawWheel(p);
      else if (p.ball) drawBall(p);
      else if (p.fixed && p.anchor) {
        context.fillStyle = PALETTE.anchor;
        context.beginPath();
        context.arc(p.x, p.y, 7, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = PALETTE.woodDark;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(p.x, p.y, 7, 0, Math.PI * 2);
        context.stroke();
        line(p.x - 4, p.y, p.x + 4, p.y, 2, PALETTE.woodDark);
        line(p.x, p.y - 4, p.x, p.y + 4, 2, PALETTE.woodDark);
      } else if (!p.fixed) {
        context.fillStyle = PALETTE.joint;
        context.beginPath();
        context.arc(p.x, p.y, JOINT_RADIUS, 0, Math.PI * 2);
        context.fill();
      }
    }
    // The cart's little flag so the goal run reads at a glance.
    if (state.cart) {
      const [a, b] = state.cart.chassis;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      line(mx, my, mx, my - 26, 2, PALETTE.joint);
      context.fillStyle = PALETTE.accent;
      context.beginPath();
      context.moveTo(mx, my - 26);
      context.lineTo(mx + 16, my - 21);
      context.lineTo(mx, my - 16);
      context.closePath();
      context.fill();
    }
  }

  function drawGhost(ui) {
    const ghost = ui.ghost;
    if (!ghost) return;
    context.setLineDash([8, 6]);
    if (ghost.tool === TOOL_BEAM) {
      drawBeam({ x: ghost.x1, y: ghost.y1 }, { x: ghost.x2, y: ghost.y2 }, 0);
    } else if (ghost.tool === TOOL_ROPE) {
      line(ghost.x1, ghost.y1, ghost.x2, ghost.y2, 2, PALETTE.rope);
    }
    context.setLineDash([]);
    context.strokeStyle = PALETTE.accent;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(ghost.x1, ghost.y1, 8, 0, Math.PI * 2);
    context.arc(ghost.x2, ghost.y2, 8, 0, Math.PI * 2);
    context.stroke();
  }

  function drawHud(state) {
    const level = state.level;
    const budget = Number.isFinite(level.budget) ? `${state.partsUsed}/${level.budget}` : `${state.partsUsed}/∞`;
    context.fillStyle = 'rgba(20,24,34,0.55)';
    context.fillRect(0, 0, FIELD.width, 46);
    text(`${level.name}  ·  ${level.goal}`, 16, 29, 19, PALETTE.text);
    text(`Score ${state.score}`, FIELD.width / 2, 29, 20, PALETTE.text, 'center');
    const mode = state.running ? '▶ RUNNING' : '❚❚ BUILD';
    text(`Parts ${budget}   ${Math.floor(state.elapsed)}s   Breaks ${state.breaks}   ${mode}`, FIELD.width - 16, 29, 19, state.running ? PALETTE.goal : PALETTE.accent, 'right');
    if (state.cleared) {
      context.fillStyle = 'rgba(88,196,114,0.92)';
      context.fillRect(FIELD.width / 2 - 190, 56, 380, 34);
      text(state.message, FIELD.width / 2, 79, 19, '#10240f', 'center');
    }
  }

  function drawToolbar(state, ui) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, TOOLBAR.y, FIELD.width, TOOLBAR.height);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, TOOLBAR.y, FIELD.width, 2);
    TOOLBAR_BUTTONS.forEach((button, i) => {
      const bx = TOOLBAR.x0 + i * (TOOLBAR.buttonWidth + TOOLBAR.gap);
      const by = TOOLBAR.y + 8;
      const bw = TOOLBAR.buttonWidth;
      const bh = TOOLBAR.height - 16;
      const isSelected = button.kind === 'tool' && button.tool === ui.selectedTool;
      const cost = button.kind === 'tool' ? partCost(button.tool) : 0;
      const affordable = button.kind !== 'tool' || cost <= ui.budgetLeft;
      context.fillStyle = isSelected ? '#3d4a63' : affordable ? '#2a3140' : '#232833';
      context.fillRect(bx, by, bw, bh);
      context.strokeStyle = isSelected ? PALETTE.accent : PALETTE.panelEdge;
      context.lineWidth = isSelected ? 3 : 1;
      context.strokeRect(bx, by, bw, bh);
      if (button.kind === 'tool') {
        const label = TOOL_LABELS[button.tool];
        const key = i + 1;
        text(`${label} ·${cost}`, bx + bw / 2, by + 24, 17, affordable ? PALETTE.text : PALETTE.muted, 'center');
        text(`[${key}]`, bx + bw / 2, by + 46, 13, PALETTE.muted, 'center');
      } else if (button.kind === 'run') {
        text(state.running ? '❚❚ Pause' : '▶ Run', bx + bw / 2, by + 24, 17, PALETTE.text, 'center');
        text('[Space]', bx + bw / 2, by + 46, 13, PALETTE.muted, 'center');
      } else if (button.kind === 'clear') {
        text('Clear', bx + bw / 2, by + 24, 17, PALETTE.text, 'center');
        text('[C]', bx + bw / 2, by + 46, 13, PALETTE.muted, 'center');
      } else {
        text('Reset', bx + bw / 2, by + 24, 17, PALETTE.text, 'center');
        text('[R]', bx + bw / 2, by + 46, 13, PALETTE.muted, 'center');
      }
    });
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.accent, 'center');
  }

  function drawTitle(state, best) {
    drawSky();
    drawGround(state);
    text('SPANWRIGHT', FIELD.width / 2, 150, 84, PALETTE.text, 'center');
    text('a physics sandbox — build it, run it, watch it hold or break', FIELD.width / 2, 196, 24, PALETTE.muted, 'center');
    for (const card of TITLE_CARDS) {
      const level = LEVELS[card.levelIndex];
      context.fillStyle = PALETTE.panel;
      context.fillRect(card.x, card.y, card.width, card.height);
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 2;
      context.strokeRect(card.x, card.y, card.width, card.height);
      text(`${card.levelIndex + 1}. ${level.name}`, card.x + 16, card.y + 40, 24, PALETTE.text);
      // The goal wraps to two lines so it stays inside the card.
      const words = level.goal.split(' ');
      const lines = [''];
      for (const word of words) {
        const trial = lines[lines.length - 1] === '' ? word : `${lines[lines.length - 1]} ${word}`;
        if (context.measureText(trial).width > card.width - 32 && lines[lines.length - 1] !== '') {
          lines.push(word);
        } else {
          lines[lines.length - 1] = trial;
        }
      }
      context.font = `15px ${FONT}`;
      lines.slice(0, 2).forEach((goalLine, i) => {
        text(goalLine, card.x + 16, card.y + 68 + i * 20, 15, PALETTE.muted);
      });
      text(Number.isFinite(level.budget) ? `Budget ${level.budget} parts` : 'No budget', card.x + 16, card.y + 116, 15, PALETTE.accent);
      text('Click to play', card.x + 16, card.y + 138, 15, PALETTE.muted);
    }
    text('Drag to draw beams and ropes · Click to place blocks, wheels and balls · Space runs the physics', FIELD.width / 2, 540, 19, PALETTE.muted, 'center');
    text('1–6 pick a tool · C clears your build · R restarts the level · P pauses', FIELD.width / 2, 572, 19, PALETTE.muted, 'center');
    if (best > 0) text(`Best score ${best}`, FIELD.width / 2, 620, 19, PALETTE.accent, 'center');
  }

  /** Paint one frame: the field, the HUD and toolbar, then a panel for the screen. */
  function draw(state, screen, best, ui) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#11141b';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawSky();
    drawGround(state);
    drawParts(state);
    drawGhost(ui);
    drawHud(state);
    drawToolbar(state, ui);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The physics waits for you.'], 'Press P or Space to resume');
    } else if (screen === SCREEN_CLEARED) {
      const lines = [
        state.message,
        `Score ${state.score}   ·   Parts ${state.partsUsed}   ·   ${state.clearTime.toFixed(1)}s`,
        'The yard is still yours: keep building, or move on.',
      ];
      drawPanel('Goal reached!', lines, 'Space: keep building · N: next level · R: replay');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
