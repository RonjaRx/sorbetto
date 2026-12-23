// Kleine, weiche Töne direkt aus dem Browser, ohne Audiodateien.
let ctx;
let out;
export const sound = { on: true };

export function unlock() {
  if (!sound.on) return;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createGain();
      out.gain.value = 0.22;
      out.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch { /* ohne Ton weiterspielen */ }
}

function note(freq, at = 0, len = 0.25, gain = 1, type = 'sine') {
  if (!sound.on || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + len + 0.02);
}

const SCALE = [0, 2, 4, 7, 9];
const tone = (step) => 392 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12);

export const play = {
  lift: () => note(tone(5), 0, 0.09, 0.25),
  set: () => { note(196, 0, 0.13, 0.9, 'triangle'); note(294, 0.02, 0.1, 0.35); },
  back: () => note(165, 0, 0.14, 0.4, 'triangle'),
  clear: (lines, combo) => {
    const start = Math.min(combo - 1, 6);
    for (let k = 0; k < 2 + lines; k++) note(tone(start + k * 2), k * 0.06, 0.4, 0.6);
  },
  win: () => [0, 2, 4, 5, 7].forEach((s, k) => note(tone(s), k * 0.09, 0.6, 0.6)),
  lose: () => [4, 2, 0].forEach((s, k) => note(tone(s) / 2, k * 0.16, 0.5, 0.6, 'triangle')),
};
