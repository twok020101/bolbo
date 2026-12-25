/** Cuts a drawing out of its plain, light background and makes its shadow. Works on pixels alone, so it can be tested. */

export type Pixels = { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };
type Color = [red: number, green: number, blue: number];
export type Cutout = { picture: Pixels; shadow: Pixels };

/** How far a pixel may be from the background's colour and still be all background, or part of it. 0 to 255. */
const SAME = 14;
const PART = 56;
/** A closed-in place this near the background's colour is background too, seen through glasses or under an arm. */
const HOLE = 28;
/** Less removed than this means the background wasn't plain. More means the drawing went with it. */
const LEAST = 0.2;
const MOST = 0.95;

/** The same baked shadow as the puppets': half dark, on a small picture that is stretched. */
const SHADOW = { color: [74, 23, 4], alpha: 127, size: 150, margin: 18, blur: 5 } as const;

/** The background's colour: the middle value of the pixels along the edges, for each of red, green and blue. */
function backgroundOf({ data, width, height }: Pixels): Color {
  const edge: number[] = [];
  for (let x = 0; x < width; x++) edge.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) edge.push(y * width, y * width + width - 1);
  const middle = (channel: number) =>
    edge.map((i) => data[i * 4 + channel] ?? 0).sort((a, b) => a - b)[edge.length >> 1] ?? 255;
  return [middle(0), middle(1), middle(2)];
}

/** How far each pixel is from the background's colour, 0 to 255. */
function distances({ data }: Pixels, [r, g, b]: Color): Uint8ClampedArray {
  const far = new Uint8ClampedArray(data.length / 4);
  for (let i = 0, at = 0; i < far.length; i++, at += 4) {
    far[i] = Math.max(
      Math.abs((data[at] ?? 0) - r),
      Math.abs((data[at + 1] ?? 0) - g),
      Math.abs((data[at + 2] ?? 0) - b),
    );
  }
  return far;
}

/** Walks in from the edges for as long as it looks like background. Returns the pixels it reached. */
function walk(far: Uint8ClampedArray, width: number, holes: boolean): Int32Array {
  const height = far.length / width;
  const seen = new Uint8Array(far.length);
  const reached = new Int32Array(far.length);
  let found = 0;
  const visit = (i: number) => {
    if (seen[i] || (far[i] ?? 0) >= PART) return;
    seen[i] = 1;
    reached[found++] = i;
  };
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  if (holes) for (let i = 0; i < far.length; i++) if ((far[i] ?? 0) <= HOLE) visit(i);
  for (let k = 0; k < found; k++) {
    const i = reached[k] ?? 0;
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < far.length - width) visit(i + width);
  }
  return reached.subarray(0, found);
}

/** How much of each pixel is drawing, 0 to 255. Along the edge that is judged by the strongest colour next to it. */
function soften(far: Uint8ClampedArray, reached: Int32Array, width: number): Uint8ClampedArray {
  const alpha = new Uint8ClampedArray(far.length).fill(255);
  const share = (i: number) => {
    let strongest = 1;
    for (let y = -2; y <= 2; y++) {
      for (let x = -2; x <= 2; x++) strongest = Math.max(strongest, far[i + y * width + x] ?? 0);
    }
    return (far[i] ?? 0) / strongest;
  };
  for (const i of reached) {
    const off = far[i] ?? 0;
    alpha[i] = off <= SAME ? 0 : 255 * Math.min((off - SAME) / (PART - SAME), share(i));
  }
  for (const i of reached) {
    for (const next of [i - 1, i + 1, i - width, i + width]) {
      if ((far[next] ?? 0) >= PART) alpha[next] = 255 * share(next);
    }
  }
  return alpha;
}

/** Where the drawing is: the smallest box around everything that is more there than not. */
function boxOf(alpha: Uint8ClampedArray, width: number) {
  let [left, right, top, bottom] = [width, 0, Number.POSITIVE_INFINITY, 0];
  for (let i = 0; i < alpha.length; i++) {
    if ((alpha[i] ?? 0) < 128) continue;
    const x = i % width;
    const y = (i - x) / width;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = y;
  }
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/** The drawing alone. A pixel that was part background gets its own colour back, or the edge would shine. */
function lift(from: Pixels, alpha: Uint8ClampedArray, ground: Color): Pixels {
  const box = boxOf(alpha, from.width);
  const data = new Uint8ClampedArray(box.width * box.height * 4);
  for (let y = 0; y < box.height; y++) {
    for (let x = 0; x < box.width; x++) {
      const i = (box.top + y) * from.width + box.left + x;
      const to = (y * box.width + x) * 4;
      const part = (alpha[i] ?? 0) / 255;
      if (part === 0) continue;
      ground.forEach((color, channel) => {
        data[to + channel] = ((from.data[i * 4 + channel] ?? 0) - color * (1 - part)) / part;
      });
      data[to + 3] = part * 255;
    }
  }
  return { data, width: box.width, height: box.height };
}

/** One pass of a blur along every row, or every column. */
function smooth(from: Float32Array, width: number, height: number, across: boolean): Float32Array {
  const to = new Float32Array(from.length);
  const [lines, length] = across ? [height, width] : [width, height];
  const [line, step] = across ? [width, 1] : [1, width];
  const { blur } = SHADOW;
  for (let l = 0; l < lines; l++) {
    const at = (k: number) => (k >= 0 && k < length ? (from[l * line + k * step] ?? 0) : 0);
    let sum = 0;
    for (let k = -blur; k < length; k++) {
      sum += at(k + blur) - at(k - blur - 1);
      if (k >= 0) to[l * line + k * step] = sum / (blur * 2 + 1);
    }
  }
  return to;
}

/** A soft, dark shape of the drawing, with a margin for the blur to run into. */
export function shadowOf({ data, width, height }: Pixels): Pixels {
  const { color, margin } = SHADOW;
  const scale = SHADOW.size / Math.max(width, height);
  const [w, h] = [Math.round(width * scale) + margin * 2, Math.round(height * scale) + margin * 2];
  let shape: Float32Array = new Float32Array(w * h);
  for (let y = 0; y < h - margin * 2; y++) {
    const row = Math.min(height - 1, Math.floor(y / scale)) * width;
    for (let x = 0; x < w - margin * 2; x++) {
      const i = row + Math.min(width - 1, Math.floor(x / scale));
      shape[(y + margin) * w + x + margin] = data[i * 4 + 3] ?? 0;
    }
  }
  // Three plain blurs look like one round one.
  for (let pass = 0; pass < 3; pass++) shape = smooth(smooth(shape, w, h, true), w, h, false);
  const shadow = new Uint8ClampedArray(w * h * 4);
  shape.forEach((dark, i) => {
    shadow.set([...color, (dark / 255) * SHADOW.alpha], i * 4);
  });
  return { data: shadow, width: w, height: h };
}

/**
 * Undefined when too little or too much came away: then the teller's word stays on the card. `holes` also takes out
 * background that the drawing closes in, as under an arm. Only for a background colour that no drawing has.
 */
export function cutout(drawing: Pixels, holes = false): Cutout | undefined {
  const ground = backgroundOf(drawing);
  const far = distances(drawing, ground);
  const reached = walk(far, drawing.width, holes);
  const removed = reached.length / far.length;
  if (removed < LEAST || removed > MOST) return undefined;
  const picture = lift(drawing, soften(far, reached, drawing.width), ground);
  return { picture, shadow: shadowOf(picture) };
}
