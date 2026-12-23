// Spielrunden: Endlos und die drei Minispiele.
import {
  N, PIECES, COLOURS, rngFrom, masksOf, fits, fitsAnywhere, drop, dealPieces, shuffle,
} from './core.js';
import { PICTURES, cutPicture } from './pictures.js';

export const COMBO_GRACE = 3; // so viele Züge ohne Reihe hält eine Combo
export const TIME_START = 60;
export const TIME_MAX = 75;
const LINE_POINTS = [0, 10, 30, 60, 100, 150, 210];

export const MODES = {
  endlos: { name: 'Endlos' },
  sammeln: { name: 'Sammeln' },
  zeitjagd: { name: 'Zeitjagd' },
  formen: { name: 'Formen' },
};

export function orderLevel(level) {
  const rng = rngFrom(level * 7919 + 13);
  const kinds = level < 4 ? 2 : level < 15 ? 3 : 3 + (rng() < 0.4);
  const colours = shuffle([...Array(COLOURS)].map((_, i) => i + 1), rng).slice(0, kinds);
  const step = Math.min(level, 40);
  const each = Math.round((14 + step * 0.32) / Math.sqrt(kinds / 2));
  const order = {};
  colours.forEach((c) => (order[c] = each + ((rng() * 5) | 0) - 2));

  const grid = new Array(N * N).fill(0);
  const locked = new Array(N * N).fill(0);
  const fill = level === 1 ? 6 : Math.min(8 + ((step * 0.25) | 0), 16);
  const half = shuffle([...Array(N * N / 2)].map((_, i) => i), rng).slice(0, fill >> 1);
  half.forEach((i) => {
    const colour = colours[(rng() * kinds) | 0];
    grid[i] = colour;
    grid[N * N - 1 - i] = colour; // punktsymmetrisch, das wirkt ruhig
  });
  let locks = 0;
  if (level >= 5) {
    locks = Math.min(2 * (1 + ((level - 5) / 8 | 0)), 6);
    half.slice(0, locks / 2).forEach((i) => (locked[i] = locked[N * N - 1 - i] = 1));
  }
  const need = Object.values(order).reduce((a, b) => a + b, 0);
  const moves = Math.round(need * 0.56 + 8 + locks);
  return { order, locks, moves, grid, locked, colours };
}

export function newRun(mode, level = 1, rng = Math.random) {
  const run = {
    mode, level, score: 0, combo: 0, quiet: 0, bestCombo: 0, lines: 0, placed: 0,
    grid: new Array(N * N).fill(0), locked: new Array(N * N).fill(0), tray: [], state: 'playing',
  };
  if (mode === 'sammeln') {
    const lv = orderLevel(level);
    Object.assign(run, { grid: lv.grid, locked: lv.locked, order: lv.order, locks: lv.locks, locksAll: lv.locks, moves: lv.moves, movesAll: lv.moves, colours: lv.colours });
  }
  if (mode === 'zeitjagd') Object.assign(run, { time: TIME_START, played: 0 });
  if (mode === 'formen') {
    run.picture = (level - 1) % PICTURES.length;
    const { cells } = PICTURES[run.picture];
    run.parts = cutPicture(cells, level).map(({ piece, r, c }, i) => ({
      id: piece.id, home: [r, c], at: null, colour: 1 + ((i * 3 + level) % COLOURS),
    }));
    run.hints = 0;
    return run;
  }
  deal(run, rng);
  return run;
}

function deal(run, rng) {
  let fairness = 1;
  if (run.mode === 'endlos') fairness = run.score < 4000 ? 1 : Math.max(0.5, 1 - (run.score - 4000) / 30000);
  const pieces = dealPieces(masksOf(run.grid), rng, fairness);
  let last = 0;
  run.tray = pieces.map((p) => {
    let colour;
    do {
      const wanted = run.colours && rng() < 0.8;
      colour = wanted ? run.colours[(rng() * run.colours.length) | 0] : 1 + ((rng() * COLOURS) | 0);
    } while (colour === last);
    last = colour;
    return { id: p.id, colour };
  });
}

export function canDrop(run, index, r, c) {
  const item = run.tray[index];
  return !!item && run.state === 'playing' && fits(masksOf(run.grid), PIECES[item.id], r, c);
}

export function linesFor(run, index, r, c) {
  return drop(masksOf(run.grid), PIECES[run.tray[index].id], r, c);
}

export function place(run, index, r, c, rng = Math.random) {
  if (!canDrop(run, index, r, c)) return null;
  const { id, colour } = run.tray[index];
  const piece = PIECES[id];
  const { rows, cols } = linesFor(run, index, r, c);
  const out = { colour, set: [], cleared: [], unlocked: [], lines: rows.length + cols.length, points: piece.size };
  for (const [dr, dc] of piece.cells) {
    const i = (r + dr) * N + c + dc;
    run.grid[i] = colour;
    out.set.push(i);
  }
  run.tray[index] = null;
  run.placed++;

  if (out.lines) {
    run.combo++;
    run.quiet = 0;
    run.lines += out.lines;
    run.bestCombo = Math.max(run.bestCombo, run.combo);
    out.points += LINE_POINTS[Math.min(out.lines, 6)] * run.combo;
    for (let i = 0; i < N * N; i++) {
      if (!rows.includes((i / N) | 0) && !cols.includes(i % N)) continue;
      if (run.locked[i]) {
        run.locked[i] = 0;
        if (run.locks) run.locks--;
        out.unlocked.push(i);
        continue;
      }
      out.cleared.push({ i, colour: run.grid[i] });
      if (run.order?.[run.grid[i]]) run.order[run.grid[i]]--;
      run.grid[i] = 0;
    }
    if (run.grid.every((v) => !v)) {
      out.blank = true;
      out.points += 200;
    }
  } else if (run.combo && ++run.quiet >= COMBO_GRACE) {
    run.combo = 0;
    run.quiet = 0;
  }
  run.score += out.points;

  if (run.mode === 'zeitjagd' && out.lines) {
    const perLine = Math.max(2.5, 6 - run.lines * 0.05);
    out.time = Math.round(perLine * out.lines * 10) / 10;
    run.time = Math.min(TIME_MAX, run.time + out.time);
  }
  if (run.mode === 'sammeln') {
    run.moves--;
    if (!run.locks && Object.values(run.order).every((n) => n <= 0)) {
      run.state = 'won';
      return out;
    }
    if (run.moves <= 0) {
      run.state = 'lost';
      run.reason = 'moves';
      return out;
    }
  }
  if (run.tray.every((t) => !t)) {
    deal(run, rng);
    out.dealt = true;
  }
  if (!hasMove(run)) {
    if (run.mode === 'zeitjagd') {
      out.swept = sweep(run);
      run.time = Math.max(1, run.time - 8);
      deal(run, rng);
      out.dealt = true;
    } else {
      run.state = 'lost';
      run.reason = 'space';
    }
  }
  return out;
}

export function hasMove(run) {
  const masks = masksOf(run.grid);
  return run.tray.some((t) => t && fitsAnywhere(masks, PIECES[t.id]));
}

// Zeitjagd: statt zu verlieren, wird die untere Hälfte geräumt.
function sweep(run) {
  const gone = [];
  for (let i = (N * N) / 2; i < N * N; i++) {
    if (run.grid[i]) gone.push({ i, colour: run.grid[i] });
    run.grid[i] = 0;
  }
  return gone;
}

export function tick(run, seconds) {
  if (run.mode !== 'zeitjagd' || run.state !== 'playing' || !run.placed) return;
  run.time -= seconds;
  run.played += seconds;
  if (run.time <= 0) {
    run.time = 0;
    run.state = 'lost';
    run.reason = 'time';
  }
}

export function starsFor(run) {
  if (run.mode === 'formen') return run.hints === 0 ? 3 : run.hints === 1 ? 2 : 1;
  const left = run.moves / run.movesAll;
  return left >= 0.3 ? 3 : left >= 0.12 ? 2 : 1;
}

/* ---- Formen: Teile frei legen und wieder aufnehmen ---- */

export function partGrid(run, except = -1) {
  const grid = new Array(N * N).fill(-1);
  run.parts.forEach((part, k) => {
    if (!part.at || k === except) return;
    for (const [dr, dc] of PIECES[part.id].cells) grid[(part.at[0] + dr) * N + part.at[1] + dc] = k;
  });
  return grid;
}

export function partFits(run, k, r, c) {
  const piece = PIECES[run.parts[k].id];
  if (r < 0 || c < 0 || r + piece.h > N || c + piece.w > N) return false;
  const grid = partGrid(run, k);
  const { cells } = PICTURES[run.picture];
  return piece.cells.every(([dr, dc]) => {
    const i = (r + dr) * N + c + dc;
    return cells[i] && grid[i] < 0;
  });
}

export function setPart(run, k, at) {
  run.parts[k].at = at;
  if (run.parts.every((p) => p.at)) run.state = 'won';
}

// Legt ein Teil an seinen richtigen Platz und räumt weg, was dort im Weg liegt.
export function hint(run) {
  const wrong = (p) => !p.at || p.at[0] !== p.home[0] || p.at[1] !== p.home[1];
  const open = run.parts.map((p, k) => k).filter((k) => wrong(run.parts[k]));
  if (!open.length || run.state !== 'playing') return -1;
  const k = open.sort((a, b) => PIECES[run.parts[b].id].size - PIECES[run.parts[a].id].size
    || (run.parts[a].at ? 1 : 0) - (run.parts[b].at ? 1 : 0))[0];
  const grid = partGrid(run, k);
  for (const [dr, dc] of PIECES[run.parts[k].id].cells) {
    const other = grid[(run.parts[k].home[0] + dr) * N + run.parts[k].home[1] + dc];
    if (other >= 0) run.parts[other].at = null;
  }
  run.hints++;
  setPart(run, k, run.parts[k].home.slice());
  return k;
}
