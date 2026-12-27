import { comparePoints } from '../../shared/book.ts';
import { textsIn } from './hands.ts';
import type { Colour } from './kept.ts';
import type { Stretch } from './taken.ts';

/** What is painted behind the words: highlights, and what someone has taken. */

export type Band = Stretch & { colour: Colour | 'taken' };
export type Box = { left: number; top: number; right: number; bottom: number };

/** Boxes on the same line that touch or nearly do are one. */
const CLOSE = 4;

/** Where a piece of text stands, line by line, from the corner of `sheet`. */
export function boxesOf(sheet: HTMLElement, { from, to }: Stretch): Box[] {
  const origin = sheet.getBoundingClientRect();
  const range = document.createRange();
  const boxes: Box[] = [];
  for (let block = from[0]; block <= to[0]; block++) {
    for (const sentence of sheet.querySelectorAll<HTMLElement>(`[data-b="${block}"] [data-s]`)) {
      const at = Number(sentence.dataset.s);
      if (
        comparePoints([block, at, Number.MAX_SAFE_INTEGER], from) < 0 ||
        comparePoints([block, at, 0], to) >= 0
      )
        continue;
      const first = at === from[1] && block === from[0] ? from[2] : 0;
      const isLast = at === to[1] && block === to[0];
      const end = Math.min(isLast ? to[2] : Number.POSITIVE_INFINITY, sentence.textContent.length);
      for (const { text, at: start } of textsIn(sentence)) {
        const [a, b] = [Math.max(0, first - start), Math.min(text.data.length, end - start)];
        if (a >= b) continue;
        range.setStart(text, a);
        range.setEnd(text, b);
        for (const { left, top, right, bottom, width } of range.getClientRects())
          if (width > 0)
            boxes.push({
              left: left - origin.left,
              top: top - origin.top,
              right: right - origin.left,
              bottom: bottom - origin.top,
            });
      }
    }
  }
  return boxes.reduce<Box[]>((lines, box) => {
    const line = lines.at(-1);
    const middle = (box.top + box.bottom) / 2;
    const isOnIt = line && middle > line.top && middle < line.bottom && box.left <= line.right + CLOSE;
    if (!isOnIt || box.right < line.left) lines.push({ ...box });
    else {
      line.right = Math.max(line.right, box.right);
      line.top = Math.min(line.top, box.top);
      line.bottom = Math.max(line.bottom, box.bottom);
    }
    return lines;
  }, []);
}

function strip({ left, top, right, bottom }: Box, colour: string): HTMLElement {
  const strip = document.createElement('i');
  strip.dataset.colour = colour;
  strip.style.cssText = `left:${left}px;top:${top}px;width:${right - left}px;height:${bottom - top}px`;
  return strip;
}

/** Paints what a voice says on a layer of its own: the sentence, and the word in it. */
export function paintSpoken(behind: HTMLElement, sentence: Box[], word: Box[]): void {
  behind.replaceChildren(
    ...sentence.map((box) => strip(box, 'said')),
    ...word.map((box) => strip(box, 'saying')),
  );
}

/** Each stroke of the marker starts when the one before it is done. In milliseconds. */
const STROKE = 90;

/** Paints them on the empty layer `behind`. One that wasn't there before is drawn like a stroke of a marker. */
export function paint(behind: HTMLElement, sheet: HTMLElement, bands: Band[]): void {
  const before = new Set([...behind.children].map((band) => (band as HTMLElement).dataset.is));
  const isFirst = !behind.dataset.painted;
  behind.dataset.painted = '';
  behind.replaceChildren(
    ...bands.flatMap((band) => {
      const is = `${band.colour} ${band.from} ${band.to}`;
      const isNew = !isFirst && band.colour !== 'taken' && !before.has(is);
      return boxesOf(sheet, band).map((place, line) => {
        const box = strip(place, band.colour);
        box.dataset.is = is;
        if (isNew) {
          box.dataset.new = '';
          box.style.animationDelay = `${line * STROKE}ms`;
        }
        return box;
      });
    }),
  );
}
