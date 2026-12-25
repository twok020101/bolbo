import type { Book, Spot } from '../../shared/book.ts';
import { keptIn } from '../book/kept.ts';
import { Button } from '../design/parts/buttons.tsx';
import { PaperSlip } from '../design/parts/slip.tsx';
import { useLang } from '../session.ts';
import { words } from '../words.ts';

/** Someone who comes from a video lands in the middle of a book. */

type Way = { n: number; at: Spot; isOwn: boolean };

/** Where else they may want to be: their own page in this book, or else its beginning. */
export function wayFrom(book: Book, part: number): Way | undefined {
  const { n, at } = keptIn(book.id);
  if (n !== undefined && at) return n === part ? undefined : { n, at, isOwn: true };
  const [first] = book.sections;
  return first && first.n !== part ? { n: first.n, at: first.from, isOwn: false } : undefined;
}

export function ArrivedSlip({ way: { isOwn }, onGo }: { way: Way; onGo: () => void }) {
  const { read } = words[useLang()];
  return (
    <PaperSlip at="bottom" label={read.arrived}>
      <div class="b-held">
        <p>{read.arrived}</p>
        <Button onClick={onGo}>{isOwn ? read.yourPage : read.startOver}</Button>
      </div>
    </PaperSlip>
  );
}
