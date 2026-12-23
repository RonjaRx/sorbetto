import test from 'node:test';
import assert from 'node:assert/strict';
import { N, PIECES, rngFrom, masksOf, fits, drop, canPlaceAll, dealPieces } from '../js/core.js';
import { PICTURES, cutPicture } from '../js/pictures.js';
import * as G from '../js/game.js';
import * as C from '../js/colour.js';

const bar = PIECES.find((p) => p.w === 4 && p.h === 1);
const dot = PIECES.find((p) => p.size === 1);

test('volle Reihe und Spalte werden zusammen geräumt', () => {
  const run = G.newRun('endlos', 1, rngFrom(1));
  for (let k = 0; k < N; k++) if (k !== 3) { run.grid[3 * N + k] = 1; run.grid[k * N + 3] = 2; }
  run.tray = [{ id: dot.id, colour: 4 }, { id: dot.id, colour: 4 }, null];
  const out = G.place(run, 0, 3, 3);
  assert.equal(out.lines, 2);
  assert.equal(out.cleared.length, 15);
  assert.ok(out.blank);
  assert.equal(run.score, 1 + 30 + 200);
});

test('belegte Felder und der Rand werden abgelehnt', () => {
  const run = G.newRun('endlos', 1, rngFrom(1));
  run.tray = [{ id: bar.id, colour: 1 }, null, null];
  run.grid[0] = 1;
  assert.equal(G.place(run, 0, 0, 0), null);
  assert.equal(G.place(run, 0, 0, 5), null);
  assert.equal(run.score, 0);
});

test('Combo wächst und endet nach drei Zügen ohne Reihe', () => {
  const run = G.newRun('endlos', 1, rngFrom(1));
  const half = () => { for (let c = 0; c < 4; c++) run.grid[c] = 1; run.tray[0] = { id: bar.id, colour: 1 }; };
  run.grid[63] = 1;
  half(); G.place(run, 0, 0, 4); half(); G.place(run, 0, 0, 4);
  assert.equal(run.combo, 2);
  for (let k = 0; k < 3; k++) { run.tray[0] = { id: dot.id, colour: 1 }; G.place(run, 0, 4, k * 2); }
  assert.equal(run.combo, 0);
});

test('Doppelstein öffnet sich beim ersten Mal und verschwindet beim zweiten', () => {
  const run = G.newRun('sammeln', 5, rngFrom(1));
  run.grid.fill(0); run.locked.fill(0); run.grid[40] = 1; run.locks = 1;
  for (let c = 0; c < 4; c++) run.grid[c] = 1;
  run.locked[0] = 1; run.tray[0] = { id: bar.id, colour: 1 };
  const out = G.place(run, 0, 0, 4);
  assert.deepEqual(out.unlocked, [0]);
  assert.equal(run.grid[0], 1);
  assert.equal(run.locks, 0);
  assert.equal(out.cleared.length, 7);
});

test('kein Platz mehr beendet Endlos, Zeitjagd räumt stattdessen die Hälfte', () => {
  for (const mode of ['endlos', 'zeitjagd']) {
    const run = G.newRun(mode, 1, rngFrom(1));
    for (let i = 0; i < 64; i++) run.grid[i] = ((i >> 3) + i) % 2 ? 1 : 0;
    run.tray = [{ id: dot.id, colour: 1 }, { id: bar.id, colour: 1 }, null];
    const out = G.place(run, 0, 0, 0, rngFrom(2));
    if (mode === 'endlos') assert.equal(run.state, 'lost');
    else { assert.equal(run.state, 'playing'); assert.ok(out.swept.length); assert.ok(G.hasMove(run)); }
  }
});

test('faire Auswahl passt immer vollständig', () => {
  const rng = rngFrom(5);
  for (let k = 0; k < 150; k++) {
    const grid = [...Array(64)].map(() => (rng() < 0.45 ? 1 : 0));
    const masks = masksOf(grid);
    assert.ok(canPlaceAll(masks, dealPieces(masks, rng, 1)));
  }
});

test('jedes Bild lässt sich mit seinen Teilen genau füllen', () => {
  for (let level = 1; level <= PICTURES.length * 3; level++) {
    const run = G.newRun('formen', level);
    assert.ok(run.parts.length <= 12, `${PICTURES[run.picture].name}: ${run.parts.length} Teile`);
    run.parts.forEach((p, k) => { assert.ok(G.partFits(run, k, ...p.home)); G.setPart(run, k, p.home); });
    assert.equal(run.state, 'won');
    const filled = G.partGrid(run).filter((v) => v >= 0).length;
    assert.equal(filled, PICTURES[run.picture].cells.filter(Boolean).length);
  }
});

test('Tipps lösen jedes Bild, auch wenn Teile falsch liegen', () => {
  const run = G.newRun('formen', 4);
  outer: for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (G.partFits(run, 0, r, c)) { G.setPart(run, 0, [r, c]); break outer; }
  for (let k = 0; k < 40 && run.state === 'playing'; k++) G.hint(run);
  assert.equal(run.state, 'won');
});

test('Sammeln-Level haben keine fertige Reihe', () => {
  for (let lv = 1; lv <= 80; lv++) {
    const { grid, order, moves } = G.orderLevel(lv);
    const m = masksOf(grid);
    assert.ok(m.every((x) => x !== 255) && m.reduce((a, b) => a & b, 255) === 0);
    assert.ok(moves > 10 && Object.values(order).every((n) => n > 0));
  }
});

test('Farbwelten, eigene Mischungen und der Stärkeregler bleiben unterscheidbar', () => {
  const least = (fill, strength) => C.closest(fill.map((c) => C.atStrength(c, strength)));
  for (const [key, p] of Object.entries(C.PALETTES)) {
    assert.ok(least(p.fill, 50) > 0.05, `${key}: ${least(p.fill, 50)}`);
    assert.ok(least(p.fill, 0) > 0.038, `${key} blass: ${least(p.fill, 0)}`);
  }
  for (let hue = 0; hue < 360; hue += 15)
    for (const spread of [0, 50, 100]) assert.ok(least(C.mixedFill({ hue, spread }), 50) > 0.045, `${hue}/${spread}: ${least(C.mixedFill({ hue, spread }), 50)}`);
  assert.ok(C.validMix(C.startMix()) && !C.validMix({ bg: 1, fill: [] }) && !C.validMix(null));
  for (const night of [true, false]) assert.match(C.makeTheme('eigene', night, { mix: C.startMix(), strength: 100 }).fill[7], /^#[0-9a-f]{6}$/);
});
