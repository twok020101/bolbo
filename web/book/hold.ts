import type { Spot } from '../../shared/book.ts';

/**
 * What fingers do on a page. A swipe belongs to the browser, which moves the page with it. Holding is for the words:
 * after a moment the sentence under the finger is taken, and dragging adds the ones it passes.
 */

/** In milliseconds. Shorter, and it would happen to people who only rest a thumb. */
const HOLD = 400;
/** A finger that moves further than this swipes. In pixels, as everything here. */
const STEADY = 10;
/** How far a swipe against the first or the last page has to go. */
const PUSH = 56;

export type Held = {
  /** Where the hold began, and the sentence under the finger now. The second can come before the first. */
  from: Spot;
  to: Spot;
  /** Under the finger when it began. */
  word?: string;
};

type Hands = {
  onHold: (held: Held) => void;
  /** The finger is up, and what was held stays taken. */
  onHeld: () => void;
  /** `across` is where on the page, from 0 to 1, and `at` the sentence that is there. */
  onTap: (target: Element, across: number, at?: Spot) => void;
  /** They want to go past the first page, or the last. */
  onPast: (by: 1 | -1) => void;
};

/** Between two lines there is a gap that belongs to no sentence. In pixels. */
const GAP = 8;

function sentenceAt(x: number, y: number): HTMLElement | undefined {
  for (const aside of [0, -GAP, GAP]) {
    const sentence = document.elementFromPoint(x, y + aside)?.closest<HTMLElement>('.b-sentence');
    if (sentence) return sentence;
  }
  return undefined;
}

const spotOf = (sentence: HTMLElement): Spot => [
  Number(sentence.closest<HTMLElement>('[data-b]')?.dataset.b),
  Number(sentence.dataset.s),
];

const WORD = /[\p{L}\p{M}\p{N}]+(?:[’'-][\p{L}\p{M}\p{N}]+)*/gu;

/** The nearest word. The text can't be selected, so the browser won't say which one it is. */
function wordAt(sentence: HTMLElement, x: number, y: number): string | undefined {
  const range = document.createRange();
  const texts = document.createTreeWalker(sentence, NodeFilter.SHOW_TEXT);
  let nearest: string | undefined;
  let least = Number.POSITIVE_INFINITY;
  while (texts.nextNode()) {
    const text = texts.currentNode;
    for (const { 0: word, index } of (text.nodeValue ?? '').matchAll(WORD)) {
      range.setStart(text, index);
      range.setEnd(text, index + word.length);
      for (const { left, right, top, bottom } of range.getClientRects()) {
        const away = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
        if (away >= least) continue;
        least = away;
        nearest = word;
      }
    }
  }
  return nearest;
}

/** Listens until the function it gives back is called. */
export function watchHands(page: HTMLElement, { onHold, onHeld, onTap, onPast }: Hands): () => void {
  const over = new AbortController();
  const { signal } = over;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let held: Held | undefined;
  /** The finger did something other than tapping. */
  let moved = false;
  let start = { x: 0, y: 0, left: 0 };

  const isScrolled = () => Math.abs(page.scrollLeft - start.left) > 4;
  /** The last page can't go further on, nor the first one back. An iPhone lets them be pulled a little all the same. */
  const isStuck = (by: 1 | -1) => {
    const end = page.scrollWidth - page.clientWidth;
    const rests = (left: number) => (by > 0 ? left >= end - 1 : left <= 1);
    return rests(start.left) && rests(page.scrollLeft);
  };

  const down = ({ button, clientX: x, clientY: y }: PointerEvent) => {
    clearTimeout(timer);
    if (button) return;
    start = { x, y, left: page.scrollLeft };
    moved = false;
    held = undefined;
    const sentence = sentenceAt(x, y);
    if (!sentence) return;
    timer = setTimeout(() => {
      if (moved || isScrolled()) return;
      const spot = spotOf(sentence);
      held = { from: spot, to: spot, word: wordAt(sentence, x, y) };
      onHold(held);
    }, HOLD);
  };

  const move = (x: number, y: number) => {
    if (!held) {
      if (Math.hypot(x - start.x, y - start.y) <= STEADY) return;
      moved = true;
      clearTimeout(timer);
      return;
    }
    const sentence = sentenceAt(x, y);
    if (!sentence) return;
    const to = spotOf(sentence);
    if (to[0] === held.to[0] && to[1] === held.to[1]) return;
    held = { from: held.from, to };
    onHold(held);
  };

  /** True when something was held. */
  const up = (): boolean => {
    clearTimeout(timer);
    if (!held) return false;
    held = undefined;
    moved = true; // so that the click that follows is no tap
    onHeld();
    return true;
  };

  page.addEventListener('pointerdown', down, { signal });
  page.addEventListener(
    'pointermove',
    ({ pointerType, clientX, clientY }) => pointerType !== 'touch' && move(clientX, clientY),
    { signal },
  );
  page.addEventListener('pointerup', ({ pointerType }) => void (pointerType !== 'touch' && up()), { signal });
  page.addEventListener('pointercancel', () => clearTimeout(timer), { signal });
  page.addEventListener(
    'touchmove',
    (event) => {
      if (held && event.cancelable) event.preventDefault(); // the page stays while sentences are added
      const touch = event.touches[0];
      if (touch) move(touch.clientX, touch.clientY);
    },
    { passive: false, signal },
  );
  page.addEventListener(
    'touchend',
    (event) => {
      if (up()) return event.preventDefault();
      const touch = event.changedTouches[0];
      const pushed = touch ? start.x - touch.clientX : 0;
      const by = pushed > 0 ? 1 : -1;
      if (moved && Math.abs(pushed) > PUSH && isStuck(by)) onPast(by);
    },
    { passive: false, signal },
  );
  page.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
  page.addEventListener(
    'click',
    ({ target, clientX, clientY }) => {
      if (moved || !(target instanceof Element)) return;
      const { left, width } = page.getBoundingClientRect();
      const sentence = sentenceAt(clientX, clientY);
      onTap(target, (clientX - left) / width, sentence && spotOf(sentence));
    },
    { signal },
  );
  return () => {
    clearTimeout(timer);
    over.abort();
  };
}
