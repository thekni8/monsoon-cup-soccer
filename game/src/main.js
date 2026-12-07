// Monsoon Cup — main loop: game state, the frame update, drawing order,
// and the wiring between input, physics, AI and the HUD. This is the only
// file that knows about the whole game at once.

import { VIEW, PITCH, CENTRE, GOAL, MATCH_SECONDS, PLAYER_R, BALL_R, TEAMS, clamp, dist, fmtClock } from './config.js';
import { drawPitch, makePuddles, makeRain, decorRng } from './pitch.js';
import { makeCrowd, makeConfetti, updateConfetti, drawCrowd, drawConfetti } from './crowd.js';
import { makeBall, updateBall, restartForOut, drawBall } from './ball.js';
import {
  makeTeam, placeFormation, nearestTo, drivePlayer, doPass, doClickPass,
  doShoot, updateAI, updatePossession, separatePlayers,
} from './players.js';
import { makeInput, attachInput, moveVector, sprintHeld, shootHeld, wasPressed, endFrame } from './input.js';
import { drawScoreboard, drawPlayerBars, drawGoalBanner, drawTitle, drawHelp, drawPaused, drawResult } from './hud.js';
import { unlockAudio, toggleMute, playWhistle, playCheer, playKick } from './audio.js';
import { applyShot, resetForKickoff } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function newGame() {
  const seed = 20261207;
  const rng = decorRng(seed);
  const game = {
    state: 'title', // title | playing | goal | fulltime
    paused: false,
    help: false,
    frozen: false, // screenshot states hold the scene still
    time: 0,
    clock: MATCH_SECONDS,
    clockRate: 1,
    score: { her: 0, fox: 0 },
    stats: { shotsHer: 0, shotsFox: 0, possHer: 0, possFox: 0 },
    herons: makeTeam('her'),
    foxes: makeTeam('fox'),
    controlled: null,
    ball: makeBall(),
    puddles: makePuddles(rng),
    rain: makeRain(rng, 90),
    crowd: makeCrowd(rng),
    confetti: [],
    cheer: 0,
    banner: null,
    goalTimer: 0,
    message: null,
    passLine: null,
    charge: 0,
    charging: false,
    input: makeInput(),
  };
  placeFormation(game.herons, 1);
  placeFormation(game.foxes, -1);
  game.controlled = game.herons[4];
  game.ball.owner = game.herons[4];
  game.ball.x = CENTRE.x; game.ball.y = CENTRE.y;
  return game;
}

const game = newGame();
window.__game = game; // exposed for automated playtesting, not used by the game

function resetMatch() {
  // The input listeners close over the original input object, and the
  // clock rate is a session-level test hook: keep both across the reset.
  const input = game.input;
  const clockRate = game.clockRate;
  const fresh = newGame();
  for (const key of Object.keys(fresh)) game[key] = fresh[key];
  game.input = input;
  game.clockRate = clockRate;
  game.state = 'playing';
  resetForKickoff(game, 'her');
  playWhistle(1);
}

function startMatch() {
  unlockAudio();
  resetMatch();
}

function onGoal(scorer) {
  if (scorer === 'her') game.score.her++;
  else game.score.fox++;
  lastConcededTeam = scorer === 'her' ? 'fox' : 'her';
  const name = scorer === 'her' ? 'Harbour Herons' : 'Lantern Foxes';
  game.banner = { text: 'GOAL!', sub: `${name} · ${game.score.her} – ${game.score.fox}`, t: 0 };
  game.cheer = 1;
  game.confetti = makeConfetti(Math.random, 140);
  game.state = 'goal';
  game.goalTimer = 2.6;
  game.ball.vx *= 0.25; game.ball.vy *= 0.25;
  playCheer();
  playWhistle(1);
}

function onOut() {
  const { kind, team, spot } = restartForOut(game);
  const side = team === 'her' ? game.herons : game.foxes;
  const taker = nearestTo(side, spot.x, spot.y);
  // The taker steps to the spot and takes the dead ball.
  taker.x = spot.x; taker.y = spot.y;
  game.ball.x = spot.x; game.ball.y = spot.y; game.ball.z = 0;
  game.ball.vx = 0; game.ball.vy = 0; game.ball.vz = 0;
  game.ball.owner = taker;
  game.ball.lastTouch = team;
  game.ball.passTarget = null;
  game.ball.trail = [];
  game.ball.rest = 1.0;
  game.message = { text: `${kind} — ${TEAMS[team].name}`, t: 1.6 };
  if (team === 'her') game.controlled = taker;
  playKick(0.2);
}

function update(dt) {
  game.time += dt;
  game.cheer = Math.max(0, game.cheer - dt * 0.22);
  if (game.banner) {
    game.banner.t += dt;
    if (game.banner.t > 2.4) game.banner = null;
  }
  if (game.message) {
    game.message.t -= dt;
    if (game.message.t <= 0) game.message = null;
  }
  if (game.passLine) {
    game.passLine.t -= dt;
    if (game.passLine.t <= 0) game.passLine = null;
  }
  if (game.confetti.length) updateConfetti(game, dt);
  if (game.state === 'goal') {
    updateBall(game, dt);
    game.goalTimer -= dt;
    if (game.goalTimer <= 0) {
      game.state = 'playing';
      // The side that conceded kicks off.
      resetForKickoff(game, lastConceded());
    }
    return;
  }
  if (game.state !== 'playing' || game.paused || game.frozen) return;

  // Match clock.
  game.clock -= dt * game.clockRate;
  if (game.clock <= 0) {
    game.clock = 0;
    game.state = 'fulltime';
    playWhistle(3);
    game.cheer = 0.8;
    return;
  }

  // Possession stat: whoever touched it last owns the clock.
  if (game.ball.lastTouch === 'her') game.stats.possHer += dt;
  else game.stats.possFox += dt;

  // Dead-ball pause (kickoff / throw-in / corner / goal kick).
  if (game.ball.rest > 0) {
    game.ball.rest -= dt;
    updatePossession(game, dt);
    return;
  }

  // Who the human drives: the Heron with the ball, else the Heron nearest it.
  if (game.ball.owner && game.ball.owner.team === 'her') {
    game.controlled = game.ball.owner;
  } else {
    game.controlled = nearestTo(game.herons, game.ball.x, game.ball.y);
  }

  // Human input.
  const input = game.input;
  const mv = moveVector(input);
  const ctrl = game.controlled;
  if (ctrl) {
    drivePlayer(ctrl, mv.x, mv.y, sprintHeld(input), dt);
    // Pass: X, or a mouse click (handled in onClick, which also aims).
    if (wasPressed(input, 'KeyX') && game.ball.owner === ctrl) {
      const aimX = mv.x !== 0 || mv.y !== 0 ? mv.x : ctrl.faceX;
      const aimY = mv.x !== 0 || mv.y !== 0 ? mv.y : ctrl.faceY;
      doPass(game, ctrl, aimX, aimY);
    }
    // Shoot: hold Space to charge, release to shoot.
    if (shootHeld(input) && game.ball.owner === ctrl) {
      game.charging = true;
      game.charge = clamp(game.charge + dt / 0.9, 0, 1);
    } else if (game.charging) {
      if (game.ball.owner === ctrl) doShoot(game, ctrl, game.charge);
      game.charging = false;
      game.charge = 0;
    }
  }

  updateAI(game, dt);
  const event = updateBall(game, dt);
  updatePossession(game, dt);
  separatePlayers(game);
  if (event === 'goal-her') onGoal('her');
  else if (event === 'goal-fox') onGoal('fox');
  else if (event === 'out') onOut();
}

// The team that conceded the last goal kicks off again.
let lastConcededTeam = 'fox';
function lastConceded() {
  return lastConcededTeam;
}

function drawPlayer(ctx, p) {
  const team = TEAMS[p.team];
  const kit = p.role === 'GK' ? (p.team === 'her' ? '#fb7185' : '#38bdf8') : team.kit;
  const bob = Math.sin(game.time * 5 + p.wobble) * 1.2;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_R - 2, PLAYER_R * 0.9, PLAYER_R * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring.
  if (p === game.controlled && game.state === 'playing') {
    const pulse = 2 + Math.sin(game.time * 5) * 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.4, PLAYER_R + 5 + pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 14);
    ctx.lineTo(p.x - 6, p.y - PLAYER_R - 22);
    ctx.lineTo(p.x + 6, p.y - PLAYER_R - 22);
    ctx.closePath(); ctx.fill();
  }
  // Body: kit circle with trim ring, skin head, number.
  ctx.fillStyle = kit;
  ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.4, PLAYER_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = p.skin;
  ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.4 - 4, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + bob * 0.4 + 5);
  // Facing tick: a short boot in the direction of travel.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + bob * 0.4);
  ctx.lineTo(p.x + p.faceX * (PLAYER_R + 4), p.y + bob * 0.4 + p.faceY * (PLAYER_R + 4));
  ctx.stroke();
}

function drawPassLine(ctx) {
  const line = game.passLine;
  if (!line) return;
  ctx.save();
  ctx.globalAlpha = clamp(line.t / 0.45, 0, 1) * 0.8;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(line.x1, line.y1);
  ctx.lineTo(line.x2, line.y2);
  ctx.stroke();
  ctx.restore();
}

function drawMessage(ctx) {
  if (!game.message) return;
  ctx.save();
  ctx.globalAlpha = clamp(game.message.t, 0, 1);
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(4, 24, 18, 0.85)';
  const w = ctx.measureText(game.message.text).width + 36;
  ctx.fillRect((VIEW.w - w) / 2, VIEW.h - 118, w, 30);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(game.message.text, VIEW.w / 2, VIEW.h - 103);
  ctx.restore();
}

function render() {
  drawPitch(ctx, game, game.time);
  drawCrowd(ctx, game, game.time);
  drawPassLine(ctx);
  // Players sorted by height so lower ones overlap upper ones.
  const all = [...game.herons, ...game.foxes].sort((a, b) => a.y - b.y);
  for (const p of all) drawPlayer(ctx, p);
  drawBall(ctx, game);
  if (game.confetti.length) drawConfetti(ctx, game);
  drawScoreboard(ctx, game);
  drawPlayerBars(ctx, game);
  drawGoalBanner(ctx, game);
  drawMessage(ctx);
  if (game.state === 'title') drawTitle(ctx, game);
  if (game.help) drawHelp(ctx);
  if (game.paused && game.state === 'playing') drawPaused(ctx);
  if (game.state === 'fulltime') drawResult(ctx, game);
}

// ---- Input wiring ----------------------------------------------------------

attachInput(game.input, canvas, {
  onKey(code) {
    unlockAudio();
    if (code === 'Enter' && game.state === 'title') { startMatch(); return; }
    if (code === 'KeyM') { toggleMute(); return; }
    if (code === 'KeyH') { game.help = !game.help; return; }
    if (code === 'KeyP' && game.state === 'playing') { game.paused = !game.paused; return; }
    if (code === 'KeyR') {
      if (game.state !== 'title') resetMatch();
      return;
    }
  },
  onClick(mx, my) {
    unlockAudio();
    if (game.state === 'title') { startMatch(); return; }
    if (game.state !== 'playing' || game.paused) return;
    // Click a teammate to take them over.
    let mate = null, bestD = 34;
    for (const p of game.herons) {
      const d = dist(p.x, p.y, mx, my);
      if (d < bestD) { bestD = d; mate = p; }
    }
    if (mate && mate !== game.controlled) {
      game.controlled = mate;
      return;
    }
    // Otherwise pass toward the click.
    if (game.ball.owner === game.controlled) doClickPass(game, game.controlled, mx, my);
  },
});

// ---- Screenshot states and test hooks --------------------------------------

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  const seed = Number(params.get('seed') || 1);
  applyShot(game, shot, seed);
} else {
  const clockParam = Number(params.get('clock'));
  if (Number.isFinite(clockParam) && clockParam > 0) game.clock = clockParam;
  if (params.get('fast') === '1') game.clockRate = 12;
}

// ---- Frame loop ------------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  try {
    if (!game.frozen) update(dt);
  } catch (err) {
    // Never let one frame's fault kill the match loop.
    console.error('frame update failed:', err);
  }
  render();
  endFrame(game.input);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
