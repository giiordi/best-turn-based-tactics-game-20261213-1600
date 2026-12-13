// audio.js — tiny WebAudio bleeps, synthesized live. No audio files, no network.
let ctx = null;
let muted = false;
let unlocked = false; // browsers only allow AudioContext after a user gesture

export function setMuted(value) { muted = value; }
export function unlockAudio() { unlocked = true; ensureContext(); }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'square', vol = 0.05, when = 0, slideTo = null) {
  if (muted || !unlocked) return;
  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime + when;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  select() { tone(660, 0.07, 'square', 0.035); },
  move() { tone(330, 0.09, 'triangle', 0.045, 0, 440); },
  cursor() { tone(520, 0.04, 'square', 0.02); },
  hit() { tone(180, 0.16, 'sawtooth', 0.07, 0, 70); tone(90, 0.2, 'square', 0.05); },
  crit() { tone(880, 0.12, 'sawtooth', 0.06); tone(1320, 0.2, 'sawtooth', 0.05, 0.07); },
  miss() { tone(900, 0.14, 'sine', 0.04, 0, 1400); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.16, 'sine', 0.05, i * 0.09)); },
  death() { tone(300, 0.4, 'triangle', 0.06, 0, 60); },
  enemyPhase() { tone(196, 0.25, 'sawtooth', 0.045); tone(147, 0.35, 'sawtooth', 0.045, 0.16); },
  playerPhase() { tone(392, 0.16, 'triangle', 0.05); tone(587, 0.22, 'triangle', 0.05, 0.12); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.06, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'triangle', 0.06, i * 0.18)); },
};
