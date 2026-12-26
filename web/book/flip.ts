import { time } from '../stage/motion.ts';
import '../design/parts/flip.css';

/**
 * A leaf of paper that turns. The page folds along a line that wanders over it, and what has been folded lies mirrored on
 * the other side of that line. Everything moves with `transform` alone, so that a cheap phone keeps up: a square whose
 * right side is the line cuts off what is folded, and what is inside it moves the other way, so that it seems to stay.
 */

/** Each is a copy of all that lies open: one page, or two. */
type Sheets = {
  /** What the leaf leaves behind. Without it, that is the book itself. */
  under?: HTMLElement;
  /** What stood there before it was turned. */
  front: HTMLElement;
  /** What stands there afterwards. The back of the leaf is its left page. */
  back: HTMLElement;
};

export type Flip = {
  /** 0 is flat on the right, 1 is turned over. */
  at: (part: number) => void;
  /** Goes on from where it is, and then it is gone. */
  to: (end: 0 | 1, milliseconds?: number) => void;
  /** Now. */
  over: () => void;
};

/** How far the line leans when the leaf is taken at a corner. In degrees. */
const LEAN = 13;
/** How far from the line the paper still bends. In pixels, as in flip.css. */
const BEND = 110;
/** Turning a whole leaf, in milliseconds. Two pages are twice as wide. */
export const TURN = { one: time.settle - 100, two: time.settle + 60 } as const;

const div = (name: string, ...inside: HTMLElement[]) => {
  const element = document.createElement('div');
  element.className = name;
  element.append(...inside);
  return element;
};

/** `book` is the paper, `corner` where the leaf is taken: -1 at the top, 1 at the bottom. */
export function newFlip(
  book: HTMLElement,
  { under, front, back }: Sheets,
  { isSpread, corner = 1 }: { isSpread: boolean; corner?: number },
): Flip {
  const { clientWidth: width, clientHeight: height } = book;
  const leaf = isSpread ? width / 2 : width;
  /** Where it is bound. */
  const spine = width - leaf;
  const size = Math.ceil(2 * Math.hypot(width, height));

  const flat = div('b-side', front);
  const bend = div('bend');
  const turned = div('b-side', back, bend);
  turned.dataset.back = '';
  // A copy of both pages fits in there with its left one.
  back.style.width = `${width}px`;
  turned.style.left = `${spine}px`;
  turned.style.width = `${leaf}px`;
  turned.style.transformOrigin = `${-spine}px 0`;
  flat.style.width = `${width}px`;
  for (const side of [flat, turned]) side.style.height = `${height}px`;
  const cuts = [div('cut', flat, div('bend')), div('cut', turned)] as const;
  for (const cut of cuts) cut.style.width = cut.style.height = `${size}px`;
  const shade = div('shade');
  bend.style.height = shade.style.height = `${size}px`;
  const all = div('b-flip', div('floor', ...(under ? [div('b-side', under)] : []), shade, cuts[0]), cuts[1]);
  all.toggleAttribute('data-spread', isSpread);
  all.ariaHidden = 'true';
  all.inert = true;
  book.append(all);

  const mirror = new DOMMatrix([-1, 0, 0, 1, 0, 0]);
  const over = new DOMMatrix([-1, 0, 0, 1, width + spine, 0]);
  let now = 0;
  let frame = 0;

  const at = (part: number) => {
    now = part;
    const lean = corner * LEAN * Math.sin(Math.PI * part ** 0.7);
    const line = new DOMMatrix().translate(spine + leaf * (1 - part), height / 2).rotate(lean);
    const cut = line.translate(-size, -size / 2);
    const still = cut.inverse();
    // Two pages: the back has words of its own, which can be read. One page: its own words shine through, mirrored.
    const folded = still
      .multiply(line)
      .multiply(mirror)
      .multiply(line.inverse())
      .multiply(isSpread ? over : new DOMMatrix());
    for (const each of cuts) each.style.transform = `${cut}`;
    flat.style.transform = `${still}`;
    turned.style.transform = `${folded}`;
    // The light on the bend stays at the line, and never leaves the paper.
    const onPaper = new DOMMatrix().translate(-spine, 0).multiply(folded.inverse());
    bend.style.transform = `${onPaper.translate(size - BEND, 0)}`;
    shade.style.transform = `${line.translate(0, -size / 2)}`;
    all.style.setProperty('--lift', `${Math.sin(Math.PI * part)}`);
  };

  const flip: Flip = {
    at,
    to(end, milliseconds) {
      cancelAnimationFrame(frame);
      const from = now;
      const whole = isSpread ? TURN.two : TURN.one;
      const lasts = milliseconds ?? Math.max(time.swap, whole * Math.abs(end - from));
      let start: number | undefined;
      // From rest it lifts slowly. Out of a hand it is already on its way.
      const eased = from === 0 || from === 1 ? inOut : out;
      const step = (clock: number) => {
        start ??= clock;
        const part = Math.min(1, (clock - start) / lasts);
        at(from + (end - from) * eased(part));
        if (part < 1 && all.isConnected) frame = requestAnimationFrame(step);
        else flip.over();
      };
      frame = requestAnimationFrame(step);
    },
    over() {
      cancelAnimationFrame(frame);
      all.remove();
    },
  };
  return flip;
}

const out = (part: number) => 1 - (1 - part) ** 3;
const inOut = (part: number) => (part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2);
