// Watch next grid geometry: whole rows fill the player, and when more wait below, a sliver of the next row shows.
// Pure: (list box, tile count) → columns and row height. The CSS reads them as --cols, --row and --gap; the list
// pads its sides and bottom by the gap and its top by TOP.

export type Fit = { cols: number; rows: number; row: number; gap: number };

/** Height of a tile's text: gap, two title lines, one channel line (the padded text-only tile is taller). */
const TEXT = { image: 58, plain: 74 };
/** The width a tile likes and the least it reads at. Wider is fine once every video is on the first page. */
const WIDTH = { image: { ideal: 168, min: 104 }, plain: { ideal: 240, min: 150 } };
/** How much of the next row shows under the last whole one. */
const PEEK = 22;
/** Thumbnails are cropped (never squeezed) to make rows whole, within these bounds of 16:9. Text only grows. */
const STRETCH = { image: { min: 0.82, max: 1.3 }, plain: { min: 1, max: 1.3 } };
/** With every video on the first page, rows grow this far past their natural height to use the room. */
const FILL = 1.15;
const MAX_COLS = 8;
const TOP = 4;

/** `count` Infinity: a list that goes on. */
export function fitGrid(outer: number, tall: number, count: number, images: boolean): Fit {
  const gap = outer < 420 ? 8 : outer < 900 ? 12 : 16;
  const width = Math.max(1, outer - 2 * gap);
  const height = Math.max(1, tall - TOP);
  const text = images ? TEXT.image : TEXT.plain;
  const { ideal, min } = images ? WIDTH.image : WIDTH.plain;
  const bounds = images ? STRETCH.image : STRETCH.plain;
  // No whole-row fit (a very small player): tiles at their natural size, scrolling freely.
  const plain = Math.max(1, Math.round((width + gap) / (ideal + gap)));
  const tile = (width - gap * (plain - 1)) / plain;
  let best: Fit = {
    cols: plain,
    rows: 1,
    row: Math.round((images ? (tile * 9) / 16 : 0) + text),
    gap,
  };
  let bestCost = Infinity;
  for (let cols = 1; cols <= MAX_COLS; cols++) {
    const w = (width - gap * (cols - 1)) / cols;
    if (cols > 1 && w < min) break;
    const thumb = images ? (w * 9) / 16 : 0;
    const natural = thumb + text;
    const total = Math.max(1, Math.ceil(count / cols));
    const about = (height - PEEK) / (natural + gap);
    for (const wanted of [Math.floor(about), Math.ceil(about)]) {
      const rows = Math.min(total, Math.max(1, wanted));
      const all = rows >= total;
      // Every video fits: rows share the height. Otherwise they stop short of the bottom by the peek.
      const share = (all ? height : height - PEEK) / rows - gap;
      const most = images ? thumb * FILL + text : text * FILL;
      const row = all ? Math.min(share, most) : share;
      const s = images ? (row - text) / thumb : row / text;
      if (s < bounds.min || s > bounds.max) continue;
      const unused = all ? Math.max(0, 1 - (rows * (row + gap)) / height) : 0;
      const size = w < ideal ? Math.log(ideal / w) : all && images ? 0 : Math.log(w / ideal);
      const shown = Math.min(count, cols * rows);
      const few = Math.max(0, Math.min(12, count) - shown) / 12;
      const cost = 2 * Math.abs(Math.log(s)) + size + unused + few;
      if (cost < bestCost) {
        bestCost = cost;
        best = { cols, rows, row: Math.floor(row), gap };
      }
    }
  }
  return best;
}
