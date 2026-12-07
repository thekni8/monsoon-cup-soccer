// Monsoon Cup — screenshot states: deterministic setups for the four
// renders (?shot=cover|kickoff|goal|fulltime&seed=1). Each one composes a
// real scene from the game's own state and freezes it, so the same URL
// always renders the same frame.

import { PITCH, CENTRE, GOAL, VIEW, makeRng } from './config.js';
import { placeFormation } from './players.js';
import { makeConfetti } from './crowd.js';

// Put a player at an exact spot (used to stage a scene).
function stage(p, x, y) { p.x = x; p.y = y; p.homeX = x; p.homeY = y; }

export function applyShot(game, name, seed) {
  const rng = makeRng(seed || 1);
  game.frozen = true; // the scene holds still for the screenshot
  game.banner = null;
  game.confetti = [];
  game.cheer = 0;
  game.passLine = null;

  if (name === 'kickoff') {
    game.state = 'playing';
    game.score = { her: 0, fox: 0 };
    game.clock = 180;
    resetForKickoff(game, 'her');
    return;
  }

  if (name === 'cover') {
    // Mid-match, Herons attacking: a pass is travelling toward the Fox goal,
    // the scoreboard reads 1–0, the clock reads 1:47, the crowd is mid-cheer.
    game.state = 'playing';
    game.score = { her: 1, fox: 0 };
    game.clock = 107;
    game.stats = { shotsHer: 6, shotsFox: 3, possHer: 48, possFox: 25 };
    placeFormation(game.herons, 1);
    placeFormation(game.foxes, -1);
    const passer = game.herons[4]; // the forward, on the ball
    const winger = game.herons[3];
    stage(passer, CENTRE.x - 130, CENTRE.y + 60);
    stage(winger, CENTRE.x + 210, CENTRE.y - 96);
    stage(game.herons[2], CENTRE.x - 260, CENTRE.y - 120);
    stage(game.herons[1], CENTRE.x - 330, CENTRE.y + 130);
    stage(game.foxes[1], CENTRE.x - 60, CENTRE.y + 110);
    stage(game.foxes[2], CENTRE.x + 60, CENTRE.y - 130);
    stage(game.foxes[3], CENTRE.x + 260, CENTRE.y - 40);
    stage(game.foxes[4], CENTRE.x + 330, CENTRE.y + 70);
    stage(game.foxes[0], PITCH.x + PITCH.w - 46, CENTRE.y + 18);
    const ball = game.ball;
    ball.owner = null;
    ball.x = CENTRE.x + 40; ball.y = CENTRE.y - 18; ball.z = 4;
    ball.vx = 640; ball.vy = -220; ball.vz = 0;
    ball.lastTouch = 'her';
    ball.passTarget = winger;
    ball.trail = [];
    for (let i = 0; i < 12; i++) {
      ball.trail.push({ x: ball.x - i * 14, y: ball.y + i * 4.7, z: 4 });
    }
    game.passLine = { x1: passer.x, y1: passer.y, x2: winger.x, y2: winger.y, t: 0.45 };
    game.controlled = passer;
    game.cheer = 0.65;
    game.time = 3.2;
    return;
  }

  if (name === 'goal') {
    // The ball is in the Fox net, the GOAL! banner is up, arms are raised.
    game.state = 'goal';
    game.score = { her: 2, fox: 0 };
    game.clock = 64;
    game.stats = { shotsHer: 9, shotsFox: 4, possHer: 72, possFox: 44 };
    placeFormation(game.herons, 1);
    placeFormation(game.foxes, -1);
    const scorer = game.herons[4];
    stage(scorer, PITCH.x + PITCH.w - 170, CENTRE.y - 30);
    stage(game.herons[3], PITCH.x + PITCH.w - 300, CENTRE.y + 90);
    stage(game.foxes[0], PITCH.x + PITCH.w - 52, CENTRE.y + 40);
    const ball = game.ball;
    ball.owner = null;
    ball.x = PITCH.x + PITCH.w + 8; ball.y = CENTRE.y - 12; ball.z = 0;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
    ball.lastTouch = 'her';
    ball.trail = [];
    game.banner = { text: 'GOAL!', sub: 'Harbour Herons · #5 buries it', t: 0.6 };
    game.cheer = 1;
    game.confetti = makeConfetti(rng, 130);
    // Frozen scenes never tick the confetti loop, so scatter it across the
    // frame now (seeded, so the render stays reproducible).
    for (const c of game.confetti) c.y = rng() * VIEW.h * 0.75;
    game.controlled = scorer;
    game.time = 1.4;
    return;
  }

  if (name === 'fulltime') {
    // The result panel over the pitch at the final whistle.
    game.state = 'fulltime';
    game.score = { her: 3, fox: 1 };
    game.clock = 0;
    game.stats = { shotsHer: 12, shotsFox: 7, possHer: 104, possFox: 76 };
    placeFormation(game.herons, 1);
    placeFormation(game.foxes, -1);
    game.ball.owner = null;
    game.ball.x = CENTRE.x + 90; game.ball.y = CENTRE.y + 40; game.ball.z = 0;
    game.ball.vx = 0; game.ball.vy = 0; game.ball.vz = 0;
    game.ball.trail = [];
    game.cheer = 0.25;
    game.time = 2.0;
    return;
  }

  // Unknown shot name: fall back to kickoff.
  game.state = 'playing';
  game.score = { her: 0, fox: 0 };
  game.clock = 180;
  resetForKickoff(game, 'her');
}

// Shared kickoff reset: formations set, ball at the centre spot with the
// kicking team's forward behind it, a short dead-ball pause.
export function resetForKickoff(game, kickingTeam) {
  placeFormation(game.herons, 1);
  placeFormation(game.foxes, -1);
  const team = kickingTeam === 'her' ? game.herons : game.foxes;
  const other = kickingTeam === 'her' ? game.foxes : game.herons;
  const taker = team[4];
  taker.x = CENTRE.x - (kickingTeam === 'her' ? 26 : -26);
  taker.y = CENTRE.y + 14;
  // Kickoff law: the other side stays outside the centre circle, so the
  // kickoff cannot be stolen before it is even taken.
  for (const p of other) {
    const d = Math.hypot(p.x - CENTRE.x, p.y - CENTRE.y);
    if (d < 110) {
      const nx = (p.x - CENTRE.x) / (d || 1), ny = (p.y - CENTRE.y) / (d || 1);
      p.x = CENTRE.x + nx * 110; p.y = CENTRE.y + ny * 110;
    }
  }
  const ball = game.ball;
  ball.x = CENTRE.x; ball.y = CENTRE.y; ball.z = 0;
  ball.vx = 0; ball.vy = 0; ball.vz = 0;
  ball.owner = taker;
  ball.lastTouch = kickingTeam;
  ball.passTarget = null;
  ball.trail = [];
  ball.rest = 0.8;
  game.controlled = kickingTeam === 'her' ? taker : game.herons[4];
  game.banner = null;
  game.cheer = Math.max(0, game.cheer - 0.5);
  game.passLine = null;
}
