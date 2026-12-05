/**
 * "Ka-ching" cash register sound, synthesised with the Web Audio API (no audio file to load).
 * A short mechanical clack for the drawer, two bright bell strikes, then a few coins.
 *
 * iPhone Safari only lets a page play sound after the user has touched it once, so
 * unlockAudio() is called on the first tap anywhere in the admin.
 */
let ctx: AudioContext | null = null;

function audio() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

export function unlockAudio() {
  const a = audio();
  if (!a) return;
  if (a.state === "suspended") a.resume().catch(() => {});
  // A silent blip: iOS considers the context unlocked once something has played from a tap.
  const o = a.createOscillator();
  const g = a.createGain();
  g.gain.value = 0;
  o.connect(g).connect(a.destination);
  o.start();
  o.stop(a.currentTime + 0.01);
}

export function audioReady() {
  return !!ctx && ctx.state === "running";
}

function noise(a: AudioContext, seconds: number) {
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * seconds), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  return src;
}

function clack(a: AudioContext, at: number, out: AudioNode, gain = 0.5) {
  const n = noise(a, 0.08);
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2400;
  bp.Q.value = 1.4;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
  n.connect(bp).connect(g).connect(out);
  n.start(at);
  n.stop(at + 0.08);
}

/** A bell strike: a fundamental plus inharmonic partials, fast attack, long ring. */
function bell(a: AudioContext, at: number, freq: number, out: AudioNode, gain = 0.35, ring = 1.4) {
  const partials: [number, number][] = [
    [1, 1],
    [2.76, 0.45],
    [5.4, 0.22],
    [8.93, 0.1],
  ];
  for (const [ratio, amp] of partials) {
    const o = a.createOscillator();
    o.type = "sine";
    o.frequency.value = freq * ratio;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain * amp, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + ring / ratio ** 0.4);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + ring + 0.1);
  }
}

export function playCashRegister() {
  const a = audio();
  if (!a) return false;
  if (a.state === "suspended") a.resume().catch(() => {});
  const out = a.createGain();
  out.gain.value = 0.9;
  const comp = a.createDynamicsCompressor();
  out.connect(comp).connect(a.destination);
  const t = a.currentTime + 0.03;
  // drawer
  clack(a, t, out, 0.6);
  clack(a, t + 0.05, out, 0.35);
  // "ka-ching"
  bell(a, t + 0.09, 1568, out, 0.3, 0.5); // G6, short "ka"
  bell(a, t + 0.2, 2093, out, 0.38, 1.6); // C7 "ching"
  bell(a, t + 0.2, 2637, out, 0.22, 1.4); // E7 on top
  // coins
  for (let i = 0; i < 5; i++) {
    const at = t + 0.32 + i * 0.055 + Math.random() * 0.03;
    bell(a, at, 3800 + Math.random() * 1600, out, 0.06, 0.18);
  }
  return a.state === "running";
}
