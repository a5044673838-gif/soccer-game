// The game's rules and state, with no drawing and no browser in it: two 5-a-side teams, the
// ball, passing with a flight arc, charged shots, stamina, pressing and tackles, goals, the
// 90-second clock and the first-to-3 finish. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react (sounds, announcements) without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.

import { BALL, FORMATION, GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS, WIN_GOALS } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_PASS = 4;
export const EVENT_SHOOT = 8;
export const EVENT_SAVE = 16;
export const EVENT_KICKOFF = 32;
export const EVENT_TACKLE = 64;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

const KICKOFF_WAIT = 1.4;
const GOAL_WAIT = 2.6;
const CY = PITCH.y + PITCH.h / 2;
const CX = PITCH.x + PITCH.w / 2;
const CROSSBAR = 95;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function formationSpot(team, index) {
  const spot = FORMATION[index];
  const x = PITCH.x + spot.x * PITCH.w;
  const y = PITCH.y + spot.y * PITCH.h;
  return team === 0 ? { x, y } : { x: PITCH.x + PITCH.w - (x - PITCH.x), y };
}

function goalX(team) {
  // The goal the team attacks: team 0 attacks right, team 1 attacks left.
  return team === 0 ? PITCH.x + PITCH.w : PITCH.x;
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < 5; index += 1) {
      const spot = formationSpot(team, index);
      players.push({
        team, index, role: FORMATION[index].role, num: index + 1,
        x: spot.x, y: spot.y, vx: 0, vy: 0, fx: team === 0 ? 1 : -1, fy: 0,
        stamina: PLAYER.maxStamina, tackleT: 0, homeX: spot.x, homeY: spot.y,
      });
    }
  }
  const ball = { x: CX, y: CY, vx: 0, vy: 0, z: 0, vz: 0, owner: -1, target: -1, shot: false, noCatch: -1, noCatchT: 0 };
  const confetti = [];
  for (let i = 0; i < 160; i += 1) {
    confetti.push({ x: 0, y: 0, vx: 0, vy: 0, color: 0, rot: 0, vr: 0, active: false });
  }
  const state = {
    players, ball, confetti,
    score: [0, 0], clock: MATCH_SECONDS, phase: PHASE_KICKOFF, phaseT: KICKOFF_WAIT,
    kickoffTeam: 0, scorer: -1, crowd: 0.25, charge: 0, controlled: 4, passMark: -1, aimY: null,
    lastShotPower: 0, aiCooldown: 0, possessionT: 0, possessionOwner: -1,
    shots: [0, 0], passes: [0, 0], saves: [0, 0],
  };

  function resetPositions(kickoffTeam) {
    for (const p of players) {
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0;
      p.vy = 0;
      p.fx = p.team === 0 ? 1 : -1;
      p.fy = 0;
      p.stamina = PLAYER.maxStamina;
      p.tackleT = 0;
    }
    // The kickoff striker stands over the ball at the centre spot.
    const striker = players[kickoffTeam * 5 + 4];
    striker.x = CX - (kickoffTeam === 0 ? 16 : -16);
    striker.y = CY;
    ball.x = CX;
    ball.y = CY;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.owner = kickoffTeam * 5 + 4;
    ball.target = -1;
    ball.shot = false;
    ball.noCatch = -1;
    ball.noCatchT = 0;
    state.controlled = ball.owner;
    state.charge = 0;
  }

  function reset() {
    state.score = [0, 0];
    state.clock = MATCH_SECONDS;
    state.scorer = -1;
    state.crowd = 0.25;
    state.aiCooldown = 0;
    state.passMark = -1;
    state.aimY = null;
    state.lastShotPower = 0;
    state.shots = [0, 0];
    state.passes = [0, 0];
    state.saves = [0, 0];
    for (const c of confetti) c.active = false;
    state.kickoffTeam = 0;
    resetPositions(0);
    state.phase = PHASE_KICKOFF;
    state.phaseT = KICKOFF_WAIT;
  }

  function spawnConfetti(x, y) {
    let spawned = 0;
    for (const c of confetti) {
      if (c.active) continue;
      c.active = true;
      c.x = x + (random() - 0.5) * 260;
      c.y = y - random() * 60;
      c.vx = (random() - 0.5) * 260;
      c.vy = -60 - random() * 180;
      c.color = Math.floor(random() * 5);
      c.rot = random() * Math.PI * 2;
      c.vr = (random() - 0.5) * 12;
      spawned += 1;
      if (spawned >= 130) break;
    }
  }

  function speedScale(p) {
    return p.stamina < PLAYER.tiredBelow ? PLAYER.tiredSpeed : 1;
  }

  function movePlayer(p, tx, ty, sprint, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const dist = Math.hypot(dx, dy);
    const top = (sprint ? PLAYER.sprintSpeed : PLAYER.speed) * speedScale(p);
    let wantX = 0;
    let wantY = 0;
    if (dist > 4) {
      wantX = (dx / dist) * top;
      wantY = (dy / dist) * top;
    }
    p.vx += clamp(wantX - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
    p.vy += clamp(wantY - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
    p.x = clamp(p.x + p.vx * dt, PITCH.x + 6, PITCH.x + PITCH.w - 6);
    p.y = clamp(p.y + p.vy * dt, PITCH.y + 6, PITCH.y + PITCH.h - 6);
    if (Math.hypot(p.vx, p.vy) > 20) {
      const len = Math.hypot(p.vx, p.vy);
      p.fx = p.vx / len;
      p.fy = p.vy / len;
    }
    if (sprint && dist > 4 && p.stamina > 0) {
      p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
    } else if (dist <= 4) {
      p.stamina = Math.min(PLAYER.maxStamina, p.stamina + PLAYER.idleRegen * dt);
    } else {
      p.stamina = Math.min(PLAYER.maxStamina, p.stamina + PLAYER.regen * dt);
    }
  }

  function ballSpeed() {
    return Math.hypot(ball.vx, ball.vy);
  }

  function nearestTo(team, x, y, excludeKeeper) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team) continue;
      if (excludeKeeper && p.role === 'GK') continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function pickPassTarget(from) {
    let best = null;
    let bestScore = -Infinity;
    const gx = goalX(from.team);
    for (const p of players) {
      if (p.team !== from.team || p === from) continue;
      const dx = p.x - from.x;
      const dy = p.y - from.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 30) continue;
      // Forward progress matters most; a little credit for being open and in range.
      const forward = ((p.x - from.x) / PITCH.w) * (from.team === 0 ? 1 : -1);
      const open = Math.min(1, nearestOpponentDist(p) / 220);
      const score = forward * 2.2 + open * 0.8 - dist / 1400 - (p.role === 'GK' ? 1.5 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  function nearestOpponentDist(p) {
    let best = Infinity;
    for (const q of players) {
      if (q.team === p.team) continue;
      best = Math.min(best, Math.hypot(q.x - p.x, q.y - p.y));
    }
    return best;
  }

  function doPass(from, targetIndex) {
    const target = targetIndex != null ? players[targetIndex] : pickPassTarget(from);
    if (!target) return false;
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const dist = Math.hypot(dx, dy);
    const speed = Math.min(BALL.passSpeed + dist * 0.55, 860);
    ball.vx = (dx / dist) * speed;
    ball.vy = (dy / dist) * speed;
    ball.z = 0;
    ball.vz = BALL.passLift;
    ball.owner = -1;
    ball.target = players.indexOf(target);
    ball.shot = false;
    // The passer cannot catch his own pass back the same instant it leaves his foot.
    ball.noCatch = players.indexOf(from);
    ball.noCatchT = 0.35;
    state.passMark = -1;
    from.stamina = Math.max(0, from.stamina - PLAYER.passCost);
    state.passes[from.team] += 1;
    return true;
  }

  function doShoot(from, power, aimY) {
    const gx = goalX(from.team);
    const ty = aimY != null ? aimY : CY + (from.fy > 0.25 ? 46 : from.fy < -0.25 ? -46 : (random() - 0.5) * 70);
    const dx = gx - from.x;
    const dy = ty - from.y;
    const dist = Math.hypot(dx, dy);
    const speed = BALL.shotMin + (BALL.shotMax - BALL.shotMin) * power;
    ball.vx = (dx / dist) * speed;
    ball.vy = (dy / dist) * speed;
    ball.z = 0;
    ball.vz = BALL.shotLift * power;
    ball.owner = -1;
    ball.target = -1;
    ball.shot = true;
    ball.noCatch = players.indexOf(from);
    ball.noCatchT = 0.35;
    state.lastShotPower = power;
    state.aimY = null;
    // A shot starts a short decision cooldown: no autopilot or AI shooter fires again
    // the instant the rebound comes back.
    state.aiCooldown = Math.max(state.aiCooldown, 0.9);
    from.stamina = Math.max(0, from.stamina - PLAYER.shootCost);
    state.shots[from.team] += 1;
    return true;
  }

  /** The AI team's decisions with the ball: shoot in range, pass when pressed. */
  function aiDecisions() {
    if (state.aiCooldown > 0) return 0;
    if (ball.owner < 0) return 0;
    const carrier = players[ball.owner];
    if (carrier.team !== 1) return 0;
    if (carrier.role === 'GK') {
      // A keeper who catches it distributes at once, never dribbles out.
      if (doPass(carrier, null)) {
        state.aiCooldown = 0.8;
        return EVENT_PASS;
      }
      return 0;
    }
    const gx = goalX(1);
    const distGoal = Math.hypot(gx - carrier.x, CY - carrier.y);
    if (distGoal < 380) {
      // Aim for a corner, not the keeper: the keeper holds the middle.
      doShoot(carrier, 0.55 + random() * 0.35, CY + (random() < 0.5 ? -1 : 1) * (55 + random() * 15));
      state.aiCooldown = 1.2;
      return EVENT_SHOOT;
    }
    // Pass only when pressed AND a teammate is clearly more open than the carrier:
    // a press alone is not a reason to give the ball away.
    if (nearestOpponentDist(carrier) < 44 && state.possessionT > 1.0) {
      const target = pickPassTarget(carrier);
      if (target) {
        const carrierOpen = Math.min(1, nearestOpponentDist(carrier) / 220);
        const targetOpen = Math.min(1, nearestOpponentDist(target) / 220);
        if (targetOpen > carrierOpen + 0.2 && doPass(carrier, players.indexOf(target))) {
          state.aiCooldown = 0.8;
          return EVENT_PASS;
        }
      }
    }
    return 0;
  }
  function aiSpot(p) {
    const attack = ball.owner >= 0 && players[ball.owner].team === p.team;
    const shift = (ball.x - CX) / PITCH.w;
    let hx = p.homeX;
    let hy = p.homeY;
    if (p.role === 'GK') {
      const gx = p.team === 0 ? PITCH.x + 26 : PITCH.x + PITCH.w - 26;
      return { x: gx, y: clamp(CY + (ball.y - CY) * 0.5, CY - GOAL.half - 6, CY + GOAL.half + 6) };
    }
    if (attack) {
      hx += shift * 260 * (p.team === 0 ? 1 : -1) + (p.team === 0 ? 60 : -60);
      hy += (ball.y - CY) * 0.22;
    } else {
      hx += shift * 170 * (p.team === 0 ? 1 : -1);
      hy += (ball.y - CY) * 0.3;
    }
    return { x: clamp(hx, PITCH.x + 20, PITCH.x + PITCH.w - 20), y: clamp(hy, PITCH.y + 20, PITCH.y + PITCH.h - 20) };
  }

  function aiStep(dt) {
    const carrier = ball.owner >= 0 ? players[ball.owner] : null;
    const chaser0 = nearestTo(0, ball.x, ball.y, true);
    const chaser1 = nearestTo(1, ball.x, ball.y, true);
    for (const p of players) {
      if (p === players[state.controlled]) continue;
      if (carrier && p === carrier && p.team === 1 && p.role !== 'GK') {
        // The AI carrier dribbles at the goal instead of drifting to its spot; pressed
        // hard, it veers down the wing to shake the marker instead of running into him.
        const pressed = nearestOpponentDist(p) < 55;
        const veer = pressed ? (p.y < CY ? 130 : -130) : 0;
        const tx = PITCH.x + 150;
        const ty = clamp(CY + (p.y - CY) * 0.3 + veer, PITCH.y + 30, PITCH.y + PITCH.h - 30);
        movePlayer(p, tx, ty, p.stamina > 30, dt);
        continue;
      }
      if (carrier && p.team !== carrier.team && p === (carrier.team === 0 ? chaser1 : chaser0)) {
        // Press the ball carrier: sprint in close to close down and tackle, jog from
        // distance — a chaser sprinting from anywhere is a press nobody can beat.
        const d = Math.hypot(carrier.x - p.x, carrier.y - p.y);
        movePlayer(p, carrier.x, carrier.y, d < 200, dt);
        continue;
      }
      if (ball.owner < 0 && p === (p.team === 0 ? chaser0 : chaser1)) {
        // Chase a loose ball.
        const d = Math.hypot(ball.x - p.x, ball.y - p.y);
        movePlayer(p, ball.x, ball.y, d < 200, dt);
        continue;
      }
      const spot = aiSpot(p);
      movePlayer(p, spot.x, spot.y, false, dt);
    }
  }

  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (dist > 0.01 && dist < min) {
          const push = (min - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function tryCatchBall() {
    if (ball.owner >= 0 || ball.z > 26) return 0;
    if (ball.noCatchT > 0) ball.noCatchT -= STEP;
    const speed = ballSpeed();
    for (const p of players) {
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      // The keeper dives: his reach is wider than an outfield player's trap.
      const reach = BALL.catchRadius + PLAYER.radius + (p.role === 'GK' ? 14 : 0);
      if (d > reach) continue;
      if (ball.noCatchT > 0 && players.indexOf(p) === ball.noCatch) continue;
      if (p.role === 'GK') {
        // Only a real shot gets parried; a pass is caught, and only a ball too hot
        // even for the keeper flies past him.
        if (ball.shot && speed > 780) {
          ball.vx = -ball.vx * 0.75 + (random() - 0.5) * 200;
          ball.vy = (random() - 0.5) * 760;
          ball.vz = 260;
          ball.target = -1;
          state.saves[p.team] += 1;
          return EVENT_SAVE;
        }
        if (speed > 950) continue;
      } else if (speed > BALL.catchSpeed) {
        continue;
      }
      ball.owner = players.indexOf(p);
      ball.target = -1;
      ball.shot = false;
      if (p.team === 0) state.controlled = ball.owner;
      return 0;
    }
    return 0;
  }

  function tryTackles(dt) {
    if (ball.owner < 0) return 0;
    const carrier = players[ball.owner];
    for (const p of players) {
      if (p.team === carrier.team) continue;
      const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
      if (d < PLAYER.tackleRange && ball.z < 12) {
        p.tackleT += dt;
        if (p.tackleT >= PLAYER.tackleTime) {
          p.tackleT = 0;
          ball.owner = players.indexOf(p);
          ball.target = -1;
          ball.shot = false;
          if (p.team === 0) state.controlled = ball.owner;
          return EVENT_TACKLE;
        }
      } else {
        p.tackleT = 0;
      }
    }
    return 0;
  }

  function updateBall(dt) {
    if (ball.owner >= 0) {
      const o = players[ball.owner];
      ball.x = o.x + o.fx * 17;
      ball.y = o.y + o.fy * 17;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -120) ball.vz = -ball.vz * 0.42;
      else ball.vz = 0;
    }
    const drag = ball.z > 0 ? BALL.airDrag : BALL.friction;
    const decay = Math.max(0, 1 - drag * dt);
    ball.vx *= decay;
    ball.vy *= decay;
    // Top and bottom boards: the ball stays in play.
    if (ball.y < PITCH.y + BALL.radius) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.55;
    } else if (ball.y > PITCH.y + PITCH.h - BALL.radius) {
      ball.y = PITCH.y + PITCH.h - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    // Goal lines: a low ball inside the mouth scores; anything else bounces back.
    const left = PITCH.x;
    const right = PITCH.x + PITCH.w;
    if (ball.x < left - BALL.radius) {
      if (Math.abs(ball.y - CY) < GOAL.half && ball.z < CROSSBAR) return scoreGoal(1);
      ball.x = left - BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.5;
    } else if (ball.x > right + BALL.radius) {
      if (Math.abs(ball.y - CY) < GOAL.half && ball.z < CROSSBAR) return scoreGoal(0);
      ball.x = right + BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.5;
    }
    return 0;
  }

  function scoreGoal(team) {
    state.score[team] += 1;
    state.scorer = team;
    state.crowd = 1;
    const gx = team === 0 ? PITCH.x + PITCH.w : PITCH.x;
    spawnConfetti(gx, CY);
    ball.vx = 0;
    ball.vy = 0;
    state.phase = PHASE_GOAL;
    state.phaseT = GOAL_WAIT;
    state.charge = 0;
    return EVENT_GOAL;
  }

  function updateConfetti(dt) {
    for (const c of confetti) {
      if (!c.active) continue;
      c.vy += 300 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      if (c.y > PITCH.y + PITCH.h + 40) c.active = false;
    }
  }

  /** The autopilot that plays the human team: used for the title backdrop and the screenshots. */
  function autoControl() {
    const ctl = { mx: 0, my: 0, sprint: false, pass: false, passTarget: null, shootDown: false, shootRelease: false, shootNow: null, aimY: null };
    const me = players[state.controlled];
    if (!me) return ctl;
    const gx = goalX(0);
    if (ball.owner === state.controlled) {
      const distGoal = Math.hypot(gx - me.x, CY - me.y);
      if (distGoal < 380 && state.aiCooldown <= 0) {
        // Aim for a corner, not the keeper: the keeper holds the middle.
        ctl.shootNow = 0.55 + random() * 0.3;
        ctl.aimY = CY + (random() < 0.5 ? -1 : 1) * (55 + random() * 15);
        return ctl;
      }
      if (nearestOpponentDist(me) < 60 && random() < 0.4 && state.possessionT > 1.2) {
        // Only give it away to a teammate who is clearly more open.
        const target = pickPassTarget(me);
        if (target) {
          const carrierOpen = Math.min(1, nearestOpponentDist(me) / 220);
          const targetOpen = Math.min(1, nearestOpponentDist(target) / 220);
          if (targetOpen > carrierOpen + 0.35) {
            ctl.pass = true;
            return ctl;
          }
        }
      }
      // Dribble at the goal; pressed hard, veer down the wing instead of running
      // straight into the marker — the same sidestep the AI carrier uses.
      const pressed = nearestOpponentDist(me) < 55;
      const veer = pressed ? (me.y < CY ? -130 : 130) : 0;
      ctl.mx = gx > me.x ? 1 : -1;
      ctl.my = ((CY - me.y) * 0.3 + veer) / 200;
      const len = Math.hypot(ctl.mx, ctl.my) || 1;
      ctl.mx /= len;
      ctl.my /= len;
      ctl.sprint = me.stamina > 30;
      return ctl;
    }
    if (ball.owner >= 0 && players[ball.owner].team === 0) {
      // A teammate has it: offer a run toward goal.
      ctl.mx = 1;
      ctl.my = (CY - me.y) / 260;
      return ctl;
    }
    // Chase the ball: jog from distance, sprint in close to close down and tackle.
    // A sprinting chaser glued to every carrier turns the game into pass ping-pong.
    const dx = ball.x - me.x;
    const dy = ball.y - me.y;
    const len = Math.hypot(dx, dy) || 1;
    ctl.mx = dx / len;
    ctl.my = dy / len;
    ctl.sprint = len < 170 && me.stamina > 25;
    return ctl;
  }

  /**
   * One fixed step. `ctl` steers the controlled player (team 0); pass null for the title
   * backdrop, where the autopilot plays both sides. Returns EVENT_* flags.
   */
  function step(dt, ctl) {
    let events = 0;
    state.crowd = Math.max(0.25, state.crowd - dt * 0.12);
    updateConfetti(dt);

    if (state.phase === PHASE_FULLTIME) return 0;
    if (state.phase === PHASE_KICKOFF) {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        state.phase = PHASE_PLAY;
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    if (state.phase === PHASE_GOAL) {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        if (state.score[0] >= WIN_GOALS || state.score[1] >= WIN_GOALS) {
          state.phase = PHASE_FULLTIME;
          return EVENT_FULLTIME;
        }
        state.kickoffTeam = 1 - state.scorer;
        resetPositions(state.kickoffTeam);
        state.phase = PHASE_KICKOFF;
        state.phaseT = KICKOFF_WAIT;
      }
      return events;
    }

    // PHASE_PLAY
    state.clock -= dt;
    if (state.aiCooldown > 0) state.aiCooldown -= dt;
    // How long the current carrier has held the ball: the AI only passes or shoots
    // off a settled touch, never the instant a rebound lands at its feet.
    if (ball.owner >= 0) {
      if (ball.owner === state.possessionOwner) state.possessionT += dt;
      else {
        state.possessionOwner = ball.owner;
        state.possessionT = 0;
      }
    } else {
      state.possessionOwner = -1;
      state.possessionT = 0;
    }
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = PHASE_FULLTIME;
      return EVENT_FULLTIME;
    }

    const control = ctl || autoControl();
    const me = players[state.controlled];

    // Shooting: hold to charge, release (or the autopilot's instant command) to fire.
    if (ball.owner === state.controlled && me) {
      if (control.shootNow != null) {
        doShoot(me, control.shootNow, control.aimY);
        events |= EVENT_SHOOT;
        state.charge = 0;
      } else if (control.shootDown) {
        state.charge = Math.min(1, state.charge + dt * 1.4);
      } else if (control.shootRelease && state.charge > 0.05) {
        doShoot(me, state.charge, control.aimY);
        events |= EVENT_SHOOT;
        state.charge = 0;
      } else if (control.shootRelease) {
        state.charge = 0;
      }
    } else {
      state.charge = 0;
    }

    // Passing: the clicked teammate if one was picked, else the best option.
    if (control.pass && ball.owner === state.controlled && me) {
      if (doPass(me, control.passTarget)) events |= EVENT_PASS;
    }

    // The controlled player runs where the stick points; everyone else plays their AI.
    if (me) {
      const sprint = control.sprint && me.stamina > 0;
      const tx = me.x + control.mx * 60;
      const ty = me.y + control.my * 60;
      movePlayer(me, tx, ty, sprint, dt);
    }
    aiStep(dt);
    events |= aiDecisions();
    separatePlayers();

    events |= tryTackles(dt);
    events |= updateBall(dt);
    if (events & EVENT_GOAL) return events;
    events |= tryCatchBall();

    // Control switches to whoever has the ball, or the nearest outfield player to it.
    if (ball.owner >= 0 && players[ball.owner].team === 0) {
      state.controlled = ball.owner;
    } else if (ball.owner < 0 || players[ball.owner].team === 1) {
      const near = nearestTo(0, ball.x, ball.y, true);
      if (near) state.controlled = players.indexOf(near);
    }
    return events;
  }

  reset();
  return { state, reset, step, autoControl, TEAMS };
}
