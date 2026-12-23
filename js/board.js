// Zeichnet Feld, Ablage und Effekte auf eine Leinwand und nimmt das Ziehen entgegen.
import { N, PIECES, masksOf, fitsAnywhere } from './core.js';
import { PICTURES } from './pictures.js';
import * as G from './game.js';
import { drawBlock, roundRect } from './art.js';
import { play, unlock } from './sound.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const easeOut = (t) => 1 - (1 - t) ** 3;
const back = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const clamp = (t) => Math.max(0, Math.min(1, t));

export class Board {
  constructor(canvas, onMove) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onMove = onMove;
    this.fx = [];
    this.drag = null;
    this.run = null;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', () => this.cancel());
    canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  show(run, theme) {
    this.run = run;
    this.theme = theme;
    this.fx = [];
    this.drag = null;
    this.locked = false;
    this.dealtAt = performance.now();
    this.resize();
  }

  get free() { return this.run?.mode === 'formen'; }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr;
    this.w = w;
    this.h = h;
    const n = this.free ? this.run.parts.length : 3;
    // Quer (iPad, gedrehtes Handy): Ablage rechts neben dem Feld, sonst darunter.
    this.side = w > h * 1.15;
    if (this.side) {
      const share = this.free ? 0.6 : 0.68;
      this.cell = Math.floor(Math.min((h - 24) / N, (w * share - 30) / N));
      const size = this.cell * N;
      const width = Math.min(w - size - 44, this.cell * (this.free ? 6 : 4));
      this.x = Math.round((w - size - 24 - width) / 2);
      this.y = Math.round((h - size) / 2);
      const cols = this.free ? (n > 6 ? 3 : 2) : 1;
      this.area = { x: this.x + size + 24, y: this.y, w: width, h: size, cols, rows: this.free ? Math.ceil(n / cols) : 3 };
    } else {
      const trayMin = this.free ? 0.32 : 0.26;
      this.cell = Math.floor(Math.min((w - 28) / N, (h * (1 - trayMin) - 12) / N));
      const size = this.cell * N;
      const trayH = Math.min(h - size - 30, Math.max(this.free ? 230 : 170, this.cell * (this.free ? 4 : 3)));
      this.x = Math.round((w - size) / 2);
      this.y = 10 + Math.round((h - size - 30 - trayH) * 0.3);
      const width = Math.min(w - 12, size + 20);
      const cols = this.free ? Math.max(4, Math.ceil(n / 2)) : 3;
      this.area = { x: (w - width) / 2, y: this.y + size + 16, w: width, h: trayH, cols, rows: this.free ? 2 : 1 };
    }
    this.wake();
  }

  slots() {
    const { x, y, w, h, cols, rows } = this.area;
    const n = this.free ? this.run.parts.length : 3;
    return [...Array(n)].map((_, k) => ({
      x: x + (k % cols) * (w / cols), y: y + ((k / cols) | 0) * (h / rows), w: w / cols, h: h / rows,
    }));
  }

  item(k) {
    if (!this.free) return this.run.tray[k];
    const part = this.run.parts[k];
    return part && !part.at ? part : null;
  }

  point(e) {
    const b = this.canvas.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  }

  down(e) {
    unlock();
    if (!this.run || this.locked || this.drag || this.run.state !== 'playing') return;
    const [px, py] = this.point(e);
    let k = -1;
    let from = null;
    if (this.free) {
      const r = Math.floor((py - this.y) / this.cell);
      const c = Math.floor((px - this.x) / this.cell);
      if (r >= 0 && c >= 0 && r < N && c < N) k = G.partGrid(this.run)[r * N + c];
      if (k >= 0) {
        from = this.run.parts[k].at;
        this.run.parts[k].at = null;
      }
    }
    if (k < 0) k = this.slots().findIndex((s, i) => this.item(i) && px >= s.x && px < s.x + s.w && py >= s.y - 8 && py < s.y + s.h + 8);
    if (k < 0) return;
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
    const it = this.free ? this.run.parts[k] : this.run.tray[k];
    this.drag = { k, it, piece: PIECES[it.id], px, py, from, id: e.pointerId, start: performance.now(), lift: e.pointerType === 'mouse' ? 0 : this.side ? 0.7 : Math.min(1.5, 84 / this.cell) };
    this.aim();
    play.lift();
    this.wake();
  }

  move(e) {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    [this.drag.px, this.drag.py] = this.point(e);
    this.aim();
    this.wake();
  }

  // Obere linke Ecke des gezogenen Teils. Per Finger schwebt es darüber, damit man es sieht.
  corner() {
    const { piece, px, py, lift, start } = this.drag;
    const t = easeOut(clamp((performance.now() - start) / 110));
    const s = this.cell;
    const y = lift ? py - (piece.h + lift * t) * s : py - (piece.h / 2) * s;
    return [px - (piece.w / 2) * s, y];
  }

  aim() {
    const d = this.drag;
    const s = this.cell;
    const x = d.px - (d.piece.w / 2) * s;
    const y = d.lift ? d.py - (d.piece.h + d.lift) * s : d.py - (d.piece.h / 2) * s;
    const fc = (x - this.x) / s;
    const fr = (y - this.y) / s;
    d.target = null;
    let near = 0.95;
    for (let r = Math.floor(fr) - 1; r <= Math.floor(fr) + 2; r++)
      for (let c = Math.floor(fc) - 1; c <= Math.floor(fc) + 2; c++) {
        const dist = Math.hypot(r - fr, c - fc);
        if (dist >= near) continue;
        if (!(this.free ? G.partFits(this.run, d.k, r, c) : G.canDrop(this.run, d.k, r, c))) continue;
        near = dist;
        d.target = [r, c];
      }
  }

  up(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    [d.px, d.py] = this.point(e);
    this.aim();
    this.drag = null;
    if (!d.target) {
      if (d.from) play.back();
      this.wake();
      if (this.free) this.onMove(null);
      return;
    }
    if (this.free) {
      G.setPart(this.run, d.k, d.target);
      d.piece.cells.forEach(([r, c]) => this.pop((d.target[0] + r) * N + d.target[1] + c));
      play.set();
      this.onMove({});
    } else {
      const out = G.place(this.run, d.k, ...d.target);
      this.celebrate(out, d.target, d.piece);
      this.onMove(out);
    }
    this.wake();
  }

  cancel() {
    if (this.drag?.from) this.run.parts[this.drag.k].at = this.drag.from;
    this.drag = null;
    this.wake();
  }

  pop(i, delay = 0) { this.fx.push({ kind: 'pop', i, start: performance.now() + delay, len: 170 }); }

  celebrate(out, [r, c], piece) {
    const now = performance.now();
    const mr = r + (piece.h - 1) / 2;
    const mc = c + (piece.w - 1) / 2;
    const gone = new Set(out.cleared.map((x) => x.i));
    out.set.forEach((i) => gone.has(i) || this.pop(i));
    if (out.dealt) this.dealtAt = now + 60;
    play.set();
    for (const { i, colour } of [...out.cleared, ...(out.swept || [])]) {
      const y = (i / N) | 0;
      const x = i % N;
      const start = now + Math.hypot(y - mr, x - mc) * 34;
      this.fx.push({ kind: 'gone', i, colour, start, len: 300 });
      if (calm.matches) continue;
      for (let k = 0; k < 3; k++) {
        const a = Math.random() * 6.3;
        const v = 0.6 + Math.random() * 1.5;
        this.fx.push({ kind: 'spark', x: x + 0.5, y: y + 0.5, dx: Math.cos(a) * v, dy: Math.sin(a) * v - 0.8, size: 0.07 + Math.random() * 0.09, colour, start: start + 60, len: 520 });
      }
    }
    if (out.lines) {
      play.clear(out.lines, this.run.combo);
      const words = ['', '', 'Doppelt!', 'Klasse!', 'Wahnsinn!'];
      const big = out.blank ? 'Alles leer!' : words[Math.min(out.lines, 4)];
      const x = Math.max(1.6, Math.min(N - 1.6, mc + 0.5));
      const y = Math.max(1.4, Math.min(N - 1, mr + 0.5));
      this.fx.push({ kind: 'text', text: `+${out.points}`, x, y, size: 0.78, start: now + 90, len: 950 });
      if (big) this.fx.push({ kind: 'text', text: big, x: N / 2, y: y > 2.6 ? y - 1.1 : y + 1.1, size: 0.82, start: now + 160, len: 1250 });
    }
  }

  // Runde vorbei: Feld verblasst Reihe für Reihe.
  fade() { this.fadeAt = performance.now(); this.locked = true; this.wake(); }

  // Formen gelöst: Teile nehmen die Farben des Bildes an.
  reveal() { this.revealAt = performance.now(); this.locked = true; this.wake(); }

  wake() {
    if (this.frame) return;
    this.frame = requestAnimationFrame((t) => {
      this.frame = 0;
      this.draw(performance.now());
      if (this.busy) this.wake();
    });
  }

  draw(now) {
    const { ctx, run, theme, cell: s } = this;
    if (!run || !s) return;
    this.fx = this.fx.filter((f) => now < f.start + f.len);
    const dealing = now < this.dealtAt + 420;
    const dragging = this.drag && now < this.drag.start + 140;
    if (!this.locked) this.fadeAt = this.revealAt = 0;
    const ending = (this.fadeAt && now < this.fadeAt + 900) || (this.revealAt && now < this.revealAt + 1100);
    this.busy = this.fx.length > 0 || dealing || dragging || ending;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.fillStyle = theme.panel;
    roundRect(ctx, this.x - 7, this.y - 7, s * N + 14, s * N + 14, s * 0.42);
    ctx.fill();

    const ghost = this.drag?.target ? this.ghost() : null;
    const pops = new Map(this.fx.filter((f) => f.kind === 'pop').map((f) => [f.i, f]));
    const owner = this.free ? G.partGrid(run) : null;
    const shape = this.free ? PICTURES[run.picture].cells : null;

    for (let i = 0; i < N * N; i++) {
      const x = this.x + (i % N) * s;
      const y = this.y + ((i / N) | 0) * s;
      ctx.fillStyle = theme.cell;
      if (shape && !shape[i]) {
        ctx.beginPath();
        ctx.arc(x + s / 2, y + s / 2, s * 0.05, 0, 7);
        ctx.fill();
        continue;
      }
      roundRect(ctx, x + s * 0.045, y + s * 0.045, s * 0.91, s * 0.91, s * 0.25);
      ctx.fill();
      let colour = this.free ? (owner[i] >= 0 ? run.parts[owner[i]].colour : 0) : run.grid[i];
      if (this.revealAt && shape[i]) {
        const t = clamp((now - this.revealAt - ((i / N) | 0) * 70 - (i % N) * 25) / 300);
        if (t > 0.5) colour = shape[i];
        this.block(x, y, s, colour, t > 0 && t < 1 ? Math.abs(Math.cos(t * Math.PI)) * 0.4 + 0.6 : 1);
        continue;
      }
      if (ghost?.lines.has(i)) {
        ctx.globalAlpha = 0.95;
        this.block(x, y, s, this.drag.it.colour, 1, false);
        ctx.globalAlpha = 1;
        continue;
      }
      if (ghost?.cells.has(i)) {
        ctx.globalAlpha = 0.42;
        this.block(x, y, s, this.drag.it.colour, 1);
        ctx.globalAlpha = 1;
        continue;
      }
      if (!colour) continue;
      const p = pops.get(i);
      const scale = p ? 0.82 + 0.18 * back(clamp((now - p.start) / p.len)) : 1;
      if (this.fadeAt) ctx.globalAlpha = 1 - 0.62 * clamp((now - this.fadeAt - (7 - ((i / N) | 0)) * 70) / 260);
      this.block(x, y, s, colour, scale, run.locked[i]);
      ctx.globalAlpha = 1;
    }
    this.tray(now);
    this.effects(now);
    if (this.drag) {
      const [x, y] = this.corner();
      const t = easeOut(clamp((now - this.drag.start) / 110));
      const z = s * (0.7 + 0.3 * t);
      const off = (s - z) / 2;
      for (const [r, c] of this.drag.piece.cells) this.block(x + off * this.drag.piece.w + c * z, y + off * this.drag.piece.h + r * z, z, this.drag.it.colour, 1);
    }
  }

  ghost() {
    const { k, piece, target: [r, c] } = this.drag;
    const cells = new Set(piece.cells.map(([a, b]) => (r + a) * N + c + b));
    const lines = new Set();
    if (!this.free) {
      const d = G.linesFor(this.run, k, r, c);
      for (let j = 0; j < N; j++) {
        d.rows.forEach((row) => lines.add(row * N + j));
        d.cols.forEach((col) => lines.add(j * N + col));
      }
    }
    return { cells, lines };
  }

  block(x, y, s, colour, scale = 1, locked = false) {
    const z = s * scale;
    drawBlock(this.ctx, x + (s - z) / 2, y + (s - z) / 2, z, colour, this.theme, locked);
  }

  tray(now) {
    const s = this.cell;
    const masks = this.free ? null : masksOf(this.run.grid);
    this.slots().forEach((slot, k) => {
      const it = this.item(k);
      if (!it || this.drag?.k === k) return;
      const piece = PIECES[it.id];
      const t = calm.matches ? 1 : clamp((now - this.dealtAt - k * (this.free ? 25 : 70)) / 260);
      if (t <= 0) return;
      const z = Math.min((slot.w - 10) / Math.max(piece.w, 3), (slot.h - 10) / Math.max(piece.h, 3), s * 0.66) * (0.6 + 0.4 * back(t));
      const x = slot.x + (slot.w - piece.w * z) / 2;
      const y = slot.y + (slot.h - piece.h * z) / 2;
      const dead = this.fadeAt || (masks && !fitsAnywhere(masks, piece));
      this.ctx.globalAlpha = t * (dead ? 0.32 : 1);
      for (const [r, c] of piece.cells) this.block(x + c * z, y + r * z, z, it.colour);
      this.ctx.globalAlpha = 1;
    });
  }

  effects(now) {
    const { ctx, cell: s, theme } = this;
    const texts = this.fx.filter((f) => f.kind === 'text');
    for (const f of [...this.fx.filter((f) => f.kind !== 'text'), ...texts]) {
      const t = clamp((now - f.start) / f.len);
      if (f.kind === 'gone') {
        ctx.globalAlpha = 1 - t * t;
        this.block(this.x + (f.i % N) * s, this.y + ((f.i / N) | 0) * s, s, f.colour, t < 0.25 ? 1 + t * 0.4 : 1.1 * (1 - easeOut((t - 0.25) / 0.75)));
      } else if (f.kind === 'spark' && t > 0) {
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = theme.fill[f.colour];
        ctx.beginPath();
        ctx.arc(this.x + (f.x + f.dx * t) * s, this.y + (f.y + f.dy * t + 2.2 * t * t) * s, f.size * s, 0, 7);
        ctx.fill();
      } else if (f.kind === 'text' && t > 0) {
        ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
        const pop = calm.matches ? 1 : back(clamp(t * 5));
        ctx.font = `600 ${s * f.size * pop}px DynaPuff, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = s * 0.22;
        ctx.strokeStyle = theme.panel;
        ctx.fillStyle = theme.ink;
        const y = this.y + (f.y - (calm.matches ? 0 : easeOut(t) * 0.5)) * s;
        ctx.strokeText(f.text, this.x + f.x * s, y);
        ctx.fillText(f.text, this.x + f.x * s, y);
      }
    }
    ctx.globalAlpha = 1;
  }
}
