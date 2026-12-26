import { compareSpots, type Spot } from '../../shared/book.ts';
import { countWords } from '../../shared/sentences.ts';

/**
 * A chapter as pages side by side. The browser sets it in columns, one for each page, and scrolls and snaps by itself.
 * Places are kept as sentences, because page numbers change with the letters and the phone.
 */

/** A sentence and the page it begins on, or the page at the end of a section. */
type Start = { spot: Spot; page: number; words: number; isEnd: boolean };

/** What the foot of a page says. An end closes one stretch of pages, and the next one begins after it. */
export type Leaf = {
  /** In its stretch, from 1, and how many there are. 0 for the end itself. */
  page: number;
  of: number;
  /** Words until the end, from the top of this page. */
  wordsLeft: number;
  /** The place that is kept while this page is open. */
  spot: Spot;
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

/** `scroller` holds the text, `sheet`, and an empty layer for the places where the browser snaps. */
export function newLeaves(scroller: HTMLElement, sheet: HTMLElement, snaps: HTMLElement) {
  let width = 1;
  let height = 1;
  let length = 0;
  let count = 1;
  let starts: Start[] = [];

  /** Of all the text together. A typeface that comes late changes it, and nothing else about the page. */
  const lengthNow = () =>
    [...sheet.children].reduce((sum, child) => sum + (child as HTMLElement).offsetHeight, 0);

  const now = () => Math.min(count - 1, Math.max(0, Math.round(scroller.scrollLeft / width)));

  /** Every page can hold a scroll, or only this one and those beside it. */
  const snapAt = (page?: number) => {
    for (const [i, snap] of [...snaps.children].entries())
      (snap as HTMLElement).style.scrollSnapAlign =
        page === undefined || Math.abs(i - page) <= 1 ? '' : 'none';
  };

  /** The page that this place is on. */
  const pageOf = (spot: Spot): number =>
    starts.findLast((start) => compareSpots(start.spot, spot) <= 0)?.page ?? 0;

  return {
    now,
    pageOf,
    count: () => count,
    /** The phone was turned or the words have moved, and nothing was measured since. */
    isStale: () =>
      scroller.clientWidth !== width || scroller.clientHeight !== height || lengthNow() !== length,

    /** After anything that moves the words: letters, language, another size, a typeface that came late. */
    measure() {
      width = scroller.clientWidth || 1;
      height = scroller.clientHeight;
      sheet.style.columnWidth = `${width - parseFloat(getComputedStyle(sheet).columnGap)}px`;
      length = lengthNow();
      count = Math.max(1, Math.round(sheet.scrollWidth / width));
      snaps.replaceChildren(
        ...Array.from({ length: count }, (_, i) => {
          const snap = document.createElement('i');
          snap.style.left = `${i * width}px`;
          snap.style.width = `${width}px`;
          return snap;
        }),
      );
      const left = sheet.getBoundingClientRect().left;
      starts = [...sheet.querySelectorAll<HTMLElement>('[data-s], [data-end]')].flatMap((element) => {
        const spot = spotOf(element);
        const box = element.getClientRects()[0];
        if (!spot || !box) return [];
        const isEnd = element.dataset.end !== undefined;
        const page = Math.floor((box.left - left + 2) / width);
        return { spot, page, isEnd, words: isEnd ? 0 : countWords(element.textContent) };
      });
    },

    /**
     * A finger is on the page: one swipe turns one page. When a phone is busy, Chrome's first step after a fast swipe
     * can already be past the next page, and then it goes on to the one after that.
     */
    hold: () => snapAt(now()),
    /** Its swipe has ended. */
    letGo: () => snapAt(),

    show(page: number, how: ScrollBehavior = 'instant') {
      snapAt();
      scroller.scrollTo({ left: page * width, behavior: how });
    },

    leaf(page: number): Leaf {
      const ends = starts.filter(({ isEnd }) => isEnd).map((start) => start.page);
      const before = ends.findLast((end) => end < page) ?? -1;
      const end = ends.find((each) => each >= page) ?? count;
      // A sentence can be longer than a page. Then the page belongs to the sentence that began before it.
      const here =
        starts.find((start) => start.page === page) ?? starts.findLast((start) => start.page < page);
      return {
        page: page === end ? 0 : page - before,
        of: end - before - 1,
        wordsLeft: starts
          .filter((start) => start.page >= page && start.page < end)
          .reduce((sum, { words }) => sum + words, 0),
        spot: here?.spot ?? [0, 0],
      };
    },

    /** The place begins on this page. */
    isOn: (page: number, spot: Spot): boolean =>
      starts.some((start) => start.page === page && compareSpots(start.spot, spot) === 0),
  };
}
