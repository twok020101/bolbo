/** Finds out how far a photographed page leans, so that its lines can be made level before Sarvam reads them. */

/** In degrees. Whoever leans the phone further than this did it on purpose, or it is no page. */
const MOST = 12;
/** Ink is this much darker than the paper around it. */
const INK = 0.82;
/** How much sharper the lines must stand out at the best angle than at the usual one. */
const CLEARLY = 1.5;

/**
 * How many degrees the lines of print go down to the right, or 0 when no lines stand out. `grey` has the brightness of
 * each dot, row after row. About 700 dots on the longer side are enough.
 */
export function leanOf(grey: Uint8Array, width: number, height: number): number {
  const ink = inkOf(grey, width, height);
  const sharp = (degrees: number) => sharpness(ink, height, width, Math.tan((degrees * Math.PI) / 180));
  const rough = angles(-MOST, MOST, 0.5).map((at) => ({ at, sharp: sharp(at) }));
  const best = rough.reduce((a, b) => (b.sharp > a.sharp ? b : a));
  const usual = rough.map((a) => a.sharp).toSorted((a, b) => a - b)[rough.length >> 1] ?? 0;
  if (best.sharp <= usual * CLEARLY) return 0;
  return angles(best.at - 0.4, best.at + 0.4, 0.1).reduce((a, b) => (sharp(b) > sharp(a) ? b : a));
}

const angles = (from: number, to: number, step: number): number[] =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

/** Where the ink is: x and y in turn. Each dot is compared with what is around it, so a shadow is no ink. */
function inkOf(grey: Uint8Array, width: number, height: number): Uint16Array {
  const wide = width + 1;
  /** The sum of all dots above and to the left. */
  const sums = new Float64Array(wide * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += grey[y * width + x] ?? 0;
      sums[(y + 1) * wide + x + 1] = (sums[y * wide + x + 1] ?? 0) + row;
    }
  }
  const reach = Math.max(4, Math.round(Math.max(width, height) / 50));
  const ink: number[] = [];
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - reach) * wide;
    const bottom = Math.min(height, y + reach + 1);
    const rows = bottom - top / wide;
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - reach);
      const right = Math.min(width, x + reach + 1);
      const sum =
        (sums[bottom * wide + right] ?? 0) -
        (sums[top + right] ?? 0) -
        (sums[bottom * wide + left] ?? 0) +
        (sums[top + left] ?? 0);
      if ((grey[y * width + x] ?? 0) < (INK * sum) / (rows * (right - left))) ink.push(x, y);
    }
  }
  return Uint16Array.from(ink);
}

/** High when rows full of ink stand next to empty ones, as they do when we look along the lines of print. */
function sharpness(ink: Uint16Array, height: number, width: number, slope: number): number {
  const before = Math.ceil(Math.abs(slope) * width);
  const rows = new Uint32Array(height + 2 * before + 2);
  for (let i = 0; i < ink.length; i += 2) {
    const row = Math.round((ink[i + 1] ?? 0) - (ink[i] ?? 0) * slope) + before;
    rows[row] = (rows[row] ?? 0) + 1;
  }
  return rows.reduce((sum, count, i) => sum + (count - (rows[i - 1] ?? 0)) ** 2, 0);
}
