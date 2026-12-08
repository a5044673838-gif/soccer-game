// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by the world's own
// autopilot, so the frame is what a short game really looks like and the same seed always
// gives the same frame. The goal scene keeps simulating until a goal actually happens (with
// a staged fallback); the end scene plays a whole match to the final whistle.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_FULLTIME, EVENT_GOAL, PHASE_FULLTIME, PHASE_GOAL } from './world.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 120;
const END_LIMIT_SECONDS = 400;

function simulateUntil(world, seconds, stop) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(STEP, null);
    if (stop && stop(events, world.state)) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start) and
 * return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    simulateUntil(world, PLAY_SECONDS, null);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    // Play on until somebody scores; the celebration freeze is what the shot shows.
    const scored = simulateUntil(world, GOAL_LIMIT_SECONDS, (events) => (events & EVENT_GOAL) !== 0);
    if ((scored & EVENT_GOAL) === 0) {
      // Fallback: stage the moment directly — a striker's shot crossing the line, the
      // crowd already roaring and the confetti already in the air.
      world.reset();
      simulateUntil(world, 6, null);
      const striker = world.state.players[4];
      const ball = world.state.ball;
      ball.x = 1130;
      ball.y = 360;
      ball.vx = 520;
      ball.vy = 0;
      ball.z = 0;
      ball.vz = 0;
      ball.owner = -1;
      ball.target = -1;
      world.state.score[0] = 1;
      world.state.scorer = 0;
      world.state.crowd = 1;
      world.state.phase = PHASE_GOAL;
      world.state.phaseT = 2.2;
      // Run a few steps so the confetti spawns from the staged goal (seeded, so the
      // frame is the same every time this fallback runs).
      const random = createRandom(7);
      world.state.confetti.forEach((c) => {
        c.active = true;
        c.x = 1150 + (random() - 0.5) * 200;
        c.y = 330 - random() * 80;
        c.vx = (random() - 0.5) * 200;
        c.vy = -80 - random() * 160;
        c.color = Math.floor(random() * 5);
        c.rot = random() * 6;
        c.vr = 4;
      });
      void striker;
    }
    return { screen: SCREEN_GOAL };
  }
  // end: play the whole match to the final whistle.
  simulateUntil(world, END_LIMIT_SECONDS, (events, state) => (events & EVENT_FULLTIME) !== 0 || state.phase === PHASE_FULLTIME);
  if (world.state.phase !== PHASE_FULLTIME) {
    world.state.clock = 0;
    world.state.phase = PHASE_FULLTIME;
  }
  return { screen: SCREEN_FULLTIME };
}
