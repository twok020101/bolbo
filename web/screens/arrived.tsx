import { type Book, type Spot, sectionBefore, storyStart } from '../../shared/book.ts';
import { keptIn } from '../book/kept.ts';
import { Button, Pair } from '../design/parts/buttons.tsx';
import { PaperSlip } from '../design/parts/slip.tsx';
import { useLang } from '../session.ts';
import '../design/parts/arrived.css';
import { useCue } from '../stories.ts';
import { words } from '../words.ts';

/** Someone who comes from a video lands in the middle of a book. */

type Way = { n: number; at: Spot; isOwn: boolean };

/** Where else they may want to be: their own page in this book, or else where the story begins. */
export function wayFrom(book: Book, part: number): Way | undefined {
  const { n, at } = keptIn(book.id);
  if (n !== undefined && at) return n === part ? undefined : { n, at, isOwn: true };
  const first = storyStart(book, part);
  return first && first.n !== part ? { n: first.n, at: first.from, isOwn: false } : undefined;
}

type Props = {
  book: Book;
  part: number;
  way: Way;
  onGo: () => void;
  /** Missing when the page is in their language, or they chose another one. */
  onOwnLang?: () => void;
};

/** The video was of the section before this one, or of a whole tale that begins here. */
export function ArrivedSlip({ book, part, way: { isOwn }, onGo, onOwnLang }: Props) {
  const lang = useLang();
  const { read } = words[lang];
  const told = storyStart(book, part)?.n === part ? undefined : sectionBefore(book, part)?.n;
  const soFar = useCue(book.id, told ?? 0)?.soFar?.[lang];
  const arrived = told ? read.arrived : read.toldThis;
  return (
    <PaperSlip at="bottom" label={arrived}>
      <div class="b-arrived">
        <p>{arrived}</p>
        {soFar && <p class="so-far">{soFar}</p>}
        <Pair>
          {onOwnLang && <Button onClick={onOwnLang}>{read.inOwnLang}</Button>}
          <Button onClick={onGo}>{isOwn ? read.yourPage : read.startOver}</Button>
        </Pair>
      </div>
    </PaperSlip>
  );
}

/** For a book that isn't in their language, until they have said how they want to read it. */
export function OwnLangSlip({ onOwnLang, onAsItIs }: { onOwnLang: () => void; onAsItIs: () => void }) {
  const { read } = words[useLang()];
  return (
    <PaperSlip at="bottom" label={read.alsoInOwn}>
      <div class="b-arrived">
        <p>{read.alsoInOwn}</p>
        <Pair>
          <Button onClick={onOwnLang}>{read.inOwnLang}</Button>
          <Button onClick={onAsItIs}>{read.asItIs}</Button>
        </Pair>
      </div>
    </PaperSlip>
  );
}
