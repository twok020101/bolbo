/** Which telling comes when in the feed: what people watch to the end and like, but never the same few again and again. */

/** A telling that everyone may see, and what people did with it. The numbers 0 and 1 mean no and yes. */
export type Reel = {
  id: string;
  teller: string;
  story: string;
  part: number;
  /** When it was shared. */
  at: number;
  /** This person knows it already. */
  seen: number;
  /** This person follows its teller. */
  followed: number;
  /** How many people it was on screen for. */
  viewers: number;
  /** The same, but someone from yesterday counts half, and from two days ago a third. */
  weight: number;
  /** That of those who didn't leave at once. */
  stayed: number;
  /** What they thought of it, all together, with those weights. lists.ts has what is worth how much. */
  points: number;
};

const MOST = 200;
/** Every 4th place is for one that fewer than this many people have seen, so that a new telling gets its chance. */
const TRIAL = 10;
/** Everything starts as if 8 people had thought it was fairly good. So one heart doesn't decide anything. */
const START = { viewers: 8, points: 12 };
const HOUR = 3600_000;

/** How good people found it, times how many stayed lately, times how new it is: twice as much in its first hour. */
export function worth({ points, weight, stayed, at }: Reel, now: number): number {
  const good = (points + START.points) / (weight + START.viewers);
  const many = Math.log2(2 + stayed / 4);
  const fresh = 1 + 1 / (1 + Math.max(0, now - at) / (12 * HOUR));
  return good * many * fresh;
}

/** Less for what resembles those just before it. It never drops out, so ten tellings still fill a feed. */
function variety(reel: Reel, before: Reel[]): number {
  const isIn = (last: number, isSame: (other: Reel) => boolean) => before.slice(-last).some(isSame);
  const isSameBook = ({ story }: Reel) => story === reel.story;
  return (
    (isIn(3, ({ teller }) => teller === reel.teller) ? 0.4 : 1) *
    (isIn(2, (other) => isSameBook(other) && other.part === reel.part) ? 0.6 : 1) *
    (isIn(1, isSameBook) ? 0.8 : 1)
  );
}

/** Of each teller and book the sections in the order they are read. If one was told twice, only the newest. */
function inBooks(reels: Reel[]): Reel[][] {
  const books = new Map<string, Reel[]>();
  for (const reel of reels.toSorted((a, b) => a.part - b.part || b.at - a.at)) {
    const name = `${reel.teller} ${reel.story}`;
    const book = books.get(name) ?? [];
    books.set(name, book);
    if (book.at(-1)?.part !== reel.part) book.push(reel);
  }
  return [...books.values()];
}

const largest = (reels: Reel[], of: (reel: Reel) => number): Reel | undefined => {
  const sizes = new Map(reels.map((reel) => [reel, of(reel)]));
  return reels.toSorted((a, b) => (sizes.get(b) ?? 0) - (sizes.get(a) ?? 0) || b.at - a.at)[0];
};

/** What this person hasn't seen, and after it what they have. Nobody meets a section before the ones it follows. */
export function order(reels: Reel[], now = Date.now()): string[] {
  const books = inBooks(reels.filter(({ seen }) => !seen));
  const placed: Reel[] = [];
  while (placed.length < MOST) {
    const next = books.flatMap(([first]) => first ?? []);
    const isTrial = placed.length % 4 === 3;
    const reel =
      (isTrial &&
        largest(
          next.filter(({ viewers }) => viewers < TRIAL),
          ({ viewers }) => -viewers,
        )) ||
      largest(next, (one) => worth(one, now) * (one.followed ? 1.5 : 1) * variety(one, placed));
    if (!reel) break;
    books.find(([first]) => first === reel)?.shift();
    placed.push(reel);
  }
  const again = inBooks(reels.filter(({ seen }) => seen)).flat();
  const best = again.toSorted((a, b) => worth(b, now) - worth(a, now));
  return [...placed, ...best].slice(0, MOST).map(({ id }) => id);
}
