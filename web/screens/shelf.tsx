import { useState } from 'preact/hooks';
import { type Book, chapterOf, sectionOf, sentencesOf } from '../../shared/book.ts';
import { isUpload } from '../../shared/upload.ts';
import { forgetBook, keptIn, lastBook } from '../book/kept.ts';
import { removeBook, useOwnBooks } from '../book/library.ts';
import { isSent, unsend } from '../book/sent.ts';
import { Books, BookTile, OpenBookRow } from '../design/parts/books.tsx';
import { Button, Quiet, TextButton } from '../design/parts/buttons.tsx';
import { Films } from '../design/parts/films.tsx';
import { Heading } from '../design/parts/heading.tsx';
import { OtherLangBelow } from '../design/parts/lang.tsx';
import { Sure } from '../design/parts/sure.tsx';
import { Places } from '../design/parts/top.tsx';
import { TryAgain } from '../design/parts/trouble.tsx';
import { useWide } from '../design/parts/wide.ts';
import { allFilms, filmsNow } from '../films.ts';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { unlock } from '../stage/stage.ts';
import { bookOf, minutesFor, sectionName, shelf, shortestFirst, useText, wordsIn } from '../stories.ts';
import { useLoad, useWork } from '../wait.ts';
import { type Words, words } from '../words.ts';
import { Bring } from './bring.tsx';
import { useDue } from './due.ts';

/** For someone who has never opened a book here. */
const FIRST = 'bade-bhai-sahab';

/** Every book there is, and the one they are in before all others. */
export function Shelf() {
  const lang = useLang();
  const text = words[lang];
  const own = useOwnBooks();
  const [removing, setRemoving] = useState<Book>();
  const work = useWork();
  const wide = useWide();
  const due = useDue();
  const asked = useLoad(allFilms);
  // Without them the shelf still has every book.
  const films = filmsNow() ?? (asked.why ? [] : undefined);

  const all = shortestFirst([...shelf, ...(own ?? [])]);
  const last = lastBook();
  const reading = all.find(({ id }) => id === last);
  // Until we have looked, their own book could still be the one they were in.
  const isLooking = !own && last !== null && isUpload(last);
  const first = reading ?? (isLooking ? undefined : bookOf(FIRST));

  // Their own book can only be removed from down here.
  const others = all.filter((book) => book !== first || isUpload(book.id));

  const { sure } = text.shelf;
  const remove = (book: Book) =>
    work.run(
      async () => {
        await unsend(book);
        await removeBook(book.id);
        forgetBook(book.id);
      },
      () => setRemoving(undefined),
    );

  return (
    <section class="b-screen b-full b-shelf">
      <Places now="books" />
      <Heading note={text.shelf.what}>{text.places.books}</Heading>
      {work.why ? (
        <TryAgain why={work.why} onAgain={work.forget} />
      ) : (
        removing && (
          <Sure
            what={sure.what(removing.title[lang])}
            now={isSent(removing) ? `${sure.now} ${sure.sent}` : sure.now}
            yes={sure.yes}
            no={sure.no}
            wait={work.busy && text.me.wait}
            onYes={() => remove(removing)}
            onNo={() => setRemoving(undefined)}
          />
        )
      )}
      {/* It stays, so that they come back to the same place in it. */}
      <div class="b-scroll" hidden={removing !== undefined}>
        {first && (
          <OpenBookRow
            book={first}
            writer={writerOf(first, text, first.author[lang])}
            place={reading ? sectionName(reading, placeIn(reading), lang) : timeFor(first, text)}
            fold={reading ? text.read.goOn : text.shelf.start}
            onOpen={() => open(first)}
          >
            {wide && <Peek key={first.id} book={first} />}
          </OpenBookRow>
        )}
        {due && due.length > 0 && (
          <div class="b-back">
            <Button
              onClick={() => {
                // Someone asks as soon as the next screen is there.
                unlock();
                go({ at: 'remember' });
              }}
            >
              {text.remember.enter}
            </Button>
          </div>
        )}
        {films?.length !== 0 && (
          <>
            <h2>{text.film.shelf}</h2>
            <Films
              films={films}
              bookOf={bookOf}
              onOpen={({ teller, story }) => go({ at: 'film', teller: teller.id, story })}
            />
          </>
        )}
        <h2>{text.shelf.more}</h2>
        <Books>
          {others.map((book) => (
            <BookTile
              key={book.id}
              book={book}
              writer={writerOf(book, text, book.author[lang])}
              time={timeFor(book, text)}
              onOpen={() => open(book)}
            >
              {isUpload(book.id) && (
                <TextButton onClick={() => setRemoving(book)}>{text.shelf.remove}</TextButton>
              )}
            </BookTile>
          ))}
        </Books>
        <Bring off={removing !== undefined} onBrought={open} />
        <Quiet>
          <OtherLangBelow />
        </Quiet>
      </div>
    </section>
  );
}

/** The sentence they stopped at, on the other page of the open book. For someone new it is the first one. */
function Peek({ book }: { book: Book }) {
  const lang = useLang();
  const n = placeIn(book);
  const text = useText(book, chapterOf(n), lang);
  if (typeof text !== 'object') return null;
  const [from, sentence] = keptIn(book.id).at ?? sectionOf(book, n)?.from ?? [0, 0];
  // A place can be a heading. Then the words after it.
  const at = text.blocks.findIndex((block, i) => i >= from && block.k === 'p');
  const block = text.blocks[at];
  if (!block) return null;
  const said = sentencesOf(block)
    .slice(at === from ? sentence : 0)
    .join('')
    .trim();
  return (
    <p class="peek" lang={book.lang ?? lang}>
      {said}
    </p>
  );
}

/** The section they were in, or the first. */
function placeIn(book: Book): number {
  const { n } = keptIn(book.id);
  return n && sectionOf(book, n) ? n : (book.sections[0]?.n ?? 1);
}

const open = (book: Book) => go({ at: 'read', story: book.id, part: placeIn(book) });

/** A story can stand here twice: once as we retold it, and once as it was written. */
function writerOf(book: Book, text: Words, author: string): string {
  const isRetoldToo = book.lang && shelf.some((other) => !other.lang && other.title.hi === book.title.hi);
  return isRetoldToo && bookOf(book.id) ? text.shelf.ownWords(author) : author;
}

/** From here on, minutes would say more than we know. */
const MOST_MINUTES = 90;

function timeFor(book: Book, text: Words): string {
  if (!book.lang) return text.shelf.short;
  const minutes = minutesFor(wordsIn(book));
  return minutes < MOST_MINUTES ? text.minutes(minutes) : text.shelf.hours(Math.round(minutes / 60));
}
