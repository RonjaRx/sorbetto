// Regeln des Spielfelds: Formen, Platzieren, Reihen räumen, faire Auswahl.
// Alles hier ist reine Logik ohne Browser, damit es sich in Node testen lässt.

export const N = 8;
const FULL = (1 << N) - 1;

export const FLAVOURS = [
  null,
  { key: 'S', name: 'Erdbeere' },
  { key: 'P', name: 'Pfirsich' },
  { key: 'L', name: 'Zitrone' },
  { key: 'G', name: 'Pistazie' },
  { key: 'M', name: 'Minze' },
  { key: 'B', name: 'Blaubeere' },
  { key: 'V', name: 'Lavendel' },
];
export const COLOURS = FLAVOURS.length - 1;

export function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Gewicht 0: kommt nur im Formen-Spiel vor.
const SHAPES = [
  [2, '#'],
  [3, '##'], [3, '#|#'],
  [5, '###'], [5, '#|#|#'],
  [5, '####'], [5, '#|#|#|#'],
  [4, '#####'], [4, '#|#|#|#|#'],
  [8, '##|##'],
  [5, '###|###'], [5, '##|##|##'],
  [4, '###|###|###'],
  [3, '##|#.'], [3, '##|.#'], [3, '#.|##'], [3, '.#|##'],
  [2, '###|#..'], [2, '###|..#'], [2, '#..|###'], [2, '..#|###'],
  [2, '##|#.|#.'], [2, '##|.#|.#'], [2, '#.|#.|##'], [2, '.#|.#|##'],
  [2, '###|.#.'], [2, '.#.|###'], [2, '#.|##|#.'], [2, '.#|##|.#'],
  [2, '##.|.##'], [2, '.##|##.'], [2, '#.|##|.#'], [2, '.#|##|#.'],
  [2, '###|#..|#..'], [2, '###|..#|..#'], [2, '#..|#..|###'], [2, '..#|..#|###'],
  [0, '##.|###'], [0, '.##|###'], [0, '###|##.'], [0, '###|.##'],
  [0, '##|##|#.'], [0, '##|##|.#'], [0, '#.|##|##'], [0, '.#|##|##'],
];

export const PIECES = SHAPES.map(([weight, text], id) => {
  const rows = text.split('|');
  const cells = [];
  rows.forEach((row, r) => [...row].forEach((ch, c) => ch === '#' && cells.push([r, c])));
  return {
    id, weight, cells,
    h: rows.length,
    w: rows[0].length,
    size: cells.length,
    masks: rows.map((row) => [...row].reduce((m, ch, c) => (ch === '#' ? m | (1 << c) : m), 0)),
  };
});
const TOTAL_WEIGHT = PIECES.reduce((sum, p) => sum + p.weight, 0);

export function masksOf(grid) {
  const masks = new Array(N).fill(0);
  for (let i = 0; i < N * N; i++) if (grid[i]) masks[(i / N) | 0] |= 1 << i % N;
  return masks;
}

export function fits(masks, piece, r, c) {
  if (r < 0 || c < 0 || r + piece.h > N || c + piece.w > N) return false;
  for (let k = 0; k < piece.h; k++) if (masks[r + k] & (piece.masks[k] << c)) return false;
  return true;
}

export function fitsAnywhere(masks, piece) {
  for (let r = 0; r + piece.h <= N; r++)
    for (let c = 0; c + piece.w <= N; c++) if (fits(masks, piece, r, c)) return true;
  return false;
}

// Setzt ein Teil und räumt volle Reihen und Spalten.
export function drop(masks, piece, r, c) {
  const next = masks.slice();
  for (let k = 0; k < piece.h; k++) next[r + k] |= piece.masks[k] << c;
  const rows = [];
  let and = FULL;
  for (let k = 0; k < N; k++) {
    if (next[k] === FULL) rows.push(k);
    and &= next[k];
  }
  const cols = [];
  for (let k = 0; k < N; k++) if (and & (1 << k)) cols.push(k);
  for (let k = 0; k < N; k++) next[k] = rows.includes(k) ? 0 : next[k] & ~and;
  return { masks: next, rows, cols };
}

// Gibt es eine Reihenfolge, in der alle Teile Platz finden?
export function canPlaceAll(masks, pieces) {
  if (!pieces.length) return true;
  const tried = new Set();
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i];
    if (tried.has(piece.id)) continue;
    tried.add(piece.id);
    const rest = pieces.filter((_, k) => k !== i);
    for (let r = 0; r + piece.h <= N; r++)
      for (let c = 0; c + piece.w <= N; c++)
        if (fits(masks, piece, r, c) && canPlaceAll(drop(masks, piece, r, c).masks, rest)) return true;
  }
  return false;
}

function clearsSomething(masks, piece) {
  for (let r = 0; r + piece.h <= N; r++)
    for (let c = 0; c + piece.w <= N; c++) {
      if (!fits(masks, piece, r, c)) continue;
      const d = drop(masks, piece, r, c);
      if (d.rows.length || d.cols.length) return true;
    }
  return false;
}

export function randomPiece(rng) {
  let x = rng() * TOTAL_WEIGHT;
  for (const p of PIECES) if ((x -= p.weight) < 0) return p;
  return PIECES[0];
}

// Drei neue Teile. `fairness` (0 bis 1) ist die Chance, dass sie sicher alle passen.
export function dealPieces(masks, rng, fairness = 1) {
  const helpful = rng() < 0.45 ? PIECES.filter((p) => p.weight && clearsSomething(masks, p)) : [];
  const mustFit = rng() < fairness;
  let deal;
  for (let attempt = 0; attempt < 40; attempt++) {
    deal = [randomPiece(rng), randomPiece(rng), randomPiece(rng)];
    if (helpful.length) deal[0] = helpful[(rng() * helpful.length) | 0];
    if (mustFit ? canPlaceAll(masks, deal) : deal.some((p) => fitsAnywhere(masks, p))) return shuffle(deal, rng);
  }
  // Sehr volles Feld: wenigstens kleine Teile anbieten, die passen.
  const fitting = PIECES.filter((p) => p.weight && fitsAnywhere(masks, p)).sort((a, b) => a.size - b.size);
  if (fitting.length) deal[0] = fitting[(rng() * Math.min(4, fitting.length)) | 0];
  return shuffle(deal, rng);
}

export function shuffle(list, rng) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
