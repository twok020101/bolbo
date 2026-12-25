import { useEffect } from 'preact/hooks';
import { type Book, chapterOf, sectionOf } from '../../shared/book.ts';
import { forgetBook, type Kept, useKept } from '../book/kept.ts';
import { useLetters } from '../book/letters.ts';
import { useTranslated } from '../book/translated.ts';
import { Button } from '../design/parts/buttons.tsx';
import { Notice } from '../design/parts/notice.tsx';
import { Places } from '../design/parts/top.tsx';
import { NotLoaded } from '../design/parts/trouble.tsx';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { useBook, useText } from '../stories.ts';
import { words } from '../words.ts';
import { OpenBook } from './open-book.tsx';

type Props = {
  story: string;
  part: number;
  /** The telling that brought them here. */
  from?: string;
};

/** A book, open at one of its sections. */
export function Read({ story, part, from }: Props) {
  const book = useBook(story);
  const isGone = book === 'gone';
  // Removed, perhaps in another tab. The app won't open at it again.
  useEffect(() => {
    if (isGone) forgetBook(story);
  }, [isGone]);
  if (book === undefined) return <section class="b-screen" />;
  if (book === 'gone' || !sectionOf(book, part)) return <NoPage book={book === 'gone' ? undefined : book} />;
  return <Chapter book={book} part={part} from={from} />;
}

/** The language of the page: what they chose for this book, or its own, or theirs for what is in both. */
export const pageLang = (book: Book, kept: Kept, own: string): string => kept.lang ?? book.lang ?? own;

function Chapter({ book, part, from }: { book: Book; part: number; from?: string }) {
  const own = useLang();
  const kept = useKept(book.id);
  const letters = useLetters();
  const lang = pageLang(book, kept, own);
  const text = useText(book, chapterOf(part), lang === 'hi' || lang === 'en' ? lang : own);
  const original = typeof text === 'object' ? text.blocks : undefined;
  // They may have read another chapter last, and turn pages in this one since.
  const now = kept.n && chapterOf(kept.n) === chapterOf(part) ? kept.n : part;
  const page = useTranslated(book, original, lang, now);

  if (text === 'gone') return <NoPage book={book} />;
  if (text === 'offline') {
    return (
      <section class="b-screen">
        <Places />
        <NotLoaded />
      </section>
    );
  }
  if (!text || !page.blocks || !original) return <section class="b-screen b-reader" />;
  return (
    <OpenBook
      book={book}
      part={part}
      from={from}
      lang={lang}
      letters={letters}
      credit={text.credit}
      original={original}
      page={page}
      blocks={page.blocks}
    />
  );
}

function NoPage({ book }: { book?: Book }) {
  const { read, places } = words[useLang()];
  const [first] = book?.sections ?? [];
  return (
    <section class="b-screen">
      <Places />
      <Notice what={read.noPage}>
        {book && first ? (
          <Button onClick={() => go({ at: 'read', story: book.id, part: first.n })}>{read.startOver}</Button>
        ) : (
          <Button onClick={() => go({ at: 'books' })}>{places.books}</Button>
        )}
      </Notice>
    </section>
  );
}
