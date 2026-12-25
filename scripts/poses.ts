// Parts a sheet of poses into its figures. Works on pixels alone, so that it can be tested without a browser.
import { type Cutout, cutout, type Pixels, shadowOf } from '../web/stage/cutout.ts';
import type { Pose } from '../worker/make/puppets.ts';

/** From the left: which pose each figure of a sheet is. A figure that faces left is turned round. */
type Figure = { pose?: Pose; turn?: true };
export const THREE: Figure[] = [{ pose: 'stand' }, { pose: 'act' }, { pose: 'low' }];
/** The little brother stands, runs, tiptoes, and hangs his head. Nobody else needs the third. */
export const LITTLE_BROTHER: Figure[] = [{ pose: 'stand' }, { pose: 'act' }, {}, { pose: 'low', turn: true }];

/** From here on a colour is not the background's any more, 0 to 255. */
const OTHER = 40;
/** Anything narrower than this part of the sheet is a speck. */
const SPECK = 0.02;

/** The columns where something is drawn. The top of each column is background, also where that gets darker sideways. */
function drawnColumns({ data, width, height }: Pixels): boolean[] {
  return Array.from({ length: width }, (_, x) => {
    for (let y = 1; y < height; y++) {
      for (let channel = 0; channel < 3; channel++) {
        const [top = 0, here = 0] = [data[x * 4 + channel], data[(y * width + x) * 4 + channel]];
        if (Math.abs(here - top) > OTHER) return true;
      }
    }
    return false;
  });
}

/** Where each figure begins and ends. */
function spansOf(sheet: Pixels): { from: number; to: number }[] {
  const drawn = drawnColumns(sheet);
  const spans: { from: number; to: number }[] = [];
  drawn.forEach((is, x) => {
    if (is && !drawn[x - 1]) spans.push({ from: x, to: x });
    const last = spans.at(-1);
    if (is && last) last.to = x;
  });
  return spans.filter(({ from, to }) => to - from >= sheet.width * SPECK);
}

/** Some columns of a picture, in their order or from the last to the first. */
function columns({ data, width, height }: Pixels, from: number, to: number, turn?: true): Pixels {
  const wide = to - from;
  const part = new Uint8ClampedArray(wide * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < wide; x++) {
      const at = (y * width + (turn ? to - 1 - x : from + x)) * 4;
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

/** Every pose cut out, all of them with their feet on the same floor and equally high. Throws when one is missing. */
export function posesOf(sheet: Pixels, figures: Figure[]): (Cutout & { pose: Pose })[] {
  const spans = spansOf(sheet);
  if (spans.length !== figures.length) {
    throw new Error(`It has ${spans.length} figures with room between them instead of ${figures.length}`);
  }
  /** Where to cut: at the left end of the sheet, and halfway between two figures. */
  const edges = spans.map(({ from }, i) => (i ? Math.round((from + (spans[i - 1]?.to ?? 0)) / 2) : 0));
  const cut = figures.flatMap(({ pose, turn }, i) => {
    if (!pose) return [];
    const picture = cutout(columns(sheet, edges[i] ?? 0, edges[i + 1] ?? sheet.width, turn), true)?.picture;
    if (!picture) throw new Error(`“${pose}” does not come off the background`);
    return [{ pose, picture }];
  });
  const tallest = Math.max(...cut.map(({ picture }) => picture.height));
  return cut.map(({ pose, picture }) => {
    const whole = asTallAs(tallest, picture);
    return { pose, picture: whole, shadow: shadowOf(whole) };
  });
}
