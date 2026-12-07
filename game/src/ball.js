// Monsoon Cup — ball physics: wet-grass friction, lift on strong shots,
// bounces off posts, goal detection, and the out-of-bounds restarts
// (throw-in, corner, goal kick) that keep a match flowing.

import { PITCH, CENTRE, GOAL, BALL_R, clamp } from './config.js';
import { playBounce, playPost } from './audio.js';

export function makeBall() {
  return {
    x: CENTRE.x, y: CENTRE.y, z: 0,
    vx: 0, vy: 0, vz: 0,
    owner: null, // the player carrying it, or null while it travels
    lastTouch: 'her',
    trail: [], // recent positions, drawn as a motion trail
    passTarget: null, // the teammate a pass is travelling to
    rest: 0, // seconds of dead-ball pause left (throw-in / corner / kickoff)
  };
}

const FRICTION = 0.55; // per second on wet grass: the ball keeps rolling
const STOP_SPEED = 14;

function goalMouthTop() { return CENTRE.y - GOAL.mouth / 2; }
function goalMouthBottom() { return CENTRE.y + GOAL.mouth / 2; }

function postHit(ball, px, py) {
  const dx = ball.x - px, dy = ball.y - py;
  const d = Math.hypot(dx, dy);
  const min = BALL_R + GOAL.postR;
  if (d < min && d > 0.01) {
    const nx = dx / d, ny = dy / d;
    const dot = ball.vx * nx + ball.vy * ny;
    if (dot < 0) {
      ball.vx -= 2 * dot * nx;
      ball.vy -= 2 * dot * ny;
      ball.vx *= 0.72; ball.vy *= 0.72;
      ball.x = px + nx * min; ball.y = py + ny * min;
      playPost();
      return true;
    }
  }
  return false;
}

// Called every frame while the match is live. Returns an event string the
// main loop acts on: 'goal-her', 'goal-fox', 'out' or null.
export function updateBall(game, dt) {
  const ball = game.ball;
  if (ball.owner) {
    // Glued to its carrier, a touch ahead of their run.
    const p = ball.owner;
    ball.x = p.x + (p.faceX || 0) * 15;
    ball.y = p.y + (p.faceY || 0) * 15;
    ball.z = 0;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
    ball.trail.length = 0;
    return null;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) ball.vz -= 620 * dt; // gravity pulls a lifted ball down
  if (ball.z <= 0) { ball.z = 0; if (ball.vz < 0) ball.vz = 0; }

  // Wet grass slows the roll; a ball in the air keeps more of its pace.
  const drag = ball.z > 2 ? 0.12 : FRICTION;
  const keep = Math.pow(1 - drag, dt * 3);
  ball.vx *= keep; ball.vy *= keep;

  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 12) ball.trail.shift();

  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < STOP_SPEED) { ball.vx = 0; ball.vy = 0; }

  // Posts at both goals.
  for (const gx of [PITCH.x, PITCH.x + PITCH.w]) {
    postHit(ball, gx, goalMouthTop());
    postHit(ball, gx, goalMouthBottom());
  }

  // Goals: the ball crosses the goal line inside the mouth, on the ground.
  // Foxes attack the left-hand goal, Herons the right-hand one.
  if (ball.z < 26) {
    if (ball.x - BALL_R <= PITCH.x && ball.y > goalMouthTop() && ball.y < goalMouthBottom()) {
      return 'goal-fox';
    }
    if (ball.x + BALL_R >= PITCH.x + PITCH.w && ball.y > goalMouthTop() && ball.y < goalMouthBottom()) {
      return 'goal-her';
    }
  }

  // Out of bounds: touchlines and the goal line outside the mouth.
  if (ball.y - BALL_R <= PITCH.y || ball.y + BALL_R >= PITCH.y + PITCH.h ||
      ball.x - BALL_R <= PITCH.x - GOAL.depth || ball.x + BALL_R >= PITCH.x + PITCH.w + GOAL.depth) {
    return 'out';
  }
  return null;
}

// Where the ball left the pitch, and who gets it back.
export function restartForOut(game) {
  const ball = game.ball;
  const crossedLeft = ball.x < CENTRE.x;
  const crossedTop = ball.y < CENTRE.y;
  const behindGoalLine =
    ball.x - BALL_R <= PITCH.x || ball.x + BALL_R >= PITCH.x + PITCH.w;

  let kind, team, spot;
  if (!behindGoalLine) {
    // Throw-in from the touchline, to the side that did not touch it last.
    kind = 'throw-in';
    team = ball.lastTouch === 'her' ? 'fox' : 'her';
    spot = {
      x: clamp(ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30),
      y: crossedTop ? PITCH.y + 26 : PITCH.y + PITCH.h - 26,
    };
  } else if (ball.lastTouch === (crossedLeft ? 'fox' : 'her')) {
    // Last touch was the attacker: goal kick for the defending side.
    kind = 'goal kick';
    team = crossedLeft ? 'her' : 'fox';
    spot = {
      x: crossedLeft ? PITCH.x + 130 : PITCH.x + PITCH.w - 130,
      y: CENTRE.y + (crossedTop ? -90 : 90),
    };
  } else {
    // Last touch was a defender: corner for the attacking side.
    kind = 'corner';
    team = crossedLeft ? 'fox' : 'her';
    spot = {
      x: crossedLeft ? PITCH.x + 34 : PITCH.x + PITCH.w - 34,
      y: crossedTop ? PITCH.y + 34 : PITCH.y + PITCH.h - 34,
    };
  }
  return { kind, team, spot };
}

export function drawBall(ctx, game) {
  const ball = game.ball;
  // Shadow on the grass, shrinking as the ball lifts.
  const shadowScale = clamp(1 - ball.z / 160, 0.45, 1);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, BALL_R * shadowScale, BALL_R * 0.45 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Motion trail while it travels fast.
  if (!ball.owner && ball.trail.length > 2) {
    for (let i = 0; i < ball.trail.length; i++) {
      const t = ball.trail[i];
      const a = (i / ball.trail.length) * 0.35;
      ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y - t.z, 2 + (i / ball.trail.length) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The ball itself, lifted by its height above the grass.
  const by = ball.y - ball.z;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.arc(ball.x, by, BALL_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Dark patches so it reads as a ball at speed.
  ctx.fillStyle = '#1e293b';
  ctx.beginPath(); ctx.arc(ball.x - 2.5, by - 2, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 3, by + 2.5, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 1, by - 4, 1.8, 0, Math.PI * 2); ctx.fill();
}
