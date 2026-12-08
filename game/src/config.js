// Every tuning number, colour and team name in one place. The pitch is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts 90 seconds of play; the first team to 3 goals ends it early. */
export const MATCH_SECONDS = 90;
export const WIN_GOALS = 3;

/** The pitch rectangle inside the 1280x720 field; stands and boards fill the margin. */
export const PITCH = { x: 96, y: 84, w: 1088, h: 552 };
export const GOAL = { half: 78, depth: 30 };

/** Two original clubs. Foxes (red) attack right, Gulls (blue) attack left. */
export const TEAMS = [
  { name: 'Ember Foxes', short: 'FOX', shirt: '#e2483d', trim: '#ffd23e', shorts: '#7a1f18', keeper: '#f2b705' },
  { name: 'Harbor Gulls', short: 'GUL', shirt: '#2b6fd6', trim: '#ffffff', shorts: '#0d2b52', keeper: '#37c978' },
];

/** 5-a-side: one keeper, two defenders, one midfielder, one striker per team. */
export const FORMATION = [
  { x: 0.05, y: 0.5, role: 'GK' },
  { x: 0.24, y: 0.26, role: 'DF' },
  { x: 0.24, y: 0.74, role: 'DF' },
  { x: 0.46, y: 0.5, role: 'MF' },
  { x: 0.63, y: 0.5, role: 'FW' },
];

export const PLAYER = {
  radius: 13,
  speed: 235,
  sprintSpeed: 335,
  accel: 1900,
  /** Stamina: sprint drains it, standing still refills it, passes and shots cost a little. */
  maxStamina: 100,
  sprintDrain: 26,
  regen: 15,
  idleRegen: 26,
  passCost: 6,
  shootCost: 10,
  /** Below this stamina a player runs at tiredSpeed of full pace. */
  tiredBelow: 25,
  tiredSpeed: 0.62,
  /** An opponent this close to the carrier, for this long, wins the ball. Must clear the
      24 px player-separation distance, or a tackle could never happen. */
  tackleRange: 30,
  tackleTime: 0.32,
};

export const BALL = {
  radius: 8,
  /** Rolling friction, per second, and the drag on a ball in the air. */
  friction: 0.9,
  airDrag: 0.25,
  gravity: 950,
  passSpeed: 580,
  passLift: 190,
  shotMin: 430,
  shotMax: 1020,
  shotLift: 300,
  /** A pass is caught when the ball is this close to its target and slow enough. */
  catchRadius: 26,
  catchSpeed: 640,
};

export const PALETTE = {
  backdrop: '#0d1a12',
  stand: '#12291b',
  standEdge: '#1d3a28',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: '#eef6ee',
  goalFrame: '#f4f6f4',
  goalNet: '#d7e2d7',
  ball: '#f8f8f2',
  ballShadow: 'rgba(0,0,0,0.35)',
  scoreboard: '#101820',
  scoreboardEdge: '#ffd23e',
  text: '#f2f5f0',
  muted: '#aebfb2',
  accent: '#ffd23e',
  panel: 'rgba(10, 18, 13, 0.92)',
  confetti: ['#ffd23e', '#e2483d', '#2b6fd6', '#ffffff', '#37c978'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
