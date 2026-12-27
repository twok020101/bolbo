import type { Point } from '../../shared/book.ts';
import type { Word } from './taken.ts';

/**
 * What a finger or a mouse does on a page. A finger that moves sideways turns the leaf it is on. One that rests takes the
 * word under it, and dragging adds the others up to there. A mouse takes words at once, as everywhere else.
 */

/** In milliseconds. Shorter, and it would happen to people who only rest a thumb. */
const HOLD = 400;
/** A finger or a mouse that moves less than this taps. In pixels, as everything here. */
const STEADY = { touch: 10, mouse: 5 };
/** A mouse has to be on the word, or this close to it. A finger covers more. */
const NEAR = { touch: 40, mouse: 6 };
/** How fast the finger went at the end is measured over this many milliseconds. */
const LATELY = 80;

export type Tap = {
  target: Element;
  /** Where on the paper, from 0 to 1. */
  across: number;
  isMouse: boolean;
  word?: Word;
};

export type Hands = {
  /** From the first word to the one under the finger now. `isDone` when the finger is up. */
  onTake: (first: Word, last: Word, isDone: boolean) => void;
  onTap: (tap: Tap) => void;
  drag: {
    start: (by: 1 | -1, corner: number) => void;
    /** In parts of a leaf. */
    move: (part: number) => void;
    end: (part: number, speed: number) => void;
  };
  onTurn: (by: 1 | -1) => void;
};

/** Between two lines there is a gap that belongs to no sentence. */
const GAP = 8;

function sentenceAt(x: number, y: number): HTMLElement | undefined {
  for (const aside of [0, -GAP, GAP]) {
    const sentence = document.elementFromPoint(x, y + aside)?.closest<HTMLElement>('.b-sentence');
    if (sentence) return sentence;
  }
  return undefined;
}

const WORD = /[\p{L}\p{M}\p{N}]+(?:[’'-][\p{L}\p{M}\p{N}]+)*/gu;

/** The text of a sentence, piece by piece, each with its place in it. */
export function* textsIn(sentence: HTMLElement): Generator<{ text: Text; at: number }> {
  const texts = document.createTreeWalker(sentence, NodeFilter.SHOW_TEXT);
  let at = 0;
  while (texts.nextNode()) {
    const text = texts.currentNode as Text;
    yield { text, at };
    at += text.data.length;
  }
}

/** The nearest word. The text can't be selected, so the browser won't say which one it is. */
function wordAt(x: number, y: number, near: number): Word | undefined {
  const sentence = sentenceAt(x, y);
  if (!sentence) return;
  const range = document.createRange();
  let nearest: { word: string; at: number } | undefined;
  let least = near;
  for (const { text, at } of textsIn(sentence)) {
    for (const { 0: word, index } of text.data.matchAll(WORD)) {
      range.setStart(text, index);
      range.setEnd(text, index + word.length);
      for (const { left, right, top, bottom } of range.getClientRects()) {
        const away = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
        if (away >= least) continue;
        least = away;
        nearest = { word, at: at + index };
      }
    }
  }
  if (!nearest) return;
  const { word, at } = nearest;
  const block = Number(sentence.closest<HTMLElement>('[data-b]')?.dataset.b);
  const point = (letter: number): Point => [block, Number(sentence.dataset.s), letter];
  const all = sentence.textContent;
  // What comes before the first word and after the last one belongs to them, such as quotation marks.
  const isFirst = !all.slice(0, at).match(WORD);
  const isLast = !all.slice(at + word.length).match(WORD);
  return {
    word,
    letter: at,
    from: point(isFirst ? 0 : at),
    to: point(isLast ? all.trimEnd().length : at + word.length),
  };
}

type Press = {
  x: number;
  y: number;
  isMouse: boolean;
  first?: Word;
  /** What it has turned into. */
  is: 'tap' | 'take' | 'turn' | 'nothing';
  last?: Word;
  by: 1 | -1;
  /** Where the finger was, lately. */
  way: { x: number; time: number }[];
};

/** Listens until the function it gives back is called. `leafWidth` is asked when a leaf is taken. */
export function watchHands(page: HTMLElement, leafWidth: () => number, hands: Hands): () => void {
  const over = new AbortController();
  const { signal } = over;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let press: Press | undefined;
  /** The click that follows a drag or a hold is no tap. */
  let isTap = true;

  const take = (now: Press) => {
    if (!now.first || now.is !== 'tap') return;
    now.is = 'take';
    now.last = now.first;
    hands.onTake(now.first, now.first, false);
  };

  const partOf = ({ x, by }: Press, now: number) => Math.min(1, Math.max(0, ((x - now) * by) / leafWidth()));

  const down = (event: PointerEvent) => {
    const { button, clientX: x, clientY: y, isPrimary, pointerType, timeStamp: time } = event;
    clearTimeout(timer);
    if (!isPrimary) return cancel();
    if (button) return;
    const isMouse = pointerType === 'mouse';
    const first = wordAt(x, y, isMouse ? NEAR.mouse : NEAR.touch);
    press = { x, y, isMouse, first, is: 'tap', by: 1, way: [{ x, time }] };
    isTap = true;
    const now = press;
    if (!isMouse && first) timer = setTimeout(() => take(now), HOLD);
  };

  const move = ({ clientX: x, clientY: y, isPrimary, timeStamp: time }: PointerEvent) => {
    if (!press || !isPrimary) return;
    const { is, isMouse } = press;
    if (is === 'tap') {
      const [aside, along] = [Math.abs(x - press.x), Math.abs(y - press.y)];
      if (Math.hypot(aside, along) <= (isMouse ? STEADY.mouse : STEADY.touch)) return;
      clearTimeout(timer);
      if (isMouse && press.first) take(press);
      else if (aside > along) {
        press.is = 'turn';
        press.by = x < press.x ? 1 : -1;
        const { top, height } = page.getBoundingClientRect();
        // From the middle of the page the leaf turns straight, from its corners it leans.
        hands.drag.start(press.by, Math.max(-1, Math.min(1, ((press.y - top) / height - 0.35) * 2.5)));
      } else press.is = 'nothing';
    }
    if (press.is === 'turn') {
      press.way = [...press.way.filter((step) => time - step.time < LATELY), { x, time }];
      hands.drag.move(partOf(press, x));
    }
    if (press.is === 'take' && press.first) {
      const last = wordAt(x, y, Number.POSITIVE_INFINITY);
      if (!last || String(last.from) === String(press.last?.from)) return;
      press.last = last;
      hands.onTake(press.first, last, false);
    }
  };

  const up = ({ clientX: x, isPrimary, timeStamp: time }: PointerEvent) => {
    if (!press || !isPrimary) return;
    clearTimeout(timer);
    const { is, first, last, by, way } = press;
    isTap = is === 'tap';
    if (is === 'take' && first && last) hands.onTake(first, last, true);
    if (is === 'turn') {
      const start = way.find((step) => time - step.time < LATELY);
      const speed = start && time > start.time ? ((start.x - x) * by) / (time - start.time) : 0;
      hands.drag.end(partOf(press, x), speed / leafWidth());
    }
    press = undefined;
  };

  const cancel = () => {
    clearTimeout(timer);
    if (press?.is === 'turn') hands.drag.end(0, 0);
    if (press?.is === 'take' && press.first && press.last) hands.onTake(press.first, press.last, true);
    press = undefined;
    isTap = false;
  };

  const tap = (event: MouseEvent) => {
    const { target, detail } = event;
    let { clientX: x, clientY: y } = event;
    const isMouse = 'pointerType' in event && event.pointerType === 'mouse';
    // A double click has already opened the word with its first half. Two quick taps turn two pages.
    if (!isTap || (isMouse && detail > 1) || !(target instanceof Element)) return;
    if (detail === 0) {
      // From a key: a word that has the focus.
      const box = target.getBoundingClientRect();
      [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    }
    const { left, width } = page.getBoundingClientRect();
    hands.onTap({
      target,
      across: (x - left) / width,
      isMouse,
      word: wordAt(x, y, isMouse ? NEAR.mouse : NEAR.touch),
    });
  };

  const onWindow = { signal, passive: true };
  page.addEventListener('pointerdown', down, { signal });
  // A mouse may leave the page with its button down.
  addEventListener('pointermove', move, onWindow);
  addEventListener('pointerup', up, onWindow);
  addEventListener('pointercancel', cancel, onWindow);
  page.addEventListener(
    'touchmove',
    (event) => {
      // Otherwise Chrome thinks that the page rolls on after a swipe, and the next tap only stops it. Two fingers zoom.
      if (event.touches.length === 1 && event.cancelable) event.preventDefault();
    },
    { signal, passive: false },
  );
  page.addEventListener('click', tap, { signal });
  page.addEventListener(
    'contextmenu',
    (event) => {
      if (event.shiftKey) return; // the browser's own
      event.preventDefault();
      const word = wordAt(event.clientX, event.clientY, NEAR.mouse);
      if (word && (event as PointerEvent).pointerType === 'mouse') hands.onTake(word, word, true);
    },
    { signal },
  );
  page.addEventListener('wheel', newWheel(hands.onTurn), { signal, passive: false });
  return () => {
    clearTimeout(timer);
    over.abort();
  };
}

/** One push of a wheel or one swipe on a trackpad turns one page, however long it rolls on. */
function newWheel(onTurn: Hands['onTurn']) {
  const [ENOUGH, QUIET] = [40, 120];
  let sum = 0;
  let last = 0;
  let isSpent = false;
  return (event: WheelEvent) => {
    if (event.ctrlKey) return; // zooming
    event.preventDefault();
    if (event.timeStamp - last > QUIET) {
      sum = 0;
      isSpent = false;
    }
    last = event.timeStamp;
    if (isSpent) return;
    sum += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (Math.abs(sum) < ENOUGH) return;
    isSpent = true;
    onTurn(sum > 0 ? 1 : -1);
  };
}
