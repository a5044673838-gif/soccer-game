// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between six screens: title, kickoff, play, goal, paused and
// full time. A click on a teammate picks the next pass target; a click toward the goal
// sets the height a shot aims at.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICKOFF, EVENT_PASS, EVENT_SAVE, EVENT_SHOOT, EVENT_TACKLE, PHASE_FULLTIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAY } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_KICKOFF, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const GOAL_X = 96 + 1088;
const GOAL_CY = 84 + 552 / 2;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world);
  // Paint synchronously, twice: a headless screenshot captures the page before any
  // requestAnimationFrame callback runs, so a shot that waits for rAF comes out blank.
  renderer.draw(world.state, scene.screen);
  renderer.draw(world.state, scene.screen);
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let wasShootDown = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_KICKOFF;
    announce('Kick-off. Ember Foxes against Harbor Gulls.');
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      audio.whistle(2);
      audio.cheer();
      const team = world.state.scorer === 0 ? 'Ember Foxes' : 'Harbor Gulls';
      announce(`Goal for ${team}. ${world.state.score[0]} ${world.state.score[1]}.`);
      screen = SCREEN_GOAL;
    } else if (events & EVENT_FULLTIME) {
      audio.whistle(3);
      announce(`Full time. ${world.state.score[0]} ${world.state.score[1]}.`);
      screen = SCREEN_FULLTIME;
    } else if (events & EVENT_KICKOFF) {
      screen = SCREEN_PLAY;
    }
    if (events & EVENT_SHOOT) audio.kick(Math.max(0.3, world.state.lastShotPower));
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_TACKLE) audio.pass();
  }

  /** A click picks a teammate to pass to, or a height to aim a shot at. */
  function handleClick(point) {
    if (!point || screen !== SCREEN_PLAY) return;
    const state = world.state;
    let best = null;
    let bestD = 130;
    for (let i = 0; i < state.players.length; i += 1) {
      const p = state.players[i];
      if (p.team !== 0) continue;
      const d = Math.hypot(p.x - point.x, p.y - point.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best !== null) {
      state.passMark = best;
      input.setPassTarget(best);
    } else if (point.x > GOAL_X - 320) {
      // A click near the goal sets the shot's height.
      state.aimY = Math.max(GOAL_CY - 70, Math.min(GOAL_CY + 70, point.y));
    }
  }

  function stepGame(actions) {
    const move = input.move();
    const shootDown = input.shootDown();
    const shootRelease = wasShootDown && !shootDown;
    wasShootDown = shootDown;
    const click = input.takeClick();
    if (click) handleClick(click);
    const passPressed = (actions & ACTION_PASS) !== 0;
    const ctl = {
      mx: move.x,
      my: move.y,
      sprint: input.sprint(),
      pass: passPressed,
      passTarget: passPressed ? input.takePassTarget() : null,
      shootDown,
      shootRelease,
      shootNow: null,
      aimY: world.state.aimY,
    };
    const events = world.step(STEP, ctl);
    handleEvents(events);
    // After a goal the teams reset for kick-off: show the kick-off panel, not the goal screen.
    if (world.state.phase === PHASE_KICKOFF && screen === SCREEN_GOAL) screen = SCREEN_KICKOFF;
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_KICKOFF || screen === SCREEN_PAUSED || screen === SCREEN_FULLTIME || screen === SCREEN_GOAL)) {
      startMatch();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME)) {
      startMatch();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // One-shot presses are taken once per frame and handed to both handlers, so a pass
    // pressed between frames is never eaten by the screen handler.
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE) {
      // The title screen plays itself behind the panel: the autopilot runs both sides.
      while (accumulator >= STEP) {
        const events = world.step(STEP, null);
        if (world.state.phase === PHASE_FULLTIME || world.state.phase === PHASE_GOAL) world.reset();
        void events;
        accumulator -= STEP;
      }
      renderer.draw(world.state, SCREEN_TITLE);
      return;
    }
    if (screen === SCREEN_PLAY || screen === SCREEN_KICKOFF || screen === SCREEN_GOAL) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_KICKOFF || screen === SCREEN_GOAL)) {
        stepGame(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Harbor Cup Soccer. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
