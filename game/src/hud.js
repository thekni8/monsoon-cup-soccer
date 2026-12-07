// Monsoon Cup — HUD: the top-centre scoreboard and clock, the stamina and
// shot-power bars, and every overlay screen (title, help, pause, GOAL!
// banner, full-time result panel). All of it is canvas-drawn.

import { VIEW, PITCH, CENTRE, TEAMS, fmtClock, clamp } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawScoreboard(ctx, game) {
  const w = 420, h = 58;
  const x = (VIEW.w - w) / 2, y = 10;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = 'rgba(4, 24, 18, 0.92)';
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#99f6e4';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('HER', x + 52, y + h / 2 + 1);
  ctx.fillStyle = '#fde68a';
  ctx.fillText('FOX', x + w - 52, y + h / 2 + 1);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${game.score.her} – ${game.score.fox}`, x + w / 2, y + h / 2 + 1);

  // Clock sits under the score, in a small pill of its own.
  const cw = 92, ch = 26;
  const cx = (VIEW.w - cw) / 2, cy = y + h + 4;
  roundRect(ctx, cx, cy, cw, ch, 8);
  ctx.fillStyle = game.clock <= 30 && game.state === 'playing' ? '#ef4444' : 'rgba(4, 24, 18, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, monospace';
  ctx.fillText(fmtClock(game.clock), cx + cw / 2, cy + ch / 2 + 1);
  ctx.textAlign = 'left';
}

export function drawPlayerBars(ctx, game) {
  const p = game.controlled;
  if (!p || game.state === 'title') return;
  const w = 200, h = 10;
  const x = 24, y = VIEW.h - 58;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(4, 24, 18, 0.8)';
  roundRect(ctx, x - 8, y - 22, w + 16, 46, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(`YOU · #${p.num} ${p.role}  ·  ${p.exhausted ? 'WINDED' : 'STAMINA'}`, x, y - 12);
  // Stamina bar.
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(ctx, x, y, w, h, 5); ctx.fill();
  ctx.fillStyle = p.exhausted ? '#ef4444' : p.stamina < 35 ? '#f59e0b' : '#34d399';
  roundRect(ctx, x, y, w * clamp(p.stamina / 100, 0, 1), h, 5); ctx.fill();
  // Shot power while Space is held.
  if (game.charging) {
    ctx.fillStyle = '#ffffff';
    ctx.fillText('SHOT POWER — release to shoot', x, y + 22);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(ctx, x, y + 30, w, h, 5); ctx.fill();
    ctx.fillStyle = game.charge > 0.75 ? '#ef4444' : '#fbbf24';
    roundRect(ctx, x, y + 30, w * clamp(game.charge, 0, 1), h, 5); ctx.fill();
  }
}

export function drawGoalBanner(ctx, game) {
  if (!game.banner) return;
  const t = game.banner.t;
  const scale = t < 0.18 ? t / 0.18 : 1;
  const alpha = t > 1.9 ? clamp((2.4 - t) / 0.5, 0, 1) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(VIEW.w / 2, 250);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 92px system-ui, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#0f766e';
  ctx.strokeText('GOAL!', 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('GOAL!', 0, 0);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(game.banner.sub, 0, 62);
  ctx.restore();
}

export function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(3, 20, 15, 0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5eead4';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.fillText('MONSOON CUP', VIEW.w / 2, 210);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('5-a-side street soccer in the rain', VIEW.w / 2, 258);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Harbour Herons  vs  Lantern Foxes', VIEW.w / 2, 300);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const lines = [
    'WASD / arrows — move      X — pass      SPACE (hold) — shoot',
    'SHIFT — sprint (drains stamina)      Click — pass toward cursor',
    'Click a teammate to switch to them      M — mute      H — help      P — pause',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, 348 + i * 28));
  const pulse = 0.65 + 0.35 * Math.sin(game.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Click or press Enter to kick off', VIEW.w / 2, 470);
  ctx.globalAlpha = 1;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('Three-minute match · kickoff after every goal · first to the whistle wins the night', VIEW.w / 2, 512);
}

export function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(3, 20, 15, 0.85)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('How to play', VIEW.w / 2, 150);
  ctx.font = '19px system-ui, sans-serif';
  const lines = [
    'You are the Harbour Herons (teal). The game switches you to the Heron',
    'nearest the ball — click a teammate to take them instead.',
    '',
    'Pass with X, or click anywhere to pass toward the cursor.',
    'Hold SPACE to charge a shot, release to shoot — strong shots lift.',
    'Hold SHIFT to sprint. Sprinting drains stamina; a winded player slows down.',
    'Steal the ball by running into the carrier. Your keeper dives on shots.',
    'Out of bounds means a throw-in, corner or goal kick. After a goal, kickoff resets.',
    'The clock runs 3:00 down to full time. Most goals when the whistle blows wins.',
    '',
    'R — restart match      P — pause      M — mute      H — close this help',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, 205 + i * 30));
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(3, 20, 15, 0.6)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('Paused', VIEW.w / 2, 330);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('P to resume · R to restart · H for help', VIEW.w / 2, 375);
}

export function drawResult(ctx, game) {
  ctx.fillStyle = 'rgba(3, 20, 15, 0.68)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 560, h = 380;
  const x = (VIEW.w - w) / 2, y = (VIEW.h - h) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 24; ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = '#06281f';
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 18);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#5eead4';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.w / 2, y + 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText(`${TEAMS.her.short} ${game.score.her} – ${game.score.fox} ${TEAMS.fox.short}`, VIEW.w / 2, y + 118);
  const verdict = game.score.her > game.score.fox
    ? 'The Herons take the Monsoon Cup!'
    : game.score.her < game.score.fox
      ? 'The Foxes steal it in the rain.'
      : 'Honours even under the floodlights.';
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(verdict, VIEW.w / 2, y + 158);

  const possTotal = Math.max(1, game.stats.possHer + game.stats.possFox);
  const rows = [
    ['Shots', game.stats.shotsHer, game.stats.shotsFox],
    ['Possession', `${Math.round((game.stats.possHer / possTotal) * 100)}%`, `${Math.round((game.stats.possFox / possTotal) * 100)}%`],
    ['Goals', game.score.her, game.score.fox],
  ];
  ctx.font = '18px system-ui, sans-serif';
  rows.forEach((row, i) => {
    const ry = y + 205 + i * 36;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.textAlign = 'left';
    ctx.fillText(row[0], x + 56, ry);
    ctx.fillStyle = '#5eead4';
    ctx.textAlign = 'center';
    ctx.fillText(String(row[1]), VIEW.w / 2 - 90, ry);
    ctx.fillStyle = '#fde68a';
    ctx.fillText(String(row[2]), VIEW.w / 2 + 90, ry);
  });
  const pulse = 0.65 + 0.35 * Math.sin(game.time * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText('Press R to play again', VIEW.w / 2, y + h - 32);
  ctx.globalAlpha = 1;
}
