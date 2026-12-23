import { PICTURES } from './pictures.js';
import * as G from './game.js';
import { drawBlock, drawLogo, LOGO } from './art.js';
import { PALETTES, makeTheme } from './colour.js';
import { Board } from './board.js';
import { store, save, recordEnd, recordStars, nextLevel } from './store.js';
import { sound, play, unlock } from './sound.js';

const $ = (sel) => document.querySelector(sel);
const num = (n) => Math.round(n).toLocaleString('de-DE');
const dark = matchMedia('(prefers-color-scheme: dark)');
let theme;
let pictureTheme;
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
  const night = look === 'auto' ? dark.matches : look === 'nacht';
  const { palette, mix, strength } = store.settings;
  theme = makeTheme(palette, night, { mix, strength });
  pictureTheme = makeTheme(palette, night, { mix, strength, pictures: true });
  const root = document.documentElement;
  root.dataset.theme = night ? 'nacht' : 'hell';
  const vars = { page: theme.page, panel: theme.panel, cell: theme.cell, ink: theme.ink, soft: theme.soft, main: theme.fill[1], 'main-edge': theme.edge[1], 'main-ink': theme.onMain, bar: theme.fill[5], low: theme.fill[1] };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(`--${k}`, v);
  $('meta[name=theme-color]').content = theme.page;
  board.theme = run?.mode === 'formen' ? pictureTheme : theme;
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
const swatch = (colour, size = 24, locked = false) => canvasFor(size, size, (ctx) => drawBlock(ctx, 0, 0, size, colour, theme, locked));
const picture = (cells, s, solved) => canvasFor(s * 8, s * 8, (ctx) => cells.forEach((v, i) => {
  if (!v) return;
  if (!solved) ctx.globalAlpha = 0.38;
  drawBlock(ctx, (i % 8) * s, ((i / 8) | 0) * s, s, solved ? v : 7, solved ? pictureTheme : theme);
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
  const logo = $('#logo');
  const wide = matchMedia('(orientation: landscape) and (min-width: 560px)').matches;
  const big = Math.min(innerWidth, innerHeight) >= 700;
  const room = wide ? (innerHeight - 130) / (LOGO.h + 0.3) : (innerHeight - (big ? 600 : 470)) / LOGO.h;
  const s = Math.max(20, Math.min(big ? 68 : 46, Math.floor(room)));
  logo.replaceChildren(canvasFor(s * LOGO.w, s * (LOGO.h + 0.3), (ctx) => drawLogo(ctx, 0, s * 0.3, s, theme, 0.3)));
  $('#best').textContent = num(store.endlos.best);
  $('#start').textContent = store.runs.endlos ? 'Weiterspielen' : 'Endlos spielen';
  const done = (m) => Object.keys(store[m].stars).length;
  $('#sub-sammeln').textContent = `Level ${nextLevel('sammeln')}`;
  $('#sub-zeitjagd').textContent = store.zeitjagd.best ? `Rekord ${num(store.zeitjagd.best)}` : 'Gegen die Uhr';
  $('#sub-formen').textContent = `${done('formen')} von ${PICTURES.length} Bildern`;
  const icon = { sammeln: [1, 5], zeitjagd: [3, 2], formen: [7, 6] };
  for (const [m, [a, b]] of Object.entries(icon)) {
    $(`#icon-${m}`).replaceChildren(m === 'formen'
      ? picture(PICTURES.find((p) => p.name === 'Herz').cells, 6, true)
      : canvasFor(48, 48, (ctx) => (m === 'sammeln'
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
    : 'Räume die gesuchten Farben ab, bevor dir die Züge ausgehen.';
  const list = $('#level-list');
  list.className = pictures ? 'pictures' : '';
  const count = pictures ? PICTURES.length : Math.ceil((next + 5) / 20) * 20;
  list.replaceChildren(...[...Array(count)].map((_, k) => {
    const n = k + 1;
    const p = PICTURES[k];
    const solved = !!stars[n];
    // Bilder sind frei wählbar, Sammeln geht der Reihe nach.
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
    ['Zeitjagd', num(store.zeitjagd.best)], ['Sterne in Sammeln', num(sum('sammeln'))], ['Sterne in Formen', `${sum('formen')} von ${PICTURES.length * 3}`],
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
  $('#score-box').hidden = mode === 'formen' || mode === 'sammeln';
  $('#title-box').hidden = !$('#score-box').hidden;
  $('#title-box b').textContent = mode === 'formen' ? `Bild ${level}` : `Level ${level}`;
  board.show(run, mode === 'formen' ? pictureTheme : theme);
  shown = run.score;
  hud();
  tip();
  clearInterval(clock);
  if (mode === 'zeitjagd') {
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
    sammeln: `Räume so viele Steine der gesuchten Farben ab, wie oben steht.${run.locksAll ? ' Doppelsteine mit Rahmen brauchen zwei volle Reihen.' : ''}`,
    zeitjagd: 'Jede volle Reihe bringt Zeit zurück. Die Uhr startet mit dem ersten Block.',
    formen: 'Fülle die Form mit allen Teilen. Gelegte Teile kannst du wieder wegziehen.',
  }[run.mode];
  const fresh = !run.placed && !run.parts?.some((p) => p.at);
  $('#tip').textContent = fresh ? text : '';
}

function meter() {
  if (run?.mode !== 'zeitjagd') return;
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
  $('#meter').hidden = run.mode !== 'zeitjagd';
  meter();
  const combo = $('#combo');
  combo.hidden = !run.combo || run.mode === 'formen' || run.mode === 'sammeln';
  if (!combo.hidden) {
    const left = G.COMBO_GRACE - run.quiet;
    combo.replaceChildren(`Combo ×${run.combo}`, ...[0, 1, 2].map((k) => el('i', { className: k < left ? 'on' : '' })));
  }
  const order = $('#order');
  order.hidden = run.mode !== 'sammeln';
  if (!order.hidden) {
    const chip = (icon, left, name) => {
      const c = el('span', { className: `chip${left <= 0 ? ' done' : ''}` }, icon, el('b', {}, left > 0 ? String(left) : '✓'));
      c.setAttribute('aria-label', `${name}: ${left > 0 ? `noch ${left}` : 'fertig'}`);
      return c;
    };
    const chips = Object.entries(run.order).map(([c, n]) => chip(swatch(+c), n, `Farbe ${c}`));
    if (run.locksAll) chips.push(chip(swatch(6, 24, true), run.locks, 'Doppelsteine'));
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
  if (out) $('#tip').textContent = out.swept ? 'Kein Platz mehr, die untere Hälfte wurde geräumt. Das kostet 8 Sekunden.' : '';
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
      mode === 'formen' ? PICTURES[done.picture].name : 'Alles gesammelt!',
      [starRow(stars), el('p', {}, mode === 'formen'
        ? (done.hints ? `Gelöst mit ${done.hints === 1 ? 'einem Tipp' : `${done.hints} Tipps`}.` : 'Ganz ohne Tipp gelöst.')
        : `${done.moves === 1 ? 'Ein Zug' : `${done.moves} Züge`} übrig.`)],
      [last ? button('Alle Bilder', () => levels(mode), 'btn main') : button('Weiter', () => start(mode, level + 1), 'btn main'), button('Zur Übersicht', () => (last ? home() : levels(mode)))],
    ), mode === 'formen' ? 1500 : 900);
    return;
  }
  const record = mode === 'sammeln' ? (delete store.runs[mode], save(), false) : recordEnd(run);
  board.fade();
  play.lose();
  const why = { space: 'Kein Platz mehr', time: 'Zeit abgelaufen', moves: 'Keine Züge mehr' }[run.reason];
  const body = mode === 'sammeln'
    ? [el('p', {}, 'Ein paar Steine haben noch gefehlt.')]
    : [el('p', { className: 'result' }, num(done.score)), el('p', {}, record ? 'Neuer Rekord!' : `Rekord ${num(store[mode].best)}`)];
  sheetTimer = setTimeout(() => {
    if (record) play.win();
    sheet(record ? 'Neuer Highscore' : why, record ? [body[0], el('p', {}, `${why}, aber so weit warst du noch nie.`)] : body,
      [button('Nochmal', () => start(mode, level), 'btn main'), button(mode === 'sammeln' ? 'Zur Übersicht' : 'Zum Start', () => (mode === 'sammeln' ? levels(mode) : home()))]);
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
  const night = () => document.documentElement.dataset.theme === 'nacht';
  const strips = [];
  const strip = (key) => {
    const canvas = canvasFor(112, 16, () => {});
    const paint = () => {
      const ctx = canvas.getContext('2d');
      const t = makeTheme(key, night(), { mix: s.mix, strength: s.strength });
      for (let c = 1; c <= 7; c++) drawBlock(ctx, (c - 1) * 16, 0, 16, c, t);
    };
    paint();
    strips.push(paint);
    return canvas;
  };
  // Alles neu einfärben, ohne die Regler unter dem Finger auszutauschen.
  const recolour = () => {
    applyLook();
    strips.forEach((paint) => paint());
    if (run) hud();
  };
  const redraw = () => {
    if (!run) home();
    $('#sheet-body').replaceChildren(...settingsRows());
    if (!run) openSettings();
  };
  const group = (label, options, key, className = 'seg') => {
    const row = el('div', { className });
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    options.forEach(([value, ...content]) => {
      const b = button('', () => {
        s[key] = value;
        save();
        sound.on = s.sound;
        unlock();
        applyLook();
        if (key === 'sound' && value) play.clear(1, 1);
        if (run) hud();
        redraw();
        $(`[aria-label="${label}"] [aria-pressed=true]`)?.focus({ preventScroll: true });
      }, '');
      b.append(...content);
      b.setAttribute('aria-pressed', s[key] === value);
      row.append(b);
    });
    return el('div', { className: className === 'seg' ? 'setting' : 'setting tall' }, el('span', {}, label), row);
  };
  const slider = (left, right, label, value, max, set) => {
    const input = el('input', { type: 'range', min: 0, max, value });
    input.setAttribute('aria-label', label);
    input.oninput = () => { set(+input.value); recolour(); };
    input.onchange = () => { save(); if (!run) home(); };
    return el('div', { className: 'slide' }, input, el('div', { className: 'ends' }, el('small', {}, left), el('small', {}, right)));
  };
  const own = s.palette === 'eigene'
    ? [
      slider('Grundfarbe', '', 'Grundfarbe', s.mix.hue, 359, (v) => (s.mix.hue = v)),
      slider('Ton in Ton', 'Bunter', 'Vielfalt', s.mix.spread, 100, (v) => (s.mix.spread = v)),
    ] : [];
  own[0]?.classList.add('hue');
  return [
    group('Farbwelt', [...Object.entries(PALETTES).map(([key, p]) => [key, strip(key), el('b', {}, p.name)]), ['eigene', strip('eigene'), el('b', {}, 'Eigene')]], 'palette', 'palettes'),
    ...own,
    slider('Blass', 'Kräftig', 'Farbstärke von blass bis kräftig', s.strength, 100, (v) => (s.strength = v)),
    group('Helligkeit', [['auto', 'Auto'], ['hell', 'Hell'], ['nacht', 'Nacht']], 'look'),
    group('Ton', [[true, 'An'], [false, 'Aus']], 'sound'),
  ];
}
const openSettings = () => sheet('Einstellungen', settingsRows(), [button('Fertig', closeSheet, 'btn main')], closeSheet);

/* ---- Verdrahtung ---- */

$('#start').onclick = () => start('endlos', 1, true);
$('#go-zeitjagd').onclick = () => start('zeitjagd');
const openMode = (mode) => (store.runs[mode] ? start(mode, store.runs[mode].level, true) : levels(mode));
$('#go-sammeln').onclick = () => openMode('sammeln');
$('#go-formen').onclick = () => openMode('formen');
$('#go-records').onclick = records;
$('#go-settings').onclick = openSettings;
document.querySelectorAll('.to-home').forEach((b) => (b.onclick = home));
$('#leave').onclick = () => (run && (run.mode === 'sammeln' || run.mode === 'formen') ? levels(run.mode) : home());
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
  if (run?.mode === 'zeitjagd' && run.placed) pause();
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
