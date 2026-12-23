// Farben im OKLCH-Raum: Helligkeit, Kräftigkeit, Farbton. So wirken alle Töne
// gleich hell und sauber, und jede selbst gemischte Farbe bleibt pastellig.

// Jede Farbwelt ist eine Familie verwandter Töne. Unterscheidbar bleiben sie
// vor allem über die Helligkeit, nicht über möglichst viele verschiedene Farben.
export const PALETTES = {
  rose: { name: 'Rosé', bg: 15, fill: [[0.795, 0.1, 12], [0.862, 0.085, 52], [0.94, 0.065, 90], [0.9, 0.04, 355], [0.728, 0.1, 350], [0.835, 0.075, 315], [0.722, 0.08, 285]] },
  meer: { name: 'Meer', bg: 225, fill: [[0.937, 0.04, 190], [0.86, 0.075, 180], [0.775, 0.085, 208], [0.823, 0.065, 243], [0.71, 0.095, 258], [0.76, 0.08, 290], [0.915, 0.062, 84]] },
  salbei: { name: 'Salbei', bg: 130, fill: [[0.935, 0.065, 98], [0.889, 0.088, 128], [0.775, 0.065, 150], [0.857, 0.055, 185], [0.73, 0.06, 205], [0.855, 0.07, 65], [0.765, 0.085, 38]] },
  lavendel: { name: 'Lavendel', bg: 300, fill: [[0.925, 0.037, 320], [0.853, 0.09, 318], [0.739, 0.095, 307], [0.71, 0.108, 260], [0.835, 0.065, 250], [0.895, 0.052, 220], [0.819, 0.096, 355]] },
  abend: { name: 'Abendrot', bg: 50, fill: [[0.935, 0.07, 95], [0.87, 0.085, 70], [0.805, 0.1, 42], [0.755, 0.11, 21], [0.789, 0.09, 345], [0.715, 0.085, 310], [0.75, 0.085, 271]] },
};
export const FIRST = 'rose';
// "Formen" braucht echte Farben, damit Kaktus grün und Sonne gelb bleiben.
export const PICTURE_FILL = [[0.81, 0.095, 8], [0.855, 0.085, 58], [0.92, 0.085, 98], [0.855, 0.09, 148], [0.85, 0.07, 203], [0.775, 0.085, 258], [0.775, 0.09, 308]];

/* ---- Eigene Farbwelt: eine Grundfarbe und wie weit die Töne auseinandergehen ---- */

export const startMix = () => ({ hue: 340, spread: 35 });
export function validMix(mix) {
  const ok = (n, max) => typeof n === 'number' && n >= 0 && n <= max;
  return !!mix && ok(mix.hue, 359) && ok(mix.spread, 100);
}

const STEPS = [[0.92, 0.055], [0.79, 0.09], [0.865, 0.075], [0.735, 0.095], [0.895, 0.055], [0.825, 0.08], [0.765, 0.085]];
export function mixedFill({ hue, spread }) {
  const arc = 78 + spread * 2.2;
  return STEPS.map(([l, c], k) => [l, c, (hue + arc * (k / 6 - 0.5) + 360) % 360]);
}

// Regler "blass bis kräftig", 0 bis 100, die Mitte ist die Farbwelt wie entworfen.
export function atStrength([l, c, h], strength = 50) {
  return [l + ((50 - strength) / 50) * 0.04, c * (0.45 + (strength / 100) * 1.1), h];
}

function lab([l, c, h]) {
  const a = (h * Math.PI) / 180;
  return [l, c * Math.cos(a), c * Math.sin(a)];
}

function linear(lch) {
  const [l, a, b] = lab(lch);
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ];
}

export function hex([l, c, h]) {
  let rgb = linear([l, c, h]);
  // Außerhalb des Bildschirm-Farbraums: weniger kräftig statt verfälscht.
  while (c > 0 && rgb.some((v) => v < -0.0005 || v > 1.0005)) rgb = linear([l, (c -= 0.004), h]);
  return `#${rgb.map((v) => {
    const u = Math.min(1, Math.max(0, v));
    const s = u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055;
    return Math.round(s * 255).toString(16).padStart(2, '0');
  }).join('')}`;
}

// Kleinster Abstand zweier Steinfarben, etwa 0,05 ist noch gut zu unterscheiden.
export function closest(fill) {
  let least = Infinity;
  fill.forEach((a, i) => fill.slice(i + 1).forEach((b) => {
    const [p, q] = [lab(a), lab(b)];
    least = Math.min(least, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
  }));
  return least;
}

export function makeTheme(key, night, { mix, strength = 50, pictures = false } = {}) {
  const own = key === 'eigene' && validMix(mix);
  const palette = PALETTES[key] || PALETTES[FIRST];
  const bg = own ? mix.hue : palette.bg;
  const source = pictures ? PICTURE_FILL : own ? mixedFill(mix) : palette.fill;
  const fill = source.map((c) => atStrength(c, strength));
  const dim = night ? 0.055 : 0;
  const tone = (dl, more = 1) => [null, ...fill.map(([l, c, h]) => hex([l - dim + dl, c * more, h]))];
  // Hintergrund bewusst fast neutral, damit die Steine die Farbe tragen.
  const base = night
    ? { page: hex([0.23, 0.022, bg]), panel: hex([0.28, 0.024, bg]), cell: hex([0.335, 0.026, bg]), ink: hex([0.955, 0.01, bg]), soft: hex([0.79, 0.025, bg]) }
    : { page: hex([0.962, 0.012, bg]), panel: hex([0.995, 0.003, bg]), cell: hex([0.938, 0.013, bg]), ink: hex([0.36, 0.045, bg]), soft: hex([0.5, 0.035, bg]) };
  return {
    ...base,
    fill: tone(0),
    light: tone(0.028, 0.85),
    edge: tone(-0.085, 1.1),
    onMain: hex([0.31, 0.06, fill[0][2]]),
    locked: night ? 'rgba(30,26,44,.5)' : 'rgba(255,255,255,.62)',
  };
}
