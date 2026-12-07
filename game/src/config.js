// Monsoon Cup — shared constants: canvas, pitch geometry, teams, match rules.
// One job: every number the rest of the game agrees on lives here.

export const VIEW = { w: 1280, h: 720 };

// The pitch sits between two crowd stands; the scoreboard floats over the top stand.
export const PITCH = { x: 70, y: 108, w: 1140, h: 504 };
export const CENTRE = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };
export const GOAL = { mouth: 156, depth: 36, postR: 6 };
export const STAND = { top: { y: 0, h: 96 }, bottom: { y: 624, h: 96 } };

export const MATCH_SECONDS = 180; // three-minute matches
export const PLAYER_R = 13;
export const BALL_R = 7;
export const SPRINT_DRAIN = 34; // stamina per second while sprinting
export const SPRINT_REGEN = 16; // stamina per second while jogging

export const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];

export const TEAMS = {
  her: {
    key: 'her', name: 'Harbour Herons', short: 'HER',
    kit: '#14b8a6', trim: '#99f6e4', shorts: '#0f766e',
    attackDir: 1, // Herons attack the right-hand goal
  },
  fox: {
    key: 'fox', name: 'Lantern Foxes', short: 'FOX',
    kit: '#f59e0b', trim: '#fde68a', shorts: '#92400e',
    attackDir: -1, // Foxes attack the left-hand goal
  },
};

// Starting shape for a 5-a-side side: goalkeeper, two defenders, a
// midfielder and a forward. `fx`/`fy` are fractions across the pitch
// measured from the team's own goal line toward the opponent's goal.
export const FORMATION = [
  { role: 'GK', num: 1, fx: 0.045, fy: 0.50 },
  { role: 'DF', num: 2, fx: 0.22, fy: 0.30 },
  { role: 'DF', num: 3, fx: 0.22, fy: 0.70 },
  { role: 'MF', num: 4, fx: 0.46, fy: 0.50 },
  { role: 'FW', num: 5, fx: 0.62, fy: 0.50 },
];

// Seeded random: small mulberry32 so a screenshot state renders the same
// rain, crowd and puddles every time it is opened.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
export function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
