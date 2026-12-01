// audio.js — tiny WebAudio synth: no audio files, everything is generated.
// One clear job: small named sound effects for garden actions.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function unlockAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { /* audio is optional; the game plays fine silent */ }
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, gain = 0.08, when = 0, low = 1200) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = low;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  click() { tone(660, 0.07, 'triangle', 0.08); },
  plant() { tone(220, 0.12, 'triangle', 0.12); tone(330, 0.1, 'sine', 0.08, 0.06); },
  water() { noise(0.35, 0.09, 0, 900); tone(520, 0.15, 'sine', 0.04, 0.1); },
  harvest() { tone(523, 0.12, 'sine', 0.12); tone(659, 0.12, 'sine', 0.12, 0.08); tone(784, 0.18, 'sine', 0.12, 0.16); },
  coin() { tone(988, 0.1, 'sine', 0.1); tone(1319, 0.22, 'sine', 0.1, 0.08); },
  buy() { tone(440, 0.08, 'triangle', 0.1); tone(587, 0.14, 'triangle', 0.1, 0.07); },
  error() { tone(160, 0.18, 'square', 0.06); },
  dayEnd() { tone(392, 0.15, 'sine', 0.1); tone(523, 0.2, 'sine', 0.1, 0.12); },
  season() { tone(523, 0.15, 'sine', 0.1); tone(659, 0.15, 'sine', 0.1, 0.12); tone(784, 0.3, 'sine', 0.1, 0.24); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'sine', 0.12, i * 0.13)); },
  rain() { noise(0.5, 0.05, 0, 700); },
};
