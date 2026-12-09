/* tiny procedural sound design: no assets, one AudioContext */
let ctx = null;
let master = null;
let noise = null;
let muted = false;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.85;
  master.connect(ctx.destination);

  const len = Math.floor(ctx.sampleRate * 1.2);
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
}

export function setMuted(v) {
  muted = v;
  if (master) master.gain.value = v ? 0 : 0.85;
}
export function isMuted() { return muted; }

function env(gain, t0, attack, decay, peak) {
  gain.gain.cancelScheduledValues(t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
}

/* a leather-bound book hitting a wooden table */
export function thud(strength = 1) {
  if (!ctx || muted) return;
  const s = Math.max(0.05, Math.min(1, strength));
  const t = ctx.currentTime;

  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.3;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420 + 500 * s;
  lp.Q.value = 0.9;
  const g = ctx.createGain();
  env(g, t, 0.004, 0.16 + 0.12 * s, 0.5 * s);
  src.connect(lp).connect(g).connect(master);
  src.start(t);
  src.stop(t + 0.45);

  /* body of the impact */
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(120 + 40 * s, t);
  osc.frequency.exponentialRampToValueAtTime(48, t + 0.18);
  const og = ctx.createGain();
  env(og, t, 0.005, 0.26, 0.55 * s);
  osc.connect(og).connect(master);
  osc.start(t);
  osc.stop(t + 0.4);

  /* page-block slap */
  const s2 = ctx.createBufferSource();
  s2.buffer = noise;
  s2.playbackRate.value = 1.6;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1900;
  bp.Q.value = 0.7;
  const g2 = ctx.createGain();
  env(g2, t, 0.002, 0.06, 0.18 * s);
  s2.connect(bp).connect(g2).connect(master);
  s2.start(t);
  s2.stop(t + 0.2);
}

export function whoosh(strength = 1) {
  if (!ctx || muted) return;
  const s = Math.max(0.1, Math.min(1, strength));
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.7;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.1;
  bp.frequency.setValueAtTime(380, t);
  bp.frequency.exponentialRampToValueAtTime(1500, t + 0.26);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.16 * s, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
  src.connect(bp).connect(g).connect(master);
  src.start(t);
  src.stop(t + 0.4);
}

export function pageFlip() {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime;
  for (let i = 0; i < 5; i++) {
    const t = t0 + i * 0.035 + Math.random() * 0.02;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.playbackRate.value = 2.2 + Math.random() * 0.8;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600 + Math.random() * 1400;
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    env(g, t, 0.002, 0.07, 0.07);
    src.connect(bp).connect(g).connect(master);
    src.start(t);
    src.stop(t + 0.15);
  }
}

export function click() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(880, t);
  osc.frequency.exponentialRampToValueAtTime(420, t + 0.06);
  const g = ctx.createGain();
  env(g, t, 0.002, 0.07, 0.12);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + 0.12);
}
