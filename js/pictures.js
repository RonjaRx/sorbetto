// Bilder für "Formen". Buchstaben stehen für die Sorten aus core.js.
import { PIECES, N, rngFrom, shuffle, FLAVOURS } from './core.js';

const RAW = {
  Mond: '..LLLL..|.LLLL...|LLLL....|LLL.....|LLL.....|LLLL....|.LLLL...|..LLLL..',
  Kaktus: '...GG...|.G.GG.G.|.GGGGGG.|...GG...|...GG...|.PPPPPP.|..PPPP..|..PPPP..',
  Krone: 'L..LL..L|LL.LL.LL|LLLLLLLL|LSLBBLSL|LLLLLLLL',
  Blume: '..SS.SS.|..SSLSS.|...LLL..|..SSLSS.|..SS.SS.|....G...|..GGGG..|....G...',
  Pilz: '..SSSS..|.SSLSSS.|SSSSSLSS|SLSSSSSS|...PP...|...PP...|..PPPP..',
  Katze: 'V.....V.|VV...VV.|VVVVVVV.|VBVVVBV.|VVVSVVV.|.VVVVV..',
  Fisch: 'B...BB..|BB.BBBB.|BBBBBLBB|BBBBBBBB|BB.BBBB.|B...BB..',
  Kirschen: '...GGG..|...G.G..|..GG.GG.|.SSS.SSS|.SSS.SSS|.SSS.SSS',
  Ente: '..LLL...|..LBLPP.|..LLL...|L.LLL...|LLLLLLL.|LLLLLLL.|.LLLLL..',
  Tannenbaum: '...LL...|..GGGG..|.GGGGGG.|..GGGG..|.GGSGGG.|GGGGGLGG|...PP...',
  Eiswaffel: '..SSSS..|.SSSSSS.|.VVVVVV.|.VVVVVV.|.PPPPPP.|..PPPP..|..PPPP..|...PP...',
  Segelboot: '...S....|...SS...|...SSS..|...SSSS.|...P....|.PPPPPP.|..PPPP..|BBBBBBBB',
  Herz: '.SS..SS.|SSSSSSSS|SSSSSSSS|SSSSSSSS|.SSSSSS.|..SSSS..|...SS...',
  Regenbogen: '..SSSS..|.SPPPPS.|SPLLLLPS|SPLGGLPS|SPLGGLPS|SPL..LPS',
  Apfel: '....GG..|...GG...|.SSSSSS.|SSSSSSSS|SSSSSSSS|SSSSSSSS|.SSSSSS.|..SSSS..',
  Schmetterling: 'VV....VV|VVV..VVV|VSVBBVSV|VVVBBVVV|..VBBV..|VVVBBVVV|VV....VV',
  Haus: '...SS...|..SSSS..|.SSSSSS.|SSSSSSSS|.LLLLLL.|.LBLLGL.|.LLLLGL.|.LLLLGL.',
  Geschenk: '.SS..SS.|..SSSS..|VVVSSVVV|VVVSSVVV|SSSSSSSS|VVVSSVVV|VVVSSVVV',
};

const colourOf = Object.fromEntries(FLAVOURS.map((f, i) => [f?.key, i]));

export const PICTURES = Object.entries(RAW).map(([name, text]) => {
  const rows = text.split('|');
  const top = (N - rows.length) >> 1;
  const cells = new Array(N * N).fill(0);
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch !== '.') cells[(r + top) * N + c] = colourOf[ch];
  }));
  return { name, cells };
});

// Zerlegt ein Bild zufällig, aber immer gleich je Startwert, in Teile.
export function cutPicture(cells, seed) {
  const rng = rngFrom(seed * 2654435761);
  let best = null;
  for (let run = 0; run < 60; run++) {
    const cut = cutOnce(cells, rng);
    if (!cut) continue;
    const small = cut.filter((p) => p.piece.size < 3).length;
    const cost = cut.length + small * 2;
    if (!best || cost < best.cost) best = { cut, cost };
  }
  return shuffle(best.cut, rng);
}

function cutOnce(cells, rng) {
  const open = cells.map((v) => (v ? 1 : 0));
  const parts = [];
  for (let i = 0; i < N * N; i++) {
    if (!open[i]) continue;
    const r = (i / N) | 0;
    const c = i % N;
    const options = [];
    for (const piece of PIECES) {
      const c0 = c - piece.cells[0][1];
      const ok = piece.cells.every(([dr, dc]) => {
        const y = r + dr;
        const x = c0 + dc;
        return y < N && x >= 0 && x < N && open[y * N + x];
      });
      if (ok && piece.size < 9) options.push({ piece, c0, pull: piece.size ** 2 * (0.4 + rng()) });
    }
    options.sort((a, b) => b.pull - a.pull);
    const pick = options[0];
    if (!pick) return null;
    pick.piece.cells.forEach(([dr, dc]) => (open[(r + dr) * N + pick.c0 + dc] = 0));
    parts.push({ piece: pick.piece, r, c: pick.c0 });
  }
  return parts;
}
