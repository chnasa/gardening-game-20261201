// Tiny WebAudio synth for Mossbell Allotments: every sound is an
// oscillator envelope, no audio files, no network. Created lazily on the
// first user gesture (browsers block audio before that) and silent when
// muted. Nothing here is needed for the game logic to run.
let ctx = null;
let muted = false;

export function isMuted() { return muted; }
export function toggleMute() { muted = !muted; return muted; }

function audio() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function blip(freq, dur, type = 'sine', vol = 0.12, when = 0) {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t = ac.currentTime + when;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function sweep(from, to, dur, type = 'sine', vol = 0.1) {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  const t = ac.currentTime;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export function playPlant() { blip(520, 0.12, 'triangle', 0.1); blip(780, 0.1, 'triangle', 0.07, 0.05); }
export function playWater() { sweep(900, 300, 0.35, 'sine', 0.08); }
export function playHarvest() { blip(660, 0.1, 'triangle', 0.1); blip(880, 0.12, 'triangle', 0.1, 0.07); blip(1320, 0.14, 'sine', 0.07, 0.14); }
export function playCoin() { blip(990, 0.09, 'square', 0.05); blip(1320, 0.12, 'square', 0.05, 0.07); }
export function playError() { blip(180, 0.15, 'sawtooth', 0.06); }
export function playEndDay() { sweep(440, 660, 0.3, 'triangle', 0.08); blip(880, 0.15, 'sine', 0.06, 0.25); }
export function playJob() { [523, 659, 784].forEach((f, i) => blip(f, 0.14, 'triangle', 0.09, i * 0.08)); }
