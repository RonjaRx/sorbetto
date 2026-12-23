// Farben und Blöcke. Jede Sorte hat neben der Farbe ein eigenes Zeichen,
// damit man sie auch ohne gutes Farbsehen auseinanderhält.
export const THEMES = {
  hell: {
    page: '#ece8f6', panel: '#fbfaff', cell: '#e9e4f3', ink: '#4a3f5e', soft: '#756a8b',
    mark: 'rgba(255,255,255,.72)', frost: 'rgba(236,247,255,.78)', frostLine: '#ffffff',
    fill: [null, '#f3a7b9', '#f7c19c', '#f1da87', '#b3d49c', '#94d6c8', '#9cbfea', '#c1abe6'],
    edge: [null, '#e08aa0', '#e8a77b', '#dfc263', '#98bf7f', '#74c0b0', '#7ea6d8', '#a78ed3'],
  },
  nacht: {
    page: '#272336', panel: '#322d45', cell: '#3e3854', ink: '#f1ecfb', soft: '#b3a8cb',
    mark: 'rgba(255,255,255,.5)', frost: 'rgba(214,234,250,.6)', frostLine: '#eaf5ff',
    fill: [null, '#e297aa', '#e6b08c', '#dcc678', '#a1c48b', '#82c3b6', '#8bafdb', '#b19bd8'],
    edge: [null, '#c0768a', '#c68e69', '#bba455', '#80a469', '#62a194', '#6a8fbd', '#917ab9'],
  },
};

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
}

const MARKS = [
  null,
  (c) => { for (const [x, y] of [[-0.13, -0.08], [0.13, -0.08], [0, 0.13]]) { c.beginPath(); c.ellipse(x, y, 0.045, 0.075, 0, 0, 7); c.fill(); } },
  (c) => { c.beginPath(); c.arc(0.09, 0, 0.2, 2, 4.3); c.stroke(); },
  (c) => { c.beginPath(); c.arc(0, -0.08, 0.2, 0, Math.PI); c.closePath(); c.fill(); },
  (c) => { c.rotate(0.75); c.beginPath(); c.ellipse(0, 0, 0.1, 0.2, 0, 0, 7); c.fill(); },
  (c) => { c.beginPath(); for (const y of [-0.08, 0.08]) { c.moveTo(-0.18, y); c.quadraticCurveTo(-0.09, y - 0.1, 0, y); c.quadraticCurveTo(0.09, y + 0.1, 0.18, y); } c.stroke(); },
  (c) => { c.beginPath(); c.arc(0, 0, 0.14, 0, 7); c.stroke(); },
  (c) => { for (const [x, y] of [[0, -0.15], [0.15, 0], [0, 0.15], [-0.15, 0]]) { c.beginPath(); c.arc(x, y, 0.055, 0, 7); c.fill(); } },
];

export function drawBlock(ctx, x, y, s, colour, theme, { frost = false, mark = true } = {}) {
  const gap = s * 0.035;
  const w = s - gap * 2;
  const r = w * 0.27;
  ctx.fillStyle = theme.edge[colour];
  roundRect(ctx, x + gap, y + gap, w, w, r);
  ctx.fill();
  ctx.fillStyle = theme.fill[colour];
  roundRect(ctx, x + gap, y + gap, w, w * 0.92, r);
  ctx.fill();
  if (mark && s >= 11) {
    ctx.save();
    ctx.translate(x + s / 2, y + s * 0.48);
    ctx.scale(s, s);
    ctx.fillStyle = ctx.strokeStyle = theme.mark;
    ctx.lineWidth = 0.065;
    ctx.lineCap = 'round';
    MARKS[colour](ctx);
    ctx.restore();
  }
  if (frost) {
    ctx.fillStyle = theme.frost;
    roundRect(ctx, x + gap, y + gap, w, w, r);
    ctx.fill();
    ctx.save();
    ctx.translate(x + s / 2, y + s / 2);
    ctx.strokeStyle = theme.edge[6];
    ctx.lineWidth = s * 0.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3 + Math.PI / 6;
      ctx.moveTo(-Math.cos(a) * s * 0.25, -Math.sin(a) * s * 0.25);
      ctx.lineTo(Math.cos(a) * s * 0.25, Math.sin(a) * s * 0.25);
    }
    ctx.stroke();
    ctx.restore();
  }
}

// Das Eis am Stiel aus Blöcken: Startbild und App-Symbol.
export const POP = [[0, 1, 1, 0], [1, 1, 1, 1], [2, 2, 2, 2], [2, 3, 3, 2], [3, 3, 3, 3], [5, 5, 5, 5], [5, 6, 6, 5], [7, 7, 7, 7]];
export function drawPop(ctx, x, y, s, theme, rows = POP, lift = () => 0) {
  const w = rows[0].length;
  const h = rows.length;
  ctx.fillStyle = theme.edge[2];
  roundRect(ctx, x + (w / 2 - 0.42) * s, y + (h - 0.5) * s, s * 0.84, s * 2.3, s * 0.42);
  ctx.fill();
  ctx.fillStyle = theme.fill[2];
  roundRect(ctx, x + (w / 2 - 0.42) * s, y + (h - 0.5) * s, s * 0.7, s * 2.24, s * 0.35);
  ctx.fill();
  rows.forEach((row, r) => row.forEach((v, c) => v && drawBlock(ctx, x + c * s, y + r * s - lift(r, c) * s, s, v, theme)));
}
