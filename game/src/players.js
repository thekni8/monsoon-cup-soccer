// Monsoon Cup — players: team sheets, movement, auto-switching, the AI that
// runs teammates and Foxes (support runs, marking, pressing, goalkeeper
// dives), plus passing, shooting and tackling.

import { PITCH, CENTRE, GOAL, FORMATION, TEAMS, SKINS, PLAYER_R, BALL_R, SPRINT_DRAIN, SPRINT_REGEN, clamp, dist } from './config.js';
import { playKick, playPass } from './audio.js';

export function makePlayer(teamKey, slot, index) {
  const team = TEAMS[teamKey];
  return {
    team: teamKey, role: slot.role, num: slot.num,
    x: 0, y: 0, homeX: 0, homeY: 0,
    faceX: team.attackDir, faceY: 0,
    speed: slot.role === 'GK' ? 210 : 235,
    stamina: 100, sprinting: false, exhausted: false,
    stealCd: 0, passCd: 0, shootCd: 0,
    skin: SKINS[index % SKINS.length],
    wobble: index * 1.7,
  };
}

export function makeTeam(teamKey) {
  return FORMATION.map((slot, i) => makePlayer(teamKey, slot, i));
}

// Place a team in its formation. `attackDir` +1 faces right, -1 faces left;
// a team's home spots mirror across the centre line.
export function placeFormation(team, attackDir) {
  for (const p of team) {
    const slot = FORMATION.find((s) => s.num === p.num);
    const fx = attackDir > 0 ? slot.fx : 1 - slot.fx;
    p.homeX = PITCH.x + PITCH.w * fx;
    p.homeY = PITCH.y + PITCH.h * slot.fy;
    p.x = p.homeX; p.y = p.homeY;
    p.faceX = attackDir; p.faceY = 0;
    p.stamina = 100; p.exhausted = false;
  }
}

export function nearestTo(team, x, y) {
  let best = null, bestD = Infinity;
  for (const p of team) {
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function moveToward(p, tx, ty, speed, dt) {
  const d = dist(p.x, p.y, tx, ty);
  if (d < 2) return;
  const step = Math.min(d, speed * dt);
  p.faceX = (tx - p.x) / d; p.faceY = (ty - p.y) / d;
  p.x += p.faceX * step; p.y += p.faceY * step;
}

function clampToPitch(p, margin) {
  p.x = clamp(p.x, PITCH.x - GOAL.depth + margin, PITCH.x + PITCH.w + GOAL.depth - margin);
  p.y = clamp(p.y, PITCH.y + margin, PITCH.y + PITCH.h - margin);
}

function applySprint(p, wantSprint, dt) {
  p.sprinting = false;
  if (wantSprint && !p.exhausted && p.stamina > 1) {
    p.sprinting = true;
    p.stamina -= SPRINT_DRAIN * dt;
    if (p.stamina <= 0) { p.stamina = 0; p.exhausted = true; }
  } else {
    p.stamina = Math.min(100, p.stamina + SPRINT_REGEN * dt);
    if (p.exhausted && p.stamina > 25) p.exhausted = false;
  }
}

function speedOf(p) {
  let s = p.speed;
  if (p.sprinting) s *= 1.38;
  if (p.exhausted) s *= 0.82;
  return s;
}

// The player steers with a direction vector (keyboard or stick input).
export function drivePlayer(p, dx, dy, wantSprint, dt) {
  const len = Math.hypot(dx, dy);
  if (len < 0.05) { applySprint(p, false, dt); return; }
  applySprint(p, wantSprint, dt);
  const s = speedOf(p);
  p.faceX = dx / len; p.faceY = dy / len;
  p.x += (dx / len) * s * dt;
  p.y += (dy / len) * s * dt;
  clampToPitch(p, PLAYER_R);
}

// ---- Passing ---------------------------------------------------------------

export function choosePassTarget(game, passer, aimX, aimY) {
  const mates = game.herons.filter((p) => p !== passer);
  let best = null, bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - passer.x, dy = m.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    // Prefer the mate in the direction of the aim, then the most open one.
    const aimLen = Math.hypot(aimX, aimY) || 1;
    const align = (dx * aimX + dy * aimY) / (d * aimLen);
    const nearestFoe = Math.min(...game.foxes.map((f) => dist(f.x, f.y, m.x, m.y)));
    const score = align * 2 + Math.min(nearestFoe, 220) / 220 - d / 1400;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

export function doPass(game, passer, aimX, aimY) {
  if (passer.passCd > 0) return false;
  const target = choosePassTarget(game, passer, aimX, aimY);
  if (!target) return false;
  const ball = game.ball;
  const dx = target.x - ball.x, dy = target.y - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const pace = clamp(420 + d * 0.9, 460, 820);
  ball.owner = null;
  ball.vx = (dx / d) * pace; ball.vy = (dy / d) * pace;
  ball.vz = 0;
  ball.passTarget = target;
  ball.lastTouch = 'her';
  passer.passCd = 0.35;
  game.passLine = { x1: passer.x, y1: passer.y, x2: target.x, y2: target.y, t: 0.45 };
  playPass();
  return true;
}

// A mouse click passes toward the cursor: pick the mate nearest the click.
export function doClickPass(game, passer, mx, my) {
  const mates = game.herons.filter((p) => p !== passer);
  let best = null, bestD = Infinity;
  for (const m of mates) {
    const d = dist(m.x, m.y, mx, my);
    if (d < bestD) { bestD = d; best = m; }
  }
  if (!best) return false;
  return doPass(game, passer, best.x - passer.x, best.y - passer.y);
}

// ---- Shooting --------------------------------------------------------------

export function doShoot(game, shooter, power) {
  if (shooter.shootCd > 0) return false;
  const ball = game.ball;
  const goalX = PITCH.x + PITCH.w; // Herons shoot at the right-hand goal
  const aimY = CENTRE.y + (game.input.mouse.y - CENTRE.y) * 0.35;
  const dx = goalX - ball.x, dy = aimY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const pace = 520 + power * 520;
  ball.owner = null;
  ball.vx = (dx / d) * pace; ball.vy = (dy / d) * pace;
  ball.vz = 30 + power * 170; // a strong shot lifts, but stays under the bar from close in
  ball.passTarget = null;
  ball.lastTouch = 'her';
  shooter.shootCd = 0.5;
  game.stats.shotsHer++;
  playKick(power);
  return true;
}

// ---- AI --------------------------------------------------------------------

function keeperThink(game, keeper, dt) {
  const ball = game.ball;
  const ownGoalX = keeper.team === 'her' ? PITCH.x : PITCH.x + PITCH.w;
  const dir = keeper.team === 'her' ? 1 : -1; // facing out of their own goal
  // Guard the line between the ball and the middle of the goal.
  const guardX = ownGoalX + dir * 34;
  const t = clamp((ball.y - CENTRE.y) / (GOAL.mouth * 1.4), -1, 1);
  const guardY = CENTRE.y + t * 52;
  let speed = 200;
  // Dive: when the ball is flying at the goal, sprint to cut it off.
  const ballFlying = !ball.owner && Math.hypot(ball.vx, ball.vy) > 420;
  const headingHere = ballFlying && Math.sign(ball.vx) === -dir;
  if (headingHere) {
    speed = 330;
    const ix = ball.x, iy = ball.y;
    moveToward(keeper, ix, iy, speed, dt);
    clampToPitch(keeper, PLAYER_R);
    return;
  }
  moveToward(keeper, guardX, guardY, speed, dt);
  clampToPitch(keeper, PLAYER_R);
}

function foxThink(game, fox, dt) {
  const ball = game.ball;
  const herGoalX = PITCH.x; // Foxes attack the left-hand goal
  if (ball.owner && ball.owner.team === 'fox') {
    if (ball.owner === fox) {
      // Dribble at the goal; shoot once inside range.
      const dGoal = dist(fox.x, fox.y, herGoalX, CENTRE.y);
      if (dGoal < 300 && fox.shootCd <= 0) {
        foxShoot(game, fox);
        return;
      }
      // Slip a pass if a mate is better placed and a defender closes in.
      const presser = nearestTo(game.herons, fox.x, fox.y);
      if (presser && dist(presser.x, presser.y, fox.x, fox.y) < 46 && fox.passCd <= 0) {
        const mate = game.foxes.filter((f) => f !== fox)
          .sort((a, b) => dist(a.x, a.y, herGoalX, CENTRE.y) - dist(b.x, b.y, herGoalX, CENTRE.y))[0];
        if (mate && dist(mate.x, mate.y, herGoalX, CENTRE.y) < dist(fox.x, fox.y, herGoalX, CENTRE.y) - 40) {
          foxPass(game, fox, mate);
          return;
        }
      }
      moveToward(fox, herGoalX + 40, CENTRE.y + (fox.y - CENTRE.y) * 0.4, speedOf(fox), dt);
      clampToPitch(fox, PLAYER_R);
      return;
    }
    // Support run: get open ahead of the carrier.
    const carrier = ball.owner;
    const tx = clamp(carrier.x - 130, PITCH.x + 40, PITCH.x + PITCH.w - 60);
    const ty = clamp(carrier.y + (fox.homeY - CENTRE.y) * 0.7, PITCH.y + 40, PITCH.y + PITCH.h - 40);
    moveToward(fox, tx, ty, speedOf(fox) * 0.85, dt);
    clampToPitch(fox, PLAYER_R);
    return;
  }
  // No Fox has it: the nearest presses, the rest mark up.
  const presser = nearestTo(game.foxes, ball.x, ball.y);
  if (fox === presser && fox.role !== 'GK') {
    const tx = ball.owner ? ball.owner.x : ball.x;
    const ty = ball.owner ? ball.owner.y : ball.y;
    moveToward(fox, tx, ty, speedOf(fox) * 1.04, dt);
  } else if (fox.role !== 'GK') {
    const mark = nearestTo(game.herons, fox.homeX, fox.homeY);
    const tx = mark ? (mark.x + fox.homeX) / 2 : fox.homeX;
    const ty = mark ? (mark.y + fox.homeY) / 2 : fox.homeY;
    // Shift the whole shape toward the ball so the press is backed up.
    const shiftX = (ball.x - CENTRE.x) * 0.22;
    const shiftY = (ball.y - CENTRE.y) * 0.22;
    moveToward(fox, tx + shiftX, ty + shiftY, speedOf(fox) * 0.8, dt);
  }
  clampToPitch(fox, PLAYER_R);
}

function foxPass(game, fox, mate) {
  const ball = game.ball;
  const dx = mate.x - ball.x, dy = mate.y - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const pace = clamp(420 + d * 0.9, 460, 780);
  ball.owner = null;
  ball.vx = (dx / d) * pace; ball.vy = (dy / d) * pace;
  ball.passTarget = mate;
  ball.lastTouch = 'fox';
  fox.passCd = 0.5;
  playPass();
}

function foxShoot(game, fox) {
  const ball = game.ball;
  const goalX = PITCH.x;
  const aimY = CENTRE.y + (Math.random() - 0.5) * GOAL.mouth * 0.9;
  const dx = goalX - ball.x, dy = aimY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const pace = 640 + Math.random() * 220;
  ball.owner = null;
  ball.vx = (dx / d) * pace; ball.vy = (dy / d) * pace;
  ball.vz = 40 + Math.random() * 120;
  ball.passTarget = null;
  ball.lastTouch = 'fox';
  fox.shootCd = 1.2;
  game.stats.shotsFox++;
  playKick(0.6);
}

function heronMateThink(game, mate, dt) {
  const ball = game.ball;
  if (ball.owner && ball.owner.team === 'her') {
    if (ball.owner === mate) return; // the human drives the carrier
    // Support run: spread out ahead of the carrier, staying onside-ish.
    const carrier = ball.owner;
    const tx = clamp(carrier.x + 150 + (mate.homeX - CENTRE.x) * 0.25, PITCH.x + 40, PITCH.x + PITCH.w - 40);
    const ty = clamp(mate.homeY + (ball.y - CENTRE.y) * 0.3, PITCH.y + 40, PITCH.y + PITCH.h - 40);
    moveToward(mate, tx, ty, speedOf(mate) * 0.85, dt);
  } else {
    // Herons lost it: drop back toward home, shifted toward the ball.
    const shiftX = (ball.x - CENTRE.x) * 0.25;
    const shiftY = (ball.y - CENTRE.y) * 0.25;
    moveToward(mate, mate.homeX + shiftX, mate.homeY + shiftY, speedOf(mate) * 0.85, dt);
  }
  clampToPitch(mate, PLAYER_R);
}

// One AI step for every player the human is not driving.
export function updateAI(game, dt) {
  for (const fox of game.foxes) {
    if (fox.role === 'GK') keeperThink(game, fox, dt);
    else foxThink(game, fox, dt);
  }
  for (const heron of game.herons) {
    if (heron.role === 'GK') keeperThink(game, heron, dt);
    else if (heron !== game.controlled) heronMateThink(game, heron, dt);
  }
}

// Steals and interceptions: a loose ball is anyone's, and a defender close
// to a carrier can poke it free (with a cooldown so it is not constant).
export function updatePossession(game, dt) {
  const ball = game.ball;
  for (const p of [...game.herons, ...game.foxes]) {
    p.stealCd = Math.max(0, p.stealCd - dt);
    p.passCd = Math.max(0, p.passCd - dt);
    p.shootCd = Math.max(0, p.shootCd - dt);
  }
  if (ball.owner) {
    const carrier = ball.owner;
    for (const foe of carrier.team === 'her' ? game.foxes : game.herons) {
      if (foe.role === 'GK') continue;
      if (foe.stealCd <= 0 && dist(foe.x, foe.y, carrier.x, carrier.y) < PLAYER_R + 14) {
        // Poke it loose toward the side the defender is facing.
        ball.owner = null;
        ball.vx = foe.faceX * 260; ball.vy = foe.faceY * 260;
        ball.passTarget = null;
        ball.lastTouch = foe.team;
        foe.stealCd = 1.1;
        playKick(0.25);
        break;
      }
    }
    return;
  }
  // Loose ball: the nearest player of either side traps it when it is slow
  // enough, or when it is a pass arriving at its target.
  const speed = Math.hypot(ball.vx, ball.vy);
  const candidates = [...game.herons, ...game.foxes];
  let best = null, bestD = Infinity;
  for (const p of candidates) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (!best) return;
  const isTarget = ball.passTarget === best;
  if (bestD < PLAYER_R + BALL_R + 4 && (speed < 420 || isTarget)) {
    ball.owner = best;
    ball.passTarget = null;
    ball.lastTouch = best.team;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
    if (best.team === 'her') game.controlled = best;
  }
}

// Keep players from standing on top of each other.
export function separatePlayers(game) {
  const all = [...game.herons, ...game.foxes];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}
