// Monsoon Cup — sound: every cue is synthesised with WebAudio in code.
// No audio files, no network. All of it is guarded: if the browser has no
// audio (or the tab is headless), the game still plays silently.

let ctx = null;
let master = null;
let muted = false;
let rainNodes = null;

function ensureCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  } catch (_e) {
    ctx = null;
  }
  return ctx;
}

// Call from the first user gesture so the browser lets audio start.
export function unlockAudio() {
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
  startRain();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type, vol, slideTo) {
  const c = ensureCtx();
  if (!c || muted) return;
  try {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), c.currentTime + dur);
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(c.currentTime + dur);
  } catch (_e) { /* silent */ }
}

function noiseBurst(dur, vol, lowFreq) {
  const c = ensureCtx();
  if (!c || muted) return;
  try {
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = lowFreq || 1200;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  } catch (_e) { /* silent */ }
}

export function playKick(power) {
  tone(150 + power * 60, 0.12, 'sine', 0.5, 55);
  noiseBurst(0.08, 0.25, 900);
}

export function playPass() { tone(220, 0.07, 'triangle', 0.25, 140); }

export function playBounce() { tone(110, 0.06, 'sine', 0.2, 70); }

export function playWhistle(times) {
  const c = ensureCtx();
  if (!c) return;
  for (let i = 0; i < (times || 1); i++) {
    setTimeout(() => tone(2350, 0.28, 'square', 0.12), i * 340);
  }
}

export function playPost() { tone(880, 0.25, 'square', 0.16, 620); }

export function playCheer() {
  // A crowd swell: filtered noise rising, then falling away.
  const c = ensureCtx();
  if (!c || muted) return;
  try {
    const dur = 1.6;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.min(1, i / (len * 0.25)) * (1 - i / len);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 800; f.Q.value = 0.6;
    const g = c.createGain();
    g.gain.value = 0.5;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  } catch (_e) { /* silent */ }
}

// Looping rain ambience: soft filtered noise, kept very quiet.
function startRain() {
  const c = ensureCtx();
  if (!c || rainNodes || muted) return;
  try {
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf; src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 420;
    const g = c.createGain();
    g.gain.value = 0.045;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
    rainNodes = { src, g };
  } catch (_e) { rainNodes = null; }
}
