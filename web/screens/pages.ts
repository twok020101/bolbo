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
import { keepEnd } from '../book/again.ts';
import { type Flip, newFlip } from '../book/flip.ts';
import { lookAhead } from '../book/guests.ts';
import { keepPlace, keptIn } from '../book/kept.ts';
import { type Leaf, type Leaves, newLeaves, THE_END } from '../book/leaves.ts';
import { go, toPath } from '../route.ts';
import { still } from '../stage/motion.ts';

/** What the screen of an open book does with its pages. */

type By = 1 | -1;

type Opened = {
  book: Book;
  part: number;
  blocks: Block[];
  lang: string;
  size: number;
  /** Where the bookmarks of this chapter are. */
  bookmarks: Spot[];
  /**
   * The telling that brought someone here who has a page of their own in this book. That stays their place until they
   * read on past this section.
   */
  visit?: string;
};

/** A leaf that a finger holds: the view it came from and the one it leads to. Without `to`, the chapter ends there. */
type InHand = { by: By; from: number; to?: number; flip?: Flip };

/** A leaf that far over falls to the other side by itself, and a slower finger lets it fall back. */
const HALF = 0.32;
/** Of a leaf, in a millisecond. */
const FAST = 0.0009;
/** How far a leaf lifts when there is nothing under it in this chapter. */
const HARDLY = 0.22;

/** The last pages of the chapter they just left. The next chapter lets them turn over to its own. */
let left: { by: By; copy: HTMLElement; at: number } | undefined;
/** In milliseconds. A chapter that took longer to come just stands there. */
const SOON = 1200;

/** Lays out a chapter, turns its pages, and keeps the reader's place. `onTurned` is called when they left a page. */
export function usePages({ book, part, blocks, lang, size, bookmarks, visit }: Opened, onTurned: () => void) {
  const chapter = chapterOf(part);
  const paper = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const behind = useRef<HTMLDivElement>(null);
  /** Another such layer, for what a voice says. */
  const spoken = useRef<HTMLDivElement>(null);
  const leaves = useRef<Leaves>(undefined);
  const view = useRef(0);
  const place = useRef<Spot>(startIn(book, part));
  /** The view that a voice reads. */
  const heard = useRef(-1);
  /** The leaf that turns now, and the one in someone's hand. */
  const turning = useRef<Flip>(undefined);
  const hand = useRef<InHand>(undefined);
  const [leaf, setLeaf] = useState<Leaf>();
  /** What can be seen under a leaf that a finger holds. */
  const [under, setUnder] = useState<number>();
  /** Counts how often the words were laid out, for what is painted behind them. */
  const [laid, setLaid] = useState(0);
  const turned = useRef(onTurned);
  turned.current = onTurned;

  const save = (at: Spot) => {
    place.current = at;
    const n = sectionAt(book, chapter, at)?.n ?? part;
    const from = n === part ? visit : undefined;
    if (!from) keepPlace(book.id, n, at);
    history.replaceState(history.state, '', toPath({ at: 'read', story: book.id, part: n, from }));
  };
  /** This view is where they are now. */
  const show = (now: number): Spot => {
    view.current = now;
    leaves.current?.show(now);
    const next = leaves.current?.leaf(now);
    // Its last page counts too: on a laptop the end lies beside it.
    if (next && (next.page === 0 || next.page === next.of)) {
      const ended = sectionAt(book, chapter, next.spot);
      if (ended) {
        keepEnd(book.id, ended.n);
        lookAhead(book, ended.n);
      }
    }
    setLeaf(next);
    setUnder(undefined);
    return next?.spot ?? place.current;
  };
  const arrive = (now: number) => {
    save(show(now));
    turned.current();
  };

  /** Whatever moved the words, the reader stays with theirs. */
  const lay = () => {
    const here = leaves.current;
    // The book may be closed already: what listens here is only taken away a moment later.
    if (!here || !scroller.current?.isConnected) return;
    turning.current?.over();
    here.measure();
    const spot = show(here.viewWith(place.current));
    save(place.current === THE_END ? spot : place.current);
    setLaid((count) => count + 1);
  };

  /** This place begins on the pages of this view, or they begin in the middle of it. */
  const isAt = (here: Leaves, view: number, spot: Spot): boolean =>
    here.isIn(view, spot) || compareSpots(here.leaf(view).spot, spot) === 0;

  /** A view once more, with the bookmark that hangs in it. */
  const copyOfView = (here: Leaves, view: number): HTMLElement => {
    const copy = here.copy(view);
    if (bookmarks.some((spot) => isAt(here, view, spot))) {
      const ribbon = document.createElement('div');
      ribbon.className = 'b-ribbon';
      copy.append(ribbon);
    }
    return copy;
  };

  /** Lays a leaf over two views, as if it had not been turned yet. The book under it is already on the other one. */
  const lift = (by: By, before: HTMLElement, after?: HTMLElement, corner?: number): Flip | undefined => {
    if (!paper.current) return;
    const isSpread = leaves.current?.isSpread() ?? false;
    const nothing = document.createElement('div');
    const [front, back] = by > 0 ? [before, after ?? nothing] : [after ?? nothing, before];
    const flip = newFlip(
      paper.current,
      {
        // Going back, the leaf falls on what they see now, and the book itself is already a page further back.
        under: by < 0 ? copyOf(before) : after ? undefined : copyOf(nothing),
        front,
        back: isSpread ? back : copyOf(front),
      },
      { isSpread, corner },
    );
    flip.at(by > 0 ? 0 : 1);
    turning.current = flip;
    return flip;
  };
  const liftBetween = (here: Leaves, by: By, from: number, to: number, corner?: number) =>
    lift(by, copyOfView(here, from), copyOfView(here, to), corner);

  useLayoutEffect(() => {
    if (!scroller.current || !sheet.current || !behind.current) return;
    leaves.current ??= newLeaves(scroller.current, sheet.current, behind.current);
    lay();
    const before = left;
    left = undefined;
    if (before && performance.now() - before.at < SOON && !still())
      lift(before.by, before.copy, copyOfView(leaves.current, view.current))?.to(before.by > 0 ? 1 : 0);
  }, [blocks, lang, size]);

  useEffect(() => {
    const [box, here] = [scroller.current, leaves.current];
    if (!box || !here) return;
    sheet.current?.querySelector('h1')?.focus({ preventScroll: true });
    // Nobody scrolls here, but the browser does, to show what gets the focus or what someone searched for.
    const onScroll = () => {
      if (!box.isConnected || here.isStale() || hand.current) return;
      const now = here.now();
      if (now === view.current) return here.show(now);
      turning.current?.over();
      arrive(now);
    };
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      box.removeEventListener('scroll', onScroll);
      turning.current?.over();
    };
  }, []);

  useEffect(() => {
    if (!scroller.current || !sheet.current) return;
    // The book's typeface is only asked for once there are words, and comes after them. Safari doesn't say when.
    const watcher = new ResizeObserver(() => leaves.current?.isStale() && lay());
    for (const element of [scroller.current, ...sheet.current.children]) watcher.observe(element);
    // The lines may stay where they were with it, but its letters are not as high, and neither is what is behind them.
    let isHere = true;
    const { fontFamily } = getComputedStyle(sheet.current);
    document.fonts.load(`20px ${fontFamily}`, sheet.current.textContent.slice(0, 200)).then(
      (loaded) => isHere && loaded.length > 0 && setLaid((count) => count + 1),
      () => undefined, // without a connection the phone's own letters stay
    );
    return () => {
      isHere = false;
      watcher.disconnect();
    };
  }, [blocks, lang, size]);

  /** Any place in the book. */
  const open = (to: number, at: Spot) => {
    if (to === chapter) {
      turning.current?.over();
      show(leaves.current?.viewWith(at) ?? 0);
      return save(at);
    }
    const inIt = sectionsIn(book, to);
    const n = (sectionAt(book, to, at) ?? inIt[0])?.n;
    if (n === undefined) return;
    keepPlace(book.id, n, at);
    // One press of back leaves the book, however far they read.
    go({ at: 'read', story: book.id, part: n }, { replace: true });
  };

  const openBeside = (by: By) => {
    const here = leaves.current;
    if (!here || sectionsIn(book, chapter + by).length === 0) return;
    left = { by, copy: copyOfView(here, view.current), at: performance.now() };
    open(chapter + by, by > 0 ? [0, 0] : THE_END);
  };

  /** Where one leads to from this view. Undefined when it is in another chapter. */
  const beside = (here: Leaves, by: By): number | undefined => {
    const to = view.current + by;
    return to < 0 || to >= here.count() ? undefined : to;
  };

  /** `isQuick` when a key is held down: then there is no time for a leaf. */
  const turn = (by: By, isQuick = false) => {
    const here = leaves.current;
    if (!here) return;
    turning.current?.over();
    const from = view.current;
    const to = beside(here, by);
    if (to === undefined) return openBeside(by);
    const flip = isQuick || still() ? undefined : liftBetween(here, by, from, to);
    arrive(to);
    flip?.to(by > 0 ? 1 : 0);
  };

  /**
   * A voice goes on here: so far from the left edge of all the text, or at this place. The page turns with it, but not
   * for someone who has turned to another one, unless they have only just asked for the voice.
   */
  const follow = (where: number | Spot, isStart = false) => {
    const here = leaves.current;
    if (!here) return;
    const before = heard.current;
    heard.current = typeof where === 'number' ? here.viewAt(where) : here.viewWith(where);
    const by = heard.current - view.current;
    if (by === 0 || hand.current || (!isStart && before !== view.current)) return;
    if (Math.abs(by) === 1) turn(by > 0 ? 1 : -1);
    else arrive(heard.current);
  };

  const drag = {
    /** `corner`: -1 for a finger at the top, 1 at the bottom. */
    start(by: By, corner: number) {
      const here = leaves.current;
      if (!here) return;
      turning.current?.over();
      const from = view.current;
      const to = beside(here, by);
      hand.current = { by, from, to };
      if (still()) return;
      if (to !== undefined) {
        hand.current.flip = liftBetween(here, by, from, to, corner);
        here.show(to);
        setUnder(to);
      } else if (by > 0) hand.current.flip = lift(by, copyOfView(here, from), undefined, corner);
    },
    /** `part` of a leaf's width. */
    move(part: number) {
      const { by, to, flip } = hand.current ?? {};
      const over = to === undefined ? HARDLY * (1 - Math.exp(-2 * part)) : part;
      flip?.at(by === 1 ? over : 1 - over);
    },
    /** `speed` is parts in a millisecond, below 0 when the finger went back at the end. */
    end(part: number, speed: number) {
      const held = hand.current;
      hand.current = undefined;
      if (!held) return;
      const { by, from, to, flip } = held;
      const goes = speed > FAST || (part > HALF && speed > -FAST);
      if (to === undefined) {
        flip?.over();
        if (goes) openBeside(by);
        return;
      }
      if (goes) arrive(to);
      else show(from);
      flip?.to(goes === by > 0 ? 1 : 0);
    },
  };

  return {
    paper,
    scroller,
    sheet,
    behind,
    spoken,
    leaf,
    laid,
    open,
    turn,
    follow,
    /** The voice reads what they look at. */
    isHeard: () => heard.current === view.current,
    drag,
    leafWidth: () => (paper.current?.clientWidth ?? 1) / (leaves.current?.isSpread() ? 2 : 1),
    /** The sentences that begin on the pages that are open, or the one that is longer than they are. */
    spots: (): Spot[] => {
      const spots = leaves.current?.spotsIn(view.current) ?? [];
      return spots.length === 0 && leaf?.page ? [leaf.spot] : spots;
    },
    /** There is another page on that side. */
    leadsOn: (by: By): boolean =>
      (leaves.current !== undefined && beside(leaves.current, by) !== undefined) ||
      sectionsIn(book, chapter + by).length > 0,
    /** This place is on the pages that can be seen. */
    isHere: (spot: Spot): boolean =>
      leaf !== undefined && leaves.current !== undefined && isAt(leaves.current, under ?? view.current, spot),
  };
}

const copyOf = (element: HTMLElement) => element.cloneNode(true) as HTMLElement;

/** Where they left this section, or its beginning. */
function startIn(book: Book, part: number): Spot {
  const { n, at } = keptIn(book.id);
  if (n !== part || !at) return sectionOf(book, part)?.from ?? [0, 0];
  return compareSpots(at, THE_END) === 0 ? THE_END : at;
}

/** A key that is held down turns a page this often. In milliseconds. */
const REPEAT = 150;

/** Keys that work wherever the focus is, except where a key already does something, and under a question. */
export function useKeys(keys: Record<string, ((isHeld: boolean) => void) | undefined>): void {
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    let last = 0;
    const onKey = (event: KeyboardEvent) => {
      const name = event.key === ' ' && event.shiftKey ? 'Shift+ ' : event.key;
      const act = latest.current[name];
      const isOnButton = event.target instanceof Element && event.target.closest('button, a') !== null;
      if (!act || event.metaKey || event.ctrlKey || event.altKey || (isOnButton && event.key === ' ')) return;
      if (document.querySelector('dialog[open]')) return;
      if (event.target instanceof HTMLInputElement && name !== 'Escape') return;
      event.preventDefault();
      if (event.repeat && event.timeStamp - last < REPEAT) return;
      last = event.timeStamp;
      act(event.repeat);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}
