// Monsoon Cup — pitch rendering: striped wet grass, white markings, goals
// with nets, puddle sheen and rain streaks. Pure canvas, no images.

import { PITCH, CENTRE, GOAL, VIEW, makeRng } from './config.js';

const STRIPES = 12;

// Puddle positions are fixed per match so the sheen never jumps around.
export function makePuddles(rng) {
  const out = [];
  for (let i = 0; i < 9; i++) {
    out.push({
      x: PITCH.x + 60 + rng() * (PITCH.w - 120),
      y: PITCH.y + 40 + rng() * (PITCH.h - 80),
      rx: 26 + rng() * 42,
      ry: 9 + rng() * 12,
      phase: rng() * Math.PI * 2,
    });
  }
  return out;
}

// Rain streaks: seeded start positions, animated by the match clock.
export function makeRain(rng, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({
      x: rng() * VIEW.w,
      y: rng() * VIEW.h,
      len: 10 + rng() * 14,
      speed: 520 + rng() * 260,
    });
  }
  return out;
}

function drawGoal(ctx, side) {
  // side: -1 = left goal, +1 = right goal. The net hangs outside the pitch.
  const mouthY = CENTRE.y - GOAL.mouth / 2;
  const gx = side < 0 ? PITCH.x : PITCH.x + PITCH.w;
  const nx = side < 0 ? gx - GOAL.depth : gx;
  ctx.save();
  // Net: pale mesh inside a frame.
  ctx.fillStyle = 'rgba(235, 245, 255, 0.16)';
  ctx.fillRect(Math.min(nx, gx), mouthY, GOAL.depth, GOAL.mouth);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 6; i++) {
    const y = mouthY + (GOAL.mouth / 6) * i;
    ctx.beginPath(); ctx.moveTo(Math.min(nx, gx), y); ctx.lineTo(Math.max(nx, gx), y); ctx.stroke();
  }
  for (let i = 0; i <= 4; i++) {
    const x = Math.min(nx, gx) + (GOAL.depth / 4) * i;
    ctx.beginPath(); ctx.moveTo(x, mouthY); ctx.lineTo(x, mouthY + GOAL.mouth); ctx.stroke();
  }
  // Frame and posts.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(nx, mouthY); ctx.lineTo(gx, mouthY);
  ctx.moveTo(nx, mouthY + GOAL.mouth); ctx.lineTo(gx, mouthY + GOAL.mouth);
  ctx.moveTo(nx, mouthY); ctx.lineTo(nx, mouthY + GOAL.mouth);
  ctx.stroke();
  for (const py of [mouthY, mouthY + GOAL.mouth]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(gx, py, GOAL.postR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e11d48';
    ctx.beginPath(); ctx.arc(gx, py, GOAL.postR - 2.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawPitch(ctx, game, time) {
  const { x, y, w, h } = PITCH;
  // Surround: dark wet apron around the grass.
  ctx.fillStyle = '#0a3d2c';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Mowing stripes.
  for (let i = 0; i < STRIPES; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1d9e5f' : '#178a51';
    ctx.fillRect(x + (w / STRIPES) * i, y, w / STRIPES + 1, h);
  }
  // Rain sheen: a soft diagonal gloss over the grass.
  const gloss = ctx.createLinearGradient(x, y, x + w, y + h);
  gloss.addColorStop(0, 'rgba(190, 230, 255, 0.10)');
  gloss.addColorStop(0.5, 'rgba(190, 230, 255, 0.02)');
  gloss.addColorStop(1, 'rgba(190, 230, 255, 0.09)');
  ctx.fillStyle = gloss;
  ctx.fillRect(x, y, w, h);

  // Puddles: pale ellipses that shimmer with the clock.
  for (const p of game.puddles) {
    const shimmer = 0.10 + 0.05 * Math.sin(time * 1.7 + p.phase);
    ctx.fillStyle = `rgba(200, 225, 255, ${shimmer.toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(220, 240, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx * 0.7, p.ry * 0.7, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // White markings.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath(); ctx.moveTo(CENTRE.x, y); ctx.lineTo(CENTRE.x, y + h); ctx.stroke();
  ctx.beginPath(); ctx.arc(CENTRE.x, CENTRE.y, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(CENTRE.x, CENTRE.y, 4, 0, Math.PI * 2); ctx.fill();

  // Penalty boxes and six-yard boxes, both ends.
  const boxW = 150, boxH = 250, sixW = 68, sixH = 140;
  for (const side of [-1, 1]) {
    const bx = side < 0 ? x : x + w - boxW;
    ctx.strokeRect(bx, CENTRE.y - boxH / 2, boxW, boxH);
    const sx = side < 0 ? x : x + w - sixW;
    ctx.strokeRect(sx, CENTRE.y - sixH / 2, sixW, sixH);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(side < 0 ? x + 104 : x + w - 104, CENTRE.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [y, y + h]) {
      ctx.beginPath();
      ctx.arc(side < 0 ? x : x + w, cy, 22, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawGoal(ctx, -1);
  drawGoal(ctx, 1);

  // Rain streaks over everything on the pitch.
  ctx.strokeStyle = 'rgba(210, 232, 255, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const r of game.rain) {
    const fall = (r.y + time * r.speed) % (VIEW.h + 40);
    const rx = (r.x + fall * 0.12) % (VIEW.w + 20);
    ctx.moveTo(rx, fall - 20);
    ctx.lineTo(rx - r.len * 0.12, fall - 20 + r.len);
  }
  ctx.stroke();
}

// A one-off seeded rng for decorative layers, shared by pitch and crowd.
export function decorRng(seed) { return makeRng(seed * 7919 + 13); }
