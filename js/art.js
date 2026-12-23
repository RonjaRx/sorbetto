// Zeichnet Steine und das Startbild.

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
  // Ein Hauch heller nach oben, damit die Fläche leuchtet statt stumpf zu wirken.
  const glow = ctx.createLinearGradient(0, y + gap, 0, y + gap + w * 0.92);
  glow.addColorStop(0, theme.light[colour]);
  glow.addColorStop(1, theme.fill[colour]);
  ctx.fillStyle = glow;
  roundRect(ctx, x + gap, y + gap, w, w * 0.93, r);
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
