// Kampung Kickoff — suara sintetis WebAudio, tanpa berkas audio luar.
// Semua bunyi dibuat dari osilator dan noise buffer saat dibutuhkan;
// AudioContext baru dibuat pada interaksi pertama pengguna.

let ctx = null;
let crowdGain = null;

function audio() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // Derau penonton pelan yang terus mengalir di latar.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * 0.5;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.012;
    noise.connect(filter).connect(crowdGain).connect(ctx.destination);
    noise.start();
  } catch {
    ctx = null;
  }
  return ctx;
}

function blip(freq, dur, type, vol, when = 0) {
  const ac = audio();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, ac.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + when + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(ac.currentTime + when);
    osc.stop(ac.currentTime + when + dur);
  } catch {
    // Suara tidak pernah boleh mematikan permainan.
  }
}

function noiseBurst(dur, vol, freq) {
  const ac = audio();
  if (!ac) return;
  try {
    const len = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ac.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();
  } catch {
    // Abaikan kegagalan suara.
  }
}

export function ensureAudio() {
  const ac = audio();
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
}

export function soundClick() {
  blip(660, 0.05, 'triangle', 0.1);
}

export function soundKick() {
  blip(150, 0.09, 'sine', 0.25);
  noiseBurst(0.06, 0.12, 900);
}

export function soundPass() {
  blip(220, 0.06, 'triangle', 0.12);
}

export function soundShot() {
  noiseBurst(0.18, 0.2, 1400);
  blip(90, 0.16, 'sine', 0.22);
}

export function soundPost() {
  blip(620, 0.28, 'square', 0.1);
  blip(410, 0.32, 'square', 0.08, 0.05);
}

export function soundGoal() {
  // Sorakan penonton membesar sesaat + tiga nada kemenangan.
  if (crowdGain && ctx) {
    crowdGain.gain.setValueAtTime(0.09, ctx.currentTime);
    crowdGain.gain.exponentialRampToValueAtTime(0.012, ctx.currentTime + 2.5);
  }
  noiseBurst(1.6, 0.3, 700);
  blip(523, 0.22, 'triangle', 0.2);
  blip(659, 0.22, 'triangle', 0.2, 0.16);
  blip(784, 0.5, 'triangle', 0.22, 0.32);
}

export function soundWhistle(times = 1) {
  for (let i = 0; i < times; i += 1) {
    blip(2350, 0.32, 'square', 0.07, i * 0.4);
  }
}

export function soundFullTime() {
  soundWhistle(3);
}
