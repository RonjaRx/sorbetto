import { FLAVOURS } from './core.js';
import { PICTURES } from './pictures.js';
import * as G from './game.js';
import { THEMES, drawBlock, drawPop } from './art.js';
import { Board } from './board.js';
import { store, save, recordEnd, recordStars, nextLevel } from './store.js';
import { sound, play, unlock } from './sound.js';

const $ = (sel) => document.querySelector(sel);
const num = (n) => Math.round(n).toLocaleString('de-DE');
const dark = matchMedia('(prefers-color-scheme: dark)');
let theme;
let run = null;
let paused = false;
let sheetTimer = 0;

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k !== null && k !== undefined));
  return node;
};
const button = (label, onclick, className = 'btn') => el('button', { type: 'button', className, onclick }, label);

/* ---- Aussehen ---- */

function applyLook() {
  const { look } = store.settings;
  const name = look === 'auto' ? (dark.matches ? 'nacht' : 'hell') : look;
  theme = THEMES[name];
  document.documentElement.dataset.theme = name;
  $('meta[name=theme-color]').content = theme.page;
  board.theme = theme;
  board.wake();
}

function canvasFor(w, h, paint) {
  const c = el('canvas');
  const dpr = Math.min(devicePixelRatio || 1, 3);
  c.width = w * dpr;
  c.height = h * dpr;
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  c.setAttribute('aria-hidden', 'true');
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  paint(ctx);
  return c;
}
const swatch = (colour, size = 24, frost = false) => canvasFor(size, size, (ctx) => drawBlock(ctx, 0, 0, size, colour, theme, { frost }));
const picture = (cells, s, solved) => canvasFor(s * 8, s * 8, (ctx) => cells.forEach((v, i) => {
  if (!v) return;
  if (!solved) ctx.globalAlpha = 0.38;
  drawBlock(ctx, (i % 8) * s, ((i / 8) | 0) * s, s, solved ? v : 7, theme, { mark: false });
}));
const starRow = (n) => {
  const row = el('span', { className: 'stars' });
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', `${n} von 3 Sternen`);
  for (let k = 0; k < 3; k++) row.append(el('i', { className: k < n ? 'on' : '' }));
  return row;
};

/* ---- Ansichten ---- */

function view(name) {
  document.querySelectorAll('.view').forEach((v) => (v.hidden = v.id !== name));
  closeSheet();
  scrollTo(0, 0);
}

function home() {
  leaveGame();
  view('home');
  const pop = $('#pop');
  const s = Math.max(17, Math.min(31, Math.floor((innerHeight - 452) / 10)));
  pop.replaceChildren(canvasFor(s * 4 + 8, s * 10, (ctx) => drawPop(ctx, 4, 0, s, theme)));
  $('#best').textContent = num(store.endlos.best);
  $('#start').textContent = store.runs.endlos ? 'Weiterspielen' : 'Endlos spielen';
  const done = (m) => Object.keys(store[m].stars).length;
  $('#sub-eisdiele').textContent = `Level ${nextLevel('eisdiele')}`;
  $('#sub-schmelzzeit').textContent = store.schmelzzeit.best ? `Rekord ${num(store.schmelzzeit.best)}` : 'Gegen die Uhr';
  $('#sub-formen').textContent = `${done('formen')} von ${PICTURES.length} Bildern`;
  const icon = { eisdiele: [1, 5], schmelzzeit: [3, 2], formen: [7, 6] };
  for (const [m, [a, b]] of Object.entries(icon)) {
    $(`#icon-${m}`).replaceChildren(m === 'formen'
      ? picture(PICTURES.find((p) => p.name === 'Herz').cells, 6, true)
      : canvasFor(48, 48, (ctx) => (m === 'eisdiele'
        ? [[0, 0, a], [1, 0, b], [0, 1, 4], [1, 1, a]].forEach(([x, y, c]) => drawBlock(ctx, x * 24, y * 24, 24, c, theme))
        : [48, 32, 18].forEach((size, k) => {
          ctx.fillStyle = [theme.edge[a], theme.fill[a], theme.panel][k];
          ctx.beginPath();
          if (k === 2) { ctx.moveTo(24, 24); ctx.arc(24, 24, 16, -Math.PI / 2, 0.4); } else ctx.arc(24, 24, size / 2, 0, 7);
          ctx.fill();
        }))));
  }
}

function levels(mode) {
  leaveGame();
  view('levels');
  const { stars } = store[mode];
  const next = nextLevel(mode);
  const pictures = mode === 'formen';
  $('#levels-title').textContent = G.MODES[mode].name;
  $('#levels-text').textContent = pictures
    ? 'Fülle die Form mit allen Teilen. Am Ende kommt das Bild zum Vorschein.'
    : 'Räume die bestellten Sorten ab, bevor dir die Züge ausgehen.';
  const list = $('#level-list');
  list.className = pictures ? 'pictures' : '';
  const count = pictures ? PICTURES.length : Math.ceil((next + 5) / 20) * 20;
  list.replaceChildren(...[...Array(count)].map((_, k) => {
    const n = k + 1;
    const p = PICTURES[k];
    const solved = !!stars[n];
    // Bilder sind frei wählbar, Eisdiele geht der Reihe nach.
    const b = button('', () => start(mode, n), `level${n === next ? ' next' : ''}`);
    b.append(pictures ? picture(p.cells, 9, solved) : el('b', {}, String(n)), pictures ? el('span', {}, solved ? p.name : `Bild ${n}`) : '', starRow(stars[n] || 0));
    b.disabled = !pictures && n > next;
    return b;
  }));
}

function records() {
  view('records');
  const e = store.endlos;
  $('#top').replaceChildren(...(e.top.length
    ? e.top.map((t) => el('li', {}, el('b', {}, num(t.score)), el('time', {}, new Date(t.date).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }))))
    : [el('li', { className: 'none' }, 'Noch keine Runde gespielt. Deine fünf besten landen hier.')]));
  const sum = (m) => Object.values(store[m].stars).reduce((a, b) => a + b, 0);
  $('#facts').replaceChildren(...[
    ['Gespielte Runden', num(e.games)], ['Beste Combo', `×${e.combo}`], ['Geräumte Reihen', num(e.lines)],
    ['Schmelzzeit', num(store.schmelzzeit.best)], ['Sterne in der Eisdiele', num(sum('eisdiele'))], ['Sterne in Formen', `${sum('formen')} von ${PICTURES.length * 3}`],
  ].flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)]));
}

/* ---- Spiel ---- */

const board = new Board($('#board'), onMove);

function start(mode, level = 1, resume = false) {
  run = (resume && store.runs[mode]) || G.newRun(mode, level);
  if (run.mode !== 'formen' && run.state === 'playing' && !G.hasMove(run)) run = G.newRun(mode, level);
  paused = false;
  view('game');
  $('#hint').hidden = mode !== 'formen';
  $('#score-box').hidden = mode === 'formen' || mode === 'eisdiele';
  $('#title-box').hidden = !$('#score-box').hidden;
  $('#title-box b').textContent = mode === 'formen' ? `Bild ${level}` : `Level ${level}`;
  board.show(run, theme);
  shown = run.score;
  hud();
  tip();
  clearInterval(clock);
  if (mode === 'schmelzzeit') {
    let last = performance.now();
    clock = setInterval(() => {
      const now = performance.now();
      if (!paused) G.tick(run, Math.min(0.5, (now - last) / 1000));
      last = now;
      meter();
      if (run.state === 'lost') {
        clearInterval(clock);
        board.cancel();
        finish();
      }
    }, 100);
  }
}
let clock = 0;
let shown = 0;
let counting = 0;

function leaveGame() {
  clearInterval(clock);
  clearTimeout(sheetTimer);
  keep();
  run = null;
}

function keep() {
  if (run && run.state === 'playing' && (run.placed || run.parts?.some((p) => p.at))) store.runs[run.mode] = run;
  save();
}

function tip() {
  const text = {
    endlos: 'Zieh einen Block aufs Feld. Volle Reihen und Spalten verschwinden.',
    eisdiele: 'Räume die Sorten von der Bestellung ab.',
    schmelzzeit: 'Jede volle Reihe bringt Zeit zurück. Die Uhr startet mit dem ersten Block.',
    formen: 'Fülle die Form mit allen Teilen. Gelegte Teile kannst du wieder wegziehen.',
  }[run.mode];
  const fresh = !run.placed && !run.parts?.some((p) => p.at);
  $('#tip').textContent = fresh ? text : '';
}

function meter() {
  if (run?.mode !== 'schmelzzeit') return;
  $('#bar').style.transform = `scaleX(${Math.min(1, run.time / G.TIME_START)})`;
  $('#bar').classList.toggle('low', run.time < 12);
  $('#seconds').textContent = `${Math.ceil(run.time)} s`;
}

function hud() {
  const best = Math.max(store[run.mode].best || 0, run.score);
  $('#record').textContent = `Rekord ${num(best)}`;
  if (!counting) {
    const step = () => {
      const gap = (run?.score ?? shown) - shown;
      shown += Math.abs(gap) < 1 ? gap : Math.sign(gap) * Math.ceil(Math.abs(gap) / 7);
      $('#score').textContent = num(shown);
      counting = gap ? requestAnimationFrame(step) : 0;
    };
    step();
  }
  $('#meter').hidden = run.mode !== 'schmelzzeit';
  meter();
  const combo = $('#combo');
  combo.hidden = !run.combo || run.mode === 'formen' || run.mode === 'eisdiele';
  if (!combo.hidden) {
    const left = G.COMBO_GRACE - run.quiet;
    combo.replaceChildren(`Combo ×${run.combo}`, ...[0, 1, 2].map((k) => el('i', { className: k < left ? 'on' : '' })));
  }
  const order = $('#order');
  order.hidden = run.mode !== 'eisdiele';
  if (!order.hidden) {
    const chip = (icon, left, name) => {
      const c = el('span', { className: `chip${left <= 0 ? ' done' : ''}` }, icon, el('b', {}, left > 0 ? String(left) : '✓'));
      c.setAttribute('aria-label', `${name}: ${left > 0 ? `noch ${left}` : 'fertig'}`);
      return c;
    };
    const chips = Object.entries(run.order).map(([c, n]) => chip(swatch(+c), n, FLAVOURS[c].name));
    if (run.iceAll) chips.push(chip(swatch(6, 24, true), run.ice, 'Eis'));
    order.replaceChildren(...chips);
    $('#title-box small').textContent = run.moves === 1 ? 'noch 1 Zug' : `noch ${run.moves} Züge`;
  }
  if (run.mode === 'formen') {
    const open = run.parts.filter((p) => !p.at).length;
    $('#title-box small').textContent = !open ? 'geschafft' : open === 1 ? 'noch 1 Teil' : `noch ${open} Teile`;
  }
}

function onMove(out) {
  if (!run) return;
  if (out) $('#tip').textContent = out.melted ? 'Kein Platz mehr, die untere Hälfte ist geschmolzen. Das kostet 8 Sekunden.' : '';
  hud();
  if (run.state === 'playing') keep();
  else finish();
}

function finish() {
  clearInterval(clock);
  const { mode, level, state } = run;
  const done = run;
  board.locked = true;
  if (state === 'won') {
    const stars = G.starsFor(run);
    recordStars(mode, level, stars);
    if (mode === 'formen') board.reveal();
    play.win();
    const last = mode === 'formen' && level >= PICTURES.length;
    sheetTimer = setTimeout(() => sheet(
      mode === 'formen' ? PICTURES[done.picture].name : 'Bestellung fertig!',
      [starRow(stars), el('p', {}, mode === 'formen'
        ? (done.hints ? `Gelöst mit ${done.hints === 1 ? 'einem Tipp' : `${done.hints} Tipps`}.` : 'Ganz ohne Tipp gelöst.')
        : `${done.moves === 1 ? 'Ein Zug' : `${done.moves} Züge`} übrig.`)],
      [last ? button('Alle Bilder', () => levels(mode), 'btn main') : button('Weiter', () => start(mode, level + 1), 'btn main'), button('Zur Übersicht', () => (last ? home() : levels(mode)))],
    ), mode === 'formen' ? 1500 : 900);
    return;
  }
  const record = mode === 'eisdiele' ? (delete store.runs[mode], save(), false) : recordEnd(run);
  board.fade();
  play.lose();
  const why = { space: 'Kein Platz mehr', time: 'Alles geschmolzen', moves: 'Keine Züge mehr' }[run.reason];
  const body = mode === 'eisdiele'
    ? [el('p', {}, 'Die Bestellung ist noch nicht ganz fertig.')]
    : [el('p', { className: 'result' }, num(done.score)), el('p', {}, record ? 'Neuer Rekord!' : `Rekord ${num(store[mode].best)}`)];
  sheetTimer = setTimeout(() => {
    if (record) play.win();
    sheet(record ? 'Neuer Highscore' : why, record ? [body[0], el('p', {}, `${why}, aber so weit warst du noch nie.`)] : body,
      [button('Nochmal', () => start(mode, level), 'btn main'), button(mode === 'eisdiele' ? 'Zur Übersicht' : 'Zum Start', () => (mode === 'eisdiele' ? levels(mode) : home()))]);
  }, 1050);
}

/* ---- Fenster ---- */

function sheet(title, body, buttons, onclose) {
  $('#sheet-title').textContent = title;
  $('#sheet-body').replaceChildren(...body);
  $('#sheet-buttons').replaceChildren(...buttons);
  const d = $('#sheet');
  d.oncancel = (e) => {
    e.preventDefault();
    onclose?.();
  };
  if (!d.open) d.showModal();
}
const closeSheet = () => $('#sheet').open && $('#sheet').close();

function pause() {
  if (!run || run.state !== 'playing' || $('#sheet').open) return;
  paused = true;
  board.cancel();
  const { mode, level } = run;
  const resume = () => { paused = false; closeSheet(); };
  sheet('Pause', settingsRows(), [
    button('Weiterspielen', resume, 'btn main'),
    button('Neu anfangen', () => { delete store.runs[mode]; start(mode, level); }),
    button('Zum Start', home),
  ], resume);
}

function settingsRows() {
  const s = store.settings;
  const group = (label, options, key) => {
    const row = el('div', { className: 'seg' });
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    options.forEach(([value, text]) => {
      const b = button(text, () => {
        s[key] = value;
        save();
        sound.on = s.sound;
        unlock();
        applyLook();
        if (key === 'sound' && value) play.clear(1, 1);
        [...row.children].forEach((x) => x.setAttribute('aria-pressed', x === b));
        if (run) hud();
        else home();
        if (!run) sheet('Einstellungen', settingsRows(), [button('Fertig', closeSheet, 'btn main')], closeSheet);
      }, '');
      b.setAttribute('aria-pressed', s[key] === value);
      row.append(b);
    });
    return el('div', { className: 'setting' }, el('span', {}, label), row);
  };
  return [group('Ton', [[true, 'An'], [false, 'Aus']], 'sound'), group('Farben', [['auto', 'Auto'], ['hell', 'Hell'], ['nacht', 'Nacht']], 'look')];
}

/* ---- Verdrahtung ---- */

$('#start').onclick = () => start('endlos', 1, true);
$('#go-schmelzzeit').onclick = () => start('schmelzzeit');
const openMode = (mode) => (store.runs[mode] ? start(mode, store.runs[mode].level, true) : levels(mode));
$('#go-eisdiele').onclick = () => openMode('eisdiele');
$('#go-formen').onclick = () => openMode('formen');
$('#go-records').onclick = records;
$('#go-settings').onclick = () => sheet('Einstellungen', settingsRows(), [button('Fertig', closeSheet, 'btn main')], closeSheet);
document.querySelectorAll('.to-home').forEach((b) => (b.onclick = home));
$('#leave').onclick = () => (run && (run.mode === 'eisdiele' || run.mode === 'formen') ? levels(run.mode) : home());
$('#pause').onclick = pause;
$('#hint').onclick = () => {
  if (!run || board.drag || run.state !== 'playing') return;
  const k = G.hint(run);
  if (k < 0) return;
  G.partGrid(run).forEach((v, i) => v === k && board.pop(i));
  play.set();
  onMove({});
  board.wake();
};
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (run?.mode === 'schmelzzeit' && run.placed) pause();
  if (run) keep();
});
addEventListener('pagehide', () => run && keep());
dark.addEventListener('change', () => { applyLook(); if (!$('#home').hidden) home(); });
addEventListener('resize', () => { if (!$('#home').hidden && !$('#sheet').open) home(); });
document.addEventListener('contextmenu', (e) => e.target.tagName === 'CANVAS' && e.preventDefault());

sound.on = store.settings.sound;
applyLook();
home();
document.fonts?.load('600 20px DynaPuff');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
