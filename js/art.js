// Farben und Blöcke. Alle Farbwelten haben dieselbe Reihenfolge der Farbtöne
// (Rosa, Orange, Gelb, Grün, Türkis, Blau, Lila), damit die Bilder in jeder stimmen.
export const PALETTES = {
  zart: { name: 'Zart', tint: '#b7a3e6', fill: ['#f3a7b9', '#f7c19c', '#f1da87', '#b3d49c', '#94d6c8', '#9cbfea', '#c1abe6'] },
  meer: { name: 'Meer', tint: '#86bdd6', fill: ['#f0b0aa', '#e6c49c', '#f0e6a8', '#aedbae', '#83cfd0', '#86b1de', '#b3aee6'] },
  wiese: { name: 'Wiese', tint: '#a3cc92', fill: ['#eba3c3', '#f5bd92', '#efe392', '#a2cf88', '#a6dccb', '#a0c8ee', '#cda8e0'] },
  abendrot: { name: 'Abendrot', tint: '#f0a596', fill: ['#ef9a9f', '#f6b684', '#f5d99a', '#c3d08f', '#9dcbbf', '#a5b4e0', '#d0a0d2'] },
};

function mix(a, b, t) {
  const part = (hex, k) => parseInt(hex.slice(1 + k * 2, 3 + k * 2), 16);
  return `#${[0, 1, 2].map((k) => Math.round(part(a, k) * (1 - t) + part(b, k) * t).toString(16).padStart(2, '0')).join('')}`;
}

export function makeTheme(paletteKey, night) {
  const { fill, tint } = PALETTES[paletteKey] || PALETTES.zart;
  const shades = fill.map((c) => (night ? mix(c, '#2b2540', 0.1) : c));
  const base = night
    ? { page: mix('#252134', tint, 0.03), panel: mix('#312c44', tint, 0.04), cell: mix('#3e3854', tint, 0.05), ink: '#f1ecfb', soft: '#b9afd0' }
    : { page: mix('#fbfaff', tint, 0.21), panel: '#fcfbff', cell: mix('#f3f0fa', tint, 0.18), ink: '#4a3f5e', soft: '#6a5f80' };
  return {
    ...base,
    fill: [null, ...shades],
    edge: [null, ...shades.map((c) => mix(c, '#5b3f78', 0.2))],
    locked: night ? 'rgba(30,26,44,.5)' : 'rgba(255,255,255,.62)',
  };
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
}

export function drawBlock(ctx, x, y, s, colour, theme, locked = false) {
  const gap = s * 0.035;
  const w = s - gap * 2;
  const r = w * 0.27;
  ctx.fillStyle = theme.edge[colour];
  roundRect(ctx, x + gap, y + gap, w, w, r);
  ctx.fill();
  ctx.fillStyle = theme.fill[colour];
  roundRect(ctx, x + gap, y + gap, w, w * 0.92, r);
  ctx.fill();
  // Doppelstein: braucht zwei Reihen, bis er verschwindet.
  if (locked) {
    ctx.fillStyle = theme.locked;
    roundRect(ctx, x + s * 0.2, y + s * 0.18, s * 0.6, s * 0.6, s * 0.16);
    ctx.fill();
    ctx.fillStyle = theme.edge[colour];
    roundRect(ctx, x + s * 0.34, y + s * 0.32, s * 0.32, s * 0.32, s * 0.09);
    ctx.fill();
  }
}

// Startbild und App-Symbol: ein Winkel schwebt über der Lücke, in die er passt.
const STACK = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [6, 0, 0, 0, 4], [6, 6, 0, 3, 4], [2, 2, 0, 3, 3]];
const FALLING = [[0, 1], [0, 2], [1, 2], [2, 2]];
export const LOGO = { w: 5, h: 6 };
export function drawLogo(ctx, x, y, s, theme, lift = 0) {
  STACK.forEach((row, r) => row.forEach((v, c) => {
    if (v) return drawBlock(ctx, x + c * s, y + r * s, s, v, theme);
    if (r < 3) return;
    ctx.fillStyle = theme.cell;
    roundRect(ctx, x + (c + 0.05) * s, y + (r + 0.05) * s, s * 0.9, s * 0.9, s * 0.25);
    ctx.fill();
  }));
  for (const [r, c] of FALLING) drawBlock(ctx, x + c * s, y + (r - lift) * s, s, 1, theme);
}
