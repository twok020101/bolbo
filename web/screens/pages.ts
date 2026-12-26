import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  type Block,
  type Book,
  chapterOf,
  compareSpots,
  type Spot,
  sectionAt,
  sectionOf,
  sectionsIn,
} from '../../shared/book.ts';
import type { Held } from '../book/hold.ts';
import { keepPlace, keptIn, type Mark } from '../book/kept.ts';
import { type Leaf, type Leaves, newLeaves, THE_END } from '../book/leaves.ts';
import { go, toPath } from '../route.ts';
import { still } from '../stage/motion.ts';

/** What the screen of an open book does with its pages. */

/** We never saw it turn two pages with one swipe, so nothing about its scrolling changes under a finger. */
const IS_IOS = CSS.supports('-webkit-touch-callout', 'none');

type Opened = {
  book: Book;
  part: number;
  blocks: Block[];
  lang: string;
  size: number;
  /**
   * The telling that brought someone here who has a page of their own in this book. That stays their place until they
   * read on past this section.
   */
  visit?: string;
};

/** Lays out a chapter, turns its pages, and keeps the reader's place. `onTurned` is called when they left a page. */
export function usePages({ book, part, blocks, lang, size, visit }: Opened, onTurned: () => void) {
  const chapter = chapterOf(part);
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const snaps = useRef<HTMLDivElement>(null);
  const leaves = useRef<Leaves>(undefined);
  const page = useRef(0);
  const place = useRef<Spot>(startIn(book, part));
  /** Where a page is turning to, until it is there. */
  const ahead = useRef<Spot>(undefined);
  const [leaf, setLeaf] = useState<Leaf>();
  const turned = useRef(onTurned);
  turned.current = onTurned;

  const save = (at: Spot) => {
    place.current = at;
    ahead.current = undefined;
    const n = sectionAt(book, chapter, at)?.n ?? part;
    const from = n === part ? visit : undefined;
    if (!from) keepPlace(book.id, n, at);
    history.replaceState(history.state, '', toPath({ at: 'read', story: book.id, part: n, from }));
  };
  const show = (now: number) => {
    page.current = now;
    const next = leaves.current?.leaf(now);
    setLeaf(next);
    return next?.spot ?? place.current;
  };
  /** Whatever moved the words, the reader stays with theirs. */
  const lay = () => {
    const here = leaves.current;
    // The book may be closed already: what listens here is only taken away a moment later.
    if (!here || !scroller.current?.isConnected) return;
    here.measure();
    place.current = ahead.current ?? place.current;
    const now = here.pageOf(place.current);
    here.show(now);
    const spot = show(now);
    save(place.current === THE_END ? spot : place.current);
  };

  useLayoutEffect(() => {
    if (!scroller.current || !sheet.current || !snaps.current) return;
    leaves.current ??= newLeaves(scroller.current, sheet.current, snaps.current);
    lay();
  }, [blocks, lang, size]);

  useEffect(() => {
    const [box, here] = [scroller.current, leaves.current];
    if (!box || !here) return;
    sheet.current?.querySelector('h1')?.focus({ preventScroll: true });
    const onScroll = () => {
      const now = here.now();
      if (!box.isConnected || here.isStale() || now === page.current) return;
      save(show(now));
      turned.current();
    };
    box.addEventListener('scroll', onScroll, { passive: true });
    const noMoreFingers = IS_IOS ? undefined : holdUnderFinger(box, here);
    return () => {
      box.removeEventListener('scroll', onScroll);
      noMoreFingers?.();
    };
  }, []);

  useEffect(() => {
    if (!scroller.current || !sheet.current) return;
    // The book's typeface is only asked for once there are words, and comes after them. Safari doesn't say when.
    const watcher = new ResizeObserver(() => leaves.current?.isStale() && lay());
    for (const element of [scroller.current, ...sheet.current.children]) watcher.observe(element);
    return () => watcher.disconnect();
  }, [blocks, lang, size]);

  /** Any place in the book. */
  const open = (to: number, at: Spot) => {
    if (to === chapter) {
      const now = leaves.current?.pageOf(at) ?? 0;
      leaves.current?.show(now);
      show(now);
      return save(at);
    }
    const inIt = sectionsIn(book, to);
    const n = (sectionAt(book, to, at) ?? inIt[0])?.n;
    if (n === undefined) return;
    keepPlace(book.id, n, at);
    // One press of back leaves the book, however far they read.
    go({ at: 'read', story: book.id, part: n }, { replace: true });
  };
  const turn = (by: 1 | -1) => {
    const here = leaves.current;
    if (!here) return;
    const to = here.now() + by;
    if (to < 0) open(chapter - 1, THE_END);
    else if (to >= here.count()) open(chapter + 1, [0, 0]);
    else {
      ahead.current = here.leaf(to).spot;
      here.show(to, still() ? 'instant' : 'smooth');
    }
  };

  return {
    scroller,
    sheet,
    snaps,
    leaf,
    open,
    turn,
    /** This place begins on the page that is open. */
    isHere: (spot: Spot): boolean =>
      leaf !== undefined &&
      (compareSpots(leaf.spot, spot) === 0 || (leaves.current?.isOn(page.current, spot) ?? false)),
  };
}

/** Until a swipe has ended. The end of the one before can come when the finger is down again. */
function holdUnderFinger(box: HTMLElement, leaves: Leaves): () => void {
  let isDown = false;
  const listeners = {
    touchstart() {
      isDown = true;
      leaves.hold();
    },
    touchend() {
      isDown = false;
    },
    touchcancel() {
      isDown = false;
    },
    scrollend() {
      if (!isDown) leaves.letGo();
    },
  };
  const each = Object.entries(listeners);
  for (const [name, listener] of each) box.addEventListener(name, listener, { passive: true });
  return () => {
    for (const [name, listener] of each) box.removeEventListener(name, listener);
  };
}

/** Where they left this section, or its beginning. */
function startIn(book: Book, part: number): Spot {
  const { n, at } = keptIn(book.id);
  if (n !== part || !at) return sectionOf(book, part)?.from ?? [0, 0];
  return compareSpots(at, THE_END) === 0 ? THE_END : at;
}

/** Shows which sentences are marked and which are held, without building the page again. */
export function usePaint(
  sheet: RefObject<HTMLElement | null>,
  marks: Mark[],
  held: Held | undefined,
  blocks: Block[],
): void {
  useLayoutEffect(() => {
    const marked = new Set(marks.map(({ at }) => String(at)));
    const [from, to] = held ? [held.from, held.to].sort(compareSpots) : [];
    for (const sentence of sheet.current?.querySelectorAll<HTMLElement>('[data-s]') ?? []) {
      const at: Spot = [Number(sentence.parentElement?.dataset.b), Number(sentence.dataset.s)];
      const isHeld = from && to && compareSpots(at, from) >= 0 && compareSpots(at, to) <= 0;
      sentence.toggleAttribute('data-marked', marked.has(String(at)));
      sentence.toggleAttribute('data-held', isHeld ?? false);
    }
  }, [marks, held, blocks]);
}

/** Keys that work wherever the focus is, except where a key already does something, and under a question. */
export function useKeys(keys: Record<string, () => void>): void {
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const act = latest.current[event.key];
      const isOnButton = event.target instanceof Element && event.target.closest('button, a') !== null;
      if (!act || event.metaKey || event.ctrlKey || event.altKey || (isOnButton && event.key === ' ')) return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      act();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}
