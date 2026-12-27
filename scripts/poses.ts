// Parts a sheet of poses into its figures. Works on pixels alone, so that it can be tested without a browser.
import type { Pose } from '../shared/story.ts';
import { type Cutout, cutout, type Pixels, shadowOf } from '../web/stage/cutout.ts';

/** From the left: which pose each figure of a sheet is. A figure that faces left is turned round. */
type Figure = { pose?: Pose; turn?: true };
export const THREE: Figure[] = [{ pose: 'stand' }, { pose: 'act' }, { pose: 'low' }];
/** The little brother stands, runs, tiptoes, and hangs his head. Nobody else needs the third. */
export const LITTLE_BROTHER: Figure[] = [{ pose: 'stand' }, { pose: 'act' }, {}, { pose: 'low', turn: true }];

/** From here on a colour is not the background's any more, 0 to 255. */
const OTHER = 40;
/** Whatever is drawn with less than this part of the biggest figure's pixels is no figure, but belongs to one. */
const LEAST = 0.25;
/** Background left beside a figure, as a part of the sheet's width. */
const MARGIN = 0.03;

/** Where something is drawn. The top of each column is background, also where that gets darker sideways. */
function drawn({ data, width, height }: Pixels): Uint8Array {
  const is = new Uint8Array(width * height);
  for (let i = width; i < is.length; i++) {
    for (let channel = 0; channel < 3; channel++) {
      const [top = 0, here = 0] = [data[(i % width) * 4 + channel], data[i * 4 + channel]];
      if (Math.abs(here - top) > OTHER) is[i] = 1;
    }
  }
  return is;
}

/** Walks from these pixels to all that `enters` lets in, the nearest first. Never from one end of a row to another. */
function spread(
  from: number[],
  width: number,
  height: number,
  enters: (to: number, from: number) => boolean,
) {
  const reached = [...from];
  for (let k = 0; k < reached.length; k++) {
    const i = reached[k] ?? 0;
    const x = i % width;
    if (x > 0 && enters(i - 1, i)) reached.push(i - 1);
    if (x < width - 1 && enters(i + 1, i)) reached.push(i + 1);
    if (i >= width && enters(i - width, i)) reached.push(i - width);
    if (i < width * (height - 1) && enters(i + width, i)) reached.push(i + width);
  }
  return reached;
}

/** The pixels of each figure, from the left. Two may reach over each other, as long as they don't touch. */
function figuresOf({ width, height, ...sheet }: Pixels): number[][] {
  const left = drawn({ width, height, ...sheet });
  const pieces: number[][] = [];
  left.forEach((_, i) => {
    const take = (to: number) => {
      const isNew = left[to] === 1;
      left[to] = 0;
      return isNew;
    };
    if (take(i)) pieces.push(spread([i], width, height, take));
  });
  const biggest = Math.max(...pieces.map(({ length }) => length));
  const middle = (piece: number[]) => piece.reduce((sum, i) => sum + (i % width), 0) / piece.length;
  return pieces.filter(({ length }) => length >= biggest * LEAST).sort((a, b) => middle(a) - middle(b));
}

/** Which figure is nearest to each pixel, so that whatever hangs loose goes with the figure it is next to. */
function nearestOf(figures: number[][], { width, height }: Pixels): Int8Array {
  const nearest = new Int8Array(width * height).fill(-1);
  figures.forEach((pixels, n) => {
    for (const i of pixels) nearest[i] = n;
  });
  spread(figures.flat(), width, height, (to, from) => {
    if (nearest[to] !== -1) return false;
    nearest[to] = nearest[from] ?? -1;
    return true;
  });
  return nearest;
}

/** The part of the sheet around one figure, with background in the place of the others. */
function alone(sheet: Pixels, nearest: Int8Array, n: number, pixels: number[], turn?: true): Pixels {
  const { data, width, height } = sheet;
  const [margin, columns] = [Math.round(width * MARGIN), pixels.map((i) => i % width)];
  const from = Math.max(0, columns.reduce((a, b) => Math.min(a, b)) - margin);
  const to = Math.min(width, columns.reduce((a, b) => Math.max(a, b)) + 1 + margin);
  const wide = to - from;
  const part = new Uint8ClampedArray(wide * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < wide; x++) {
      const column = turn ? to - 1 - x : from + x;
      const at = (nearest[y * width + column] === n ? y * width + column : column) * 4;
      part.set(data.subarray(at, at + 4), (y * wide + x) * 4);
    }
  }
  return { data: part, width: wide, height };
}

/** The same picture with room above it, so that whoever sits is not blown up to the size of whoever stands. */
function asTallAs(tallest: number, { data, width, height }: Pixels): Pixels {
  const higher = new Uint8ClampedArray(width * tallest * 4);
  higher.set(data, (tallest - height) * width * 4);
  return { data: higher, width, height: tallest };
}

/**
 * Every pose cut out, all of them with their feet on the same floor and equally high. The sheet is one of these `kinds`,
 * which differ in how many figures they have. Throws when a figure is missing.
 */
export function posesOf(sheet: Pixels, ...kinds: Figure[][]): (Cutout & { pose: Pose })[] {
  const found = figuresOf(sheet);
  const figures = kinds.find(({ length }) => length === found.length);
  if (!figures) {
    const wanted = kinds.map(({ length }) => length).join(' or ');
    throw new Error(`It has ${found.length} figures that don’t touch instead of ${wanted}`);
  }
  const nearest = nearestOf(found, sheet);
  const cut = figures.flatMap(({ pose, turn }, n) => {
    if (!pose) return [];
    const picture = cutout(alone(sheet, nearest, n, found[n] ?? [], turn), true)?.picture;
    if (!picture) throw new Error(`“${pose}” does not come off the background`);
    return [{ pose, picture }];
  });
  const tallest = Math.max(...cut.map(({ picture }) => picture.height));
  return cut.map(({ pose, picture }) => {
    const whole = asTallAs(tallest, picture);
    return { pose, picture: whole, shadow: shadowOf(whole) };
  });
}
