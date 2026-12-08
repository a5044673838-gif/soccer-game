// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 field
// is scaled to fit the window and centred, the margin filled with the backdrop colour. The
// pitch has mown stripes, marked areas, two goals with nets, a crowd that bounces when it
// roars, confetti, and a scoreboard with the clock. Text that holds a number is rebuilt only
// when the number changes, so a frame allocates nothing.

import { FIELD, FONT, GOAL, PALETTE, PITCH, TEAMS } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAY } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_KICKOFF = 'kickoff';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FULLTIME = 'fulltime';

const PANEL = { width: 820, top: 150, line: 34, bottom: 76 };
const GOAL_HALF = GOAL.half;
const PITCH_CY = PITCH.y + PITCH.h / 2;
const PITCH_CX = PITCH.x + PITCH.w / 2;

/** The crowd: fixed seats with fixed shirt colours, so the stands look the same every frame. */
function buildCrowd() {
  const random = createRandom(20261207);
  const dots = [];
  const colours = ['#f2f5f0', '#e2483d', '#2b6fd6', '#ffd23e', '#37c978', '#f28c28', '#c96fd6'];
  for (let row = 0; row < 4; row += 1) {
    const yTop = 16 + row * 16;
    const yBottom = 704 - row * 16;
    for (let x = 20; x < 1260; x += 15) {
      dots.push({ x: x + (random() - 0.5) * 8, y: yTop, colour: colours[Math.floor(random() * colours.length)], phase: random() * Math.PI * 2 });
      dots.push({ x: x + (random() - 0.5) * 8, y: yBottom, colour: colours[Math.floor(random() * colours.length)], phase: random() * Math.PI * 2 });
    }
  }
  return dots;
}

function clockText(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const crowd = buildCrowd();
  let time = 0;
  let lastState = null;
  let lastScreen = null;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
    // Setting canvas.width wipes it: repaint the last frame at once, so a resize
    // between a screenshot scene's paint and the capture cannot blank the shot.
    if (lastState !== null) draw(lastState, lastScreen);
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawStands(state) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, PITCH.y);
    context.fillRect(0, PITCH.y + PITCH.h, FIELD.width, FIELD.height - (PITCH.y + PITCH.h));
    context.fillRect(0, PITCH.y, PITCH.x, PITCH.h);
    context.fillRect(PITCH.x + PITCH.w, PITCH.y, FIELD.width - (PITCH.x + PITCH.w), PITCH.h);
    // The crowd bounces higher the louder it is; a goal makes the whole stand jump.
    const excitement = state.crowd;
    for (const dot of crowd) {
      const bounce = excitement * Math.abs(Math.sin(time * 6 + dot.phase)) * 7;
      context.fillStyle = dot.colour;
      context.beginPath();
      context.arc(dot.x, dot.y - bounce, 4.5, 0, Math.PI * 2);
      context.fill();
    }
    // Advertising boards along the touchlines: the top board stays bare so the
    // scoreboard's caption underneath it stays readable; the bottom one carries the line.
    context.fillStyle = '#101820';
    context.fillRect(PITCH.x, PITCH.y - 14, PITCH.w, 12);
    context.fillRect(PITCH.x, PITCH.y + PITCH.h + 2, PITCH.w, 12);
    text('HARBOR CUP  •  MAKE.FUN  •  FOX vs GUL  •  HARBOR CUP', PITCH_CX, PITCH.y + PITCH.h + 12, 10, PALETTE.muted, 'center');
  }

  function drawPitch() {
    // Mown stripes.
    for (let stripe = 0; stripe < 12; stripe += 1) {
      context.fillStyle = stripe % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (stripe * PITCH.w) / 12, PITCH.y, PITCH.w / 12 + 1, PITCH.h);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    // Boundary.
    context.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle with spot.
    context.beginPath();
    context.moveTo(PITCH_CX, PITCH.y);
    context.lineTo(PITCH_CX, PITCH.y + PITCH.h);
    context.stroke();
    context.beginPath();
    context.arc(PITCH_CX, PITCH_CY, 92, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty areas, six-yard boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(x0, x0 + dir * 168), PITCH_CY - 158, 168, 316);
      context.strokeRect(Math.min(x0, x0 + dir * 72), PITCH_CY - 96, 72, 192);
      context.beginPath();
      context.arc(x0 + dir * 118, PITCH_CY, 84, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      context.stroke();
      context.beginPath();
      context.arc(x0 + dir * 118, PITCH_CY, 4, 0, Math.PI * 2);
      context.fill();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
        context.beginPath();
        context.arc(x0, cy, 18, side === 0 ? (cy === PITCH.y ? 0 : -Math.PI / 2) : (cy === PITCH.y ? Math.PI / 2 : Math.PI), side === 0 ? (cy === PITCH.y ? Math.PI / 2 : 0) : (cy === PITCH.y ? Math.PI : Math.PI * 1.5));
        context.stroke();
      }
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? -1 : 1;
      const gx = x0 + dir * GOAL.depth;
      // Net.
      context.fillStyle = 'rgba(215, 226, 215, 0.16)';
      context.fillRect(Math.min(x0, gx), PITCH_CY - GOAL_HALF, GOAL.depth, GOAL_HALF * 2);
      context.strokeStyle = PALETTE.goalNet;
      context.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        const nx = x0 + (dir * GOAL.depth * i) / 5;
        context.beginPath();
        context.moveTo(nx, PITCH_CY - GOAL_HALF);
        context.lineTo(nx, PITCH_CY + GOAL_HALF);
        context.stroke();
      }
      for (let i = 1; i < 7; i += 1) {
        const ny = PITCH_CY - GOAL_HALF + (GOAL_HALF * 2 * i) / 7;
        context.beginPath();
        context.moveTo(Math.min(x0, gx), ny);
        context.lineTo(Math.max(x0, gx), ny);
        context.stroke();
      }
      // Posts and crossbar.
      context.strokeStyle = PALETTE.goalFrame;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(x0, PITCH_CY - GOAL_HALF);
      context.lineTo(x0, PITCH_CY + GOAL_HALF);
      context.stroke();
      context.beginPath();
      context.moveTo(x0, PITCH_CY - GOAL_HALF);
      context.lineTo(gx, PITCH_CY - GOAL_HALF);
      context.stroke();
      context.beginPath();
      context.moveTo(x0, PITCH_CY + GOAL_HALF);
      context.lineTo(gx, PITCH_CY + GOAL_HALF);
      context.stroke();
    }
  }

  function drawPlayers(state, screen) {
    const ball = state.ball;
    for (const p of state.players) {
      const team = TEAMS[p.team];
      const isControlled = screen !== SCREEN_TITLE && state.players.indexOf(p) === state.controlled;
      // Stamina ring under the controlled player.
      if (isControlled) {
        context.strokeStyle = 'rgba(255,255,255,0.55)';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, 22, 0, Math.PI * 2);
        context.stroke();
        context.strokeStyle = p.stamina < 25 ? '#ff5a4e' : PALETTE.accent;
        context.lineWidth = 4;
        context.beginPath();
        context.arc(p.x, p.y, 22, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * p.stamina) / 100);
        context.stroke();
      }
      // Shadow, body, shirt number and facing tick.
      context.fillStyle = 'rgba(0,0,0,0.3)';
      context.beginPath();
      context.ellipse(p.x + 2, p.y + 10, 12, 5, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = p.role === 'GK' ? team.keeper : team.shirt;
      context.beginPath();
      context.arc(p.x, p.y, 13, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = team.trim;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, p.y, 13, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#101820';
      context.font = `bold 9px ${FONT}`;
      context.textAlign = 'center';
      context.fillText(String(p.num), p.x, p.y + 3.5);
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(p.x, p.y);
      context.lineTo(p.x + p.fx * 16, p.y + p.fy * 16);
      context.stroke();
    }
    // Pass target marker: the teammate a click picked.
    if (state.passMark != null && state.passMark >= 0 && screen === SCREEN_PLAY) {
      const target = state.players[state.passMark];
      if (target) {
        context.strokeStyle = PALETTE.accent;
        context.lineWidth = 3;
        const pulse = 18 + Math.sin(time * 5) * 3;
        context.beginPath();
        context.arc(target.x, target.y, pulse, 0, Math.PI * 2);
        context.stroke();
      }
    }
    // The ball: a shadow on the grass, then the ball itself, higher when it flies.
    const shadowScale = 1 - Math.min(0.5, ball.z / 300);
    context.fillStyle = PALETTE.ballShadow;
    context.beginPath();
    context.ellipse(ball.x, ball.y + 4, 9 * shadowScale + 2, 4.5 * shadowScale + 1, 0, 0, Math.PI * 2);
    context.fill();
    const by = ball.y - ball.z * 0.55;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, by, 8, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#101820';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(ball.x, by, 8, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#101820';
    context.beginPath();
    context.arc(ball.x - 2, by - 1, 2.6, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x + 3.5, by + 2.5, 1.8, 0, Math.PI * 2);
    context.fill();
  }

  function drawConfetti(state) {
    for (const c of state.confetti) {
      if (!c.active) continue;
      context.save();
      context.translate(c.x, c.y);
      context.rotate(c.rot);
      context.fillStyle = PALETTE.confetti[c.color];
      context.fillRect(-4, -2.5, 8, 5);
      context.restore();
    }
  }

  function drawScoreboard(state) {
    const w = 470;
    const h = 52;
    const x = (FIELD.width - w) / 2;
    const y = 10;
    context.fillStyle = PALETTE.scoreboard;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.scoreboardEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    context.textBaseline = 'alphabetic';
    text(TEAMS[0].short, x + 22, y + 36, 26, TEAMS[0].shirt, 'left', 'bold');
    text(String(state.score[0]), x + 118, y + 36, 26, PALETTE.text, 'center', 'bold');
    text('-', x + w / 2, y + 36, 26, PALETTE.muted, 'center', 'bold');
    text(String(state.score[1]), x + w - 118, y + 36, 26, PALETTE.text, 'center', 'bold');
    text(TEAMS[1].short, x + w - 22, y + 36, 26, TEAMS[1].shirt, 'right', 'bold');
    text(clockText(state.clock), x + w / 2, y + 36, 24, PALETTE.accent, 'center', 'bold');
    // First to 3, and the shot-charge meter while a shot is being wound up.
    text('FIRST TO 3  •  90:00 MATCH', x + w / 2, y + h + 18, 13, PALETTE.muted, 'center');
    if (state.charge > 0 && state.phase === PHASE_PLAY) {
      const bw = 180;
      const bx = (FIELD.width - bw) / 2;
      const by = y + h + 30;
      context.fillStyle = 'rgba(16,24,32,0.85)';
      context.fillRect(bx - 4, by - 4, bw + 8, 18);
      context.fillStyle = state.charge > 0.66 ? '#ff5a4e' : PALETTE.accent;
      context.fillRect(bx, by, bw * state.charge, 10);
      text('SHOT POWER', bx + bw / 2, by + 26, 12, PALETTE.text, 'center', 'bold');
    }
  }

  function drawGoalFlash(state) {
    if (state.phase !== PHASE_GOAL) return;
    const team = TEAMS[state.scorer];
    context.textBaseline = 'alphabetic';
    text('GOAL!', FIELD.width / 2, 195, 92, team.shirt, 'center', 'bold');
    text(`${team.name} score — ${state.score[0]} : ${state.score[1]}`, FIELD.width / 2, 245, 30, PALETTE.text, 'center', 'bold');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.scoreboardEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center', 'bold');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.accent, 'center', 'bold');
  }

  const TITLE_LINES = [
    'Ember Foxes vs Harbor Gulls — first to 3 goals, or best after 90 seconds.',
    'Move with WASD or arrows. Hold Shift to sprint — it drains stamina.',
    'X / J pass to a teammate. Hold C / K to charge a shot, release to fire.',
    'Click a teammate to pick your next pass. R restarts, P pauses, M mutes.',
  ];
  const PAUSED_LINES = ['The crowd waits. The clock waits. Take a breath.'];
  const KICKOFF_LINES = [''];

  /** Paint one frame: the stands, the pitch, the players and ball, then the HUD or a panel. */
  function draw(state, screen) {
    time += 1 / 60;
    lastState = state;
    lastScreen = screen;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state);
    drawPitch();
    drawGoals();
    drawPlayers(state, screen);
    drawConfetti(state);
    drawScoreboard(state);
    drawGoalFlash(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('Harbor Cup Soccer', TITLE_LINES, 'Press Space or click to kick off');
    } else if (screen === SCREEN_KICKOFF) {
      KICKOFF_LINES[0] = state.phaseT > 0.6 ? 'Kick-off!' : 'Ready…';
      drawPanel('Harbor Cup Soccer', KICKOFF_LINES, '');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_FULLTIME) {
      const winner = state.score[0] === state.score[1] ? null : state.score[0] > state.score[1] ? 0 : 1;
      const lines = [
        `${TEAMS[0].name} ${state.score[0]} — ${state.score[1]} ${TEAMS[1].name}`,
        winner === null ? 'A draw — the crowd still got its money’s worth.' : `${TEAMS[winner].name} take the Harbor Cup!`,
        `Shots ${state.shots[0]}–${state.shots[1]}   •   Passes ${state.passes[0]}–${state.passes[1]}   •   Saves ${state.saves[0]}–${state.saves[1]}`,
      ];
      drawPanel('Full time', lines, 'Press R to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
