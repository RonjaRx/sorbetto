import { PALETTES, FIRST, startMix, validMix } from './colour.js';

// Highscores, Fortschritt und laufende Runden, nur auf diesem Gerät.
const KEY = 'pastello.v1';
const OLD_KEY = 'sorbetto.v1'; // erste Fassung, hieß noch anders
const EMPTY = {
  settings: { sound: true, look: 'auto', palette: FIRST, mix: startMix(), strength: 50 },
  endlos: { best: 0, top: [], games: 0, combo: 0, lines: 0 },
  zeitjagd: { best: 0, games: 0 },
  sammeln: { stars: {} },
  formen: { stars: {} },
  runs: {},
};

function load() {
  const data = structuredClone(EMPTY);
  try {
    let saved = JSON.parse(localStorage.getItem(KEY));
    if (!saved) {
      const old = JSON.parse(localStorage.getItem(OLD_KEY)) || {};
      saved = { endlos: old.endlos, zeitjagd: old.schmelzzeit, sammeln: old.eisdiele, formen: old.formen };
      if (old.settings) saved.settings = { sound: old.settings.sound, look: old.settings.look };
    }
    for (const k of Object.keys(EMPTY)) if (saved[k]) Object.assign(data[k], saved[k]);
  } catch { /* beschädigter Stand: neu anfangen */ }
  // Farbwelten früherer Fassungen gibt es nicht mehr.
  const { settings } = data;
  if (!validMix(settings.mix)) settings.mix = startMix();
  if (!(settings.strength >= 0 && settings.strength <= 100)) settings.strength = 50;
  if (settings.palette !== 'eigene' && !PALETTES[settings.palette]) settings.palette = FIRST;
  return data;
}

export const store = load();
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* privater Modus */ }
}

export function recordEnd(run) {
  const s = store[run.mode];
  const before = s.best || 0;
  delete store.runs[run.mode];
  if (run.mode === 'endlos' || run.mode === 'zeitjagd') {
    s.games++;
    s.best = Math.max(before, run.score);
  }
  if (run.mode === 'endlos') {
    s.combo = Math.max(s.combo, run.bestCombo);
    s.lines += run.lines;
    s.top = [...s.top, { score: run.score, date: Date.now() }].sort((a, b) => b.score - a.score).slice(0, 5);
  }
  save();
  return run.score > before && run.score > 0;
}

export function recordStars(mode, level, stars) {
  const all = store[mode].stars;
  all[level] = Math.max(all[level] || 0, stars);
  delete store.runs[mode];
  save();
}

export const nextLevel = (mode) => {
  let n = 1;
  while (store[mode].stars[n]) n++;
  return n;
};
