import { type Book, chapterOf, sectionOf, sectionsIn } from '../../../shared/book.ts';
import type { Both, Lang } from '../../../shared/story.ts';
import { endOf, slicesOf } from '../../book/slices.ts';
import { chapterName, sectionName, type Text as TextOf } from '../../stories.ts';
import { Text } from './text.tsx';
import './page.css';

type HeadProps = {
  book: Book;
  /** The section that starts here. */
  n: number;
  lang: Lang;
  /** Who wrote it. In what we retold, also that we did. */
  credit?: Both;
};

/** What stands above the words: the title where the book starts, and one line everywhere else. */
export function Head({ book, n, lang, credit }: HeadProps) {
  const chapter = chapterOf(n);
  const title = book.title[lang];
  const name = book.lang ? chapterName(book, chapter, lang) : '';
  const startsChapter = sectionsIn(book, chapter)[0]?.n === n;
  if (startsChapter && chapter === 1) {
    return (
      <>
        <h1 tabIndex={-1}>{title}</h1>
        <p class="credit">{(credit ?? book.author)[lang]}</p>
        {name && <h2>{name}</h2>}
      </>
    );
  }
  if (startsChapter && name) {
    return (
      <h1 class="chapter" tabIndex={-1}>
        {name}
      </h1>
    );
  }
  return (
    <h1 class="credit" tabIndex={-1}>
      {title}, {credit?.[lang] ?? sectionName(book, n, lang)}
    </h1>
  );
}

type PageProps = Omit<HeadProps, 'credit'> & { text: TextOf };

/** One section on one long page, beside or below a video. The book itself is read in screens/read.tsx. */
export function Page({ book, n, lang, text }: PageProps) {
  const section = sectionOf(book, n);
  if (!section) return null;
  const { blocks, credit } = text;
  return (
    <article class="b-words b-page" data-retold={!book.lang} lang={book.lang ?? lang}>
      <Head book={book} n={n} lang={lang} credit={credit} />
      <Text story={book.id} slices={slicesOf(blocks, section.from, endOf(book, section, blocks))} />
    </article>
  );
}
