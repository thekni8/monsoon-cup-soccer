// Monsoon Cup — crowd: the stands along both touchlines. Fans sit in rows,
// wave when their side attacks, throw their arms up on a goal, and the
// confetti that rains down after a goal lives here too.

import { PITCH, STAND, VIEW, makeRng } from './config.js';

const FAN_COLORS = ['#ef4444', '#f59e0b', '#3b82f6', '#a855f7', '#ec4899', '#22c55e', '#eab308', '#f8fafc'];

// Build one crowd: rows of seated fans across both stands.
export function makeCrowd(rng) {
  const fans = [];
  for (const stand of [STAND.top, STAND.bottom]) {
    const rows = 3;
    for (let row = 0; row < rows; row++) {
      const y = stand.y + 16 + row * 26;
      const count = 46;
      for (let i = 0; i < count; i++) {
        const x = 34 + (i + 0.5) * ((VIEW.w - 68) / count) + (rng() - 0.5) * 8;
        fans.push({
          x, y,
          color: FAN_COLORS[Math.floor(rng() * FAN_COLORS.length)],
          phase: rng() * Math.PI * 2,
          // Which end of the stand they sit at decides who they roar for.
          side: x < VIEW.w / 2 ? 'her' : 'fox',
          jump: rng(),
        });
      }
    }
  }
  return fans;
}

export function makeConfetti(rng, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({
      x: 60 + rng() * (VIEW.w - 120),
      y: -20 - rng() * 160,
      vy: 60 + rng() * 90,
      sway: rng() * Math.PI * 2,
      color: ['#14b8a6', '#f59e0b', '#f8fafc', '#ef4444', '#38bdf8'][Math.floor(rng() * 5)],
      size: 5 + rng() * 5,
    });
  }
  return out;
}

export function updateConfetti(game, dt) {
  for (const c of game.confetti) {
    c.y += c.vy * dt;
    c.x += Math.sin(c.y * 0.05 + c.sway) * 24 * dt;
    if (c.y > VIEW.h + 10) { c.y = -12; c.x = 60 + Math.random() * (VIEW.w - 120); }
  }
}

export function drawCrowd(ctx, game, time) {
  const cheer = game.cheer; // 0 quiet .. 1 full roar
  for (const fan of game.crowd) {
    // Fans bounce when the cheer is up; a few jump higher than the rest.
    const bounce = cheer * (3 + fan.jump * 7) * Math.abs(Math.sin(time * 6 + fan.phase));
    const y = fan.y - bounce;
    // Body.
    ctx.fillStyle = fan.color;
    ctx.beginPath(); ctx.arc(fan.x, y, 7, 0, Math.PI * 2); ctx.fill();
    // Head.
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath(); ctx.arc(fan.x, y - 8, 4.5, 0, Math.PI * 2); ctx.fill();
    if (cheer > 0.45) {
      // Arms up in the air.
      ctx.strokeStyle = fan.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(fan.x - 6, y - 2); ctx.lineTo(fan.x - 11, y - 14 - bounce * 0.6);
      ctx.moveTo(fan.x + 6, y - 2); ctx.lineTo(fan.x + 11, y - 14 - bounce * 0.6);
      ctx.stroke();
    } else {
      // Gentle sway while the game flows.
      const sway = Math.sin(time * 1.4 + fan.phase) * 1.5;
      ctx.strokeStyle = fan.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(fan.x - 6, y - 2); ctx.lineTo(fan.x - 8 + sway, y + 6);
      ctx.moveTo(fan.x + 6, y - 2); ctx.lineTo(fan.x + 8 - sway, y + 6);
      ctx.stroke();
    }
  }
  // Stand boards: a low wall in front of each stand so fans read as seated.
  ctx.fillStyle = 'rgba(6, 40, 31, 0.85)';
  ctx.fillRect(0, STAND.top.y + STAND.top.h - 8, VIEW.w, 8);
  ctx.fillRect(0, STAND.bottom.y, VIEW.w, 8);
}

export function drawConfetti(ctx, game) {
  for (const c of game.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(Math.sin(c.y * 0.03 + c.sway));
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
}
