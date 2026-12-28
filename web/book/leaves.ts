import { compareSpots, type Spot } from '../../shared/book.ts';
import { countWords } from '../../shared/sentences.ts';

/**
 * A chapter as pages side by side. The browser sets it in columns, one for each page. A phone shows one of them at a
 * time and a laptop two, as an open book does: that is a view. Places are kept as sentences, because page numbers change
 * with the letters and the screen.
 */

/** A sentence and the page it begins on, or the page at the end of a section. */
type Start = { spot: Spot; page: number; words: number; isEnd: boolean };

/** A paragraph or a heading: the pages it stands on, and how far down the first of them it begins. */
type Piece = { element: HTMLElement; first: number; last: number; top: number };

/** What the foot of a page says. An end closes one stretch of pages, and the next one begins after it. */
export type Leaf = {
  /** In its stretch, from 1, and how many there are. 0 for the end itself. */
  page: number;
  of: number;
  /** The page beside it, when two are open and that one has words too. */
  beside?: number;
  /** Words until the end, from the top of this page. */
  wordsLeft: number;
  /** The place that is kept while this page is open. */
  spot: Spot;
  /** The first sentence that begins on a later page. */
  next: Spot;
};

/** After the last sentence of a section, and before anything else. */
export const after = ([block, sentence]: Spot): Spot => [block, sentence + 0.5];

/** A place behind everything in a chapter. */
export const THE_END: Spot = [Number.MAX_SAFE_INTEGER, 0];

const spotOf = (element: HTMLElement): Spot | undefined => {
  if (element.dataset.end) {
    const [block = 0, sentence = 0] = element.dataset.end.split('.').map(Number);
    return after([block, sentence]);
  }
  const block = element.closest<HTMLElement>('[data-b]')?.dataset.b;
  return block === undefined ? undefined : [Number(block), Number(element.dataset.s)];
};

export type Leaves = ReturnType<typeof newLeaves>;

/** `scroller` shows the text, `sheet`, and an empty layer behind it for whatever is painted behind the words. */
export function newLeaves(scroller: HTMLElement, sheet: HTMLElement, behind: HTMLElement) {
  /** Of a view, and of one page in it. */
  let width = 1;
  let page = 1;
  let height = 1;
  /** Pages in a view: reader.css knows how many fit. */
  let across = 1;
  let length = 0;
  let count = 1;
  let pages = 1;
  let starts: Start[] = [];
  let pieces: Piece[] = [];

  /** Of all the text together. A typeface that comes late changes it, and nothing else about the page. */
  const lengthNow = () =>
    [...sheet.children].reduce((sum, child) => sum + (child as HTMLElement).offsetHeight, 0);

  /** Not a whole number on a laptop, and after thirty pages that would show. */
  const widthNow = () => scroller.getBoundingClientRect().width || 1;

  const viewOf = (page: number) => Math.floor(page / across);

  /** Of two pages, the end of a section is always the right one, or "Read on" would skip a page that is in view. */
  const putEndsRight = (left: number) => {
    const blanks = [...sheet.querySelectorAll<HTMLElement>('.b-blank')];
    for (const blank of blanks) blank.hidden = true;
    if (across === 1) return;
    for (const blank of blanks) {
      const end = blank.nextElementSibling?.getBoundingClientRect();
      if (end) blank.hidden = Math.floor((end.left - left + 2) / page) % 2 === 1;
    }
  };

  return {
    now: () => Math.min(count - 1, Math.max(0, Math.round(scroller.scrollLeft / width))),
    count: () => count,
    /** Two pages lie open. */
    isSpread: () => across > 1,
    /** The view that this place is in. */
    viewWith: (spot: Spot): number =>
      viewOf(starts.findLast((start) => compareSpots(start.spot, spot) <= 0)?.page ?? 0),

    /** The view with what is this far from the left edge of all the text. */
    viewAt: (left: number): number => Math.floor((left + 2) / width),

    /** The phone was turned or the words have moved, and nothing was measured since. */
    isStale: () => widthNow() !== width || scroller.clientHeight !== height || lengthNow() !== length,

    /** After anything that moves the words: letters, language, another size, a typeface that came late. */
    measure() {
      width = widthNow();
      height = scroller.clientHeight;
      across = Number(getComputedStyle(scroller).getPropertyValue('--pages')) || 1;
      page = width / across;
      const { left, top } = sheet.getBoundingClientRect();
      putEndsRight(left);
      length = lengthNow();
      pages = Math.max(1, Math.round(sheet.scrollWidth / page));
      count = Math.ceil(pages / across);
      // So that the last view can be reached when only its left page has words.
      behind.style.width = `${count * width}px`;

      const pageAt = (x: number) => Math.floor((x - left + 2) / page);
      starts = [...sheet.querySelectorAll<HTMLElement>('[data-s], [data-end]')].flatMap((element) => {
        const spot = spotOf(element);
        const box = element.getClientRects()[0];
        if (!spot || !box) return [];
        const isEnd = element.dataset.end !== undefined;
        return { spot, page: pageAt(box.left), isEnd, words: isEnd ? 0 : countWords(element.textContent) };
      });
      pieces = [...sheet.children].flatMap((element) => {
        const boxes = element.getClientRects();
        const [first, last] = [boxes[0], boxes[boxes.length - 1]];
        if (!first || !last) return [];
        return {
          element: element as HTMLElement,
          first: pageAt(first.left),
          last: pageAt(last.left),
          top: first.top - top,
        };
      });
    },

    show(view: number) {
      scroller.scrollLeft = view * width;
    },

    /**
     * The same view once more, for a leaf of paper that turns. It has only the paragraphs that stand on it, because a
     * chapter can have a thousand. The first one is put where it is on the page, and the others follow as they do there.
     */
    copy(view: number): HTMLElement {
      const from = view * across;
      const on = pieces.filter(({ first, last }) => last >= from && first < from + across);
      const [first] = on;
      const words = sheet.cloneNode(false) as HTMLElement;
      const before = first?.element.previousElementSibling?.cloneNode(false);
      if (before instanceof HTMLElement) {
        before.hidden = true; // how a paragraph starts depends on the one before it
        words.append(before);
      }
      for (const { element } of on) words.append(element.cloneNode(true));
      const top = words.children[before ? 1 : 0];
      if (top instanceof HTMLElement && first) top.style.marginTop = `${first.top}px`;
      words.style.left = `${((first?.first ?? from) - from) * page}px`;
      for (const picture of words.querySelectorAll('img')) {
        picture.loading = 'eager';
        picture.decoding = 'sync';
      }

      const painted = behind.cloneNode(true) as HTMLElement;
      painted.style.left = `${-from * page}px`;
      const copy = scroller.cloneNode(false) as HTMLElement;
      copy.append(painted, words);
      return copy;
    },

    leaf(view: number): Leaf {
      const at = view * across;
      const ends = starts.filter(({ isEnd }) => isEnd).map((start) => start.page);
      const before = ends.findLast((end) => end < at) ?? -1;
      const end = ends.find((each) => each >= at) ?? pages;
      // A sentence can be longer than a page. Then the page belongs to the sentence that began before it.
      const here = starts.find((start) => start.page === at) ?? starts.findLast((start) => start.page < at);
      return {
        page: at === end ? 0 : at - before,
        of: end - before - 1,
        beside: across > 1 && at + 1 < end ? at + 1 - before : undefined,
        wordsLeft: starts
          .filter((start) => start.page >= at && start.page < end)
          .reduce((sum, { words }) => sum + words, 0),
        spot: here?.spot ?? [0, 0],
        next: starts.find((start) => start.page >= at + across && !start.isEnd)?.spot ?? THE_END,
      };
    },

    /** The sentences that begin in this view, in the order they are read. */
    spotsIn: (view: number): Spot[] =>
      starts.filter(({ page, isEnd }) => !isEnd && viewOf(page) === view).map(({ spot }) => spot),

    /** The place begins in this view. */
    isIn: (view: number, spot: Spot): boolean =>
      starts.some((start) => viewOf(start.page) === view && compareSpots(start.spot, spot) === 0),
  };
}
