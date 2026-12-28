import type { ComponentChildren } from 'preact';
import type { TellingView } from '../../shared/api.ts';
import { type Book, chapterOf, goesOn, storyStart } from '../../shared/book.ts';
import { Flap } from '../design/parts/buttons.tsx';
import { Cover } from '../design/parts/cover.tsx';
import { OpenPage } from '../design/parts/laptop.tsx';
import { Page } from '../design/parts/page.tsx';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { bookOf, titleOf, useText } from '../stories.ts';
import { askNext } from '../tellings.ts';
import { words } from '../words.ts';

type Props = {
  view: TellingView;
  /** The video has told all of its part. */
  heard: boolean;
  /** False at the end of the feed, which has its own fold. */
  fold: boolean;
};

/**
 * On a laptop: the book beside its video. It is closed while the video tells what is in it, and then lies open at the end
 * of this section.
 */
export function Beside(props: Props) {
  const book = bookOf(props.view.telling.story);
  if (!book) return null;
  return book.closed ? (
    <Closed book={book} fold={props.fold} />
  ) : (
    <Open key={book.id} book={book} {...props} />
  );
}

/** After the last video: the book that goes on for whoever watches. */
export function YourBook({
  story,
  part,
  children,
}: {
  story: string;
  part: number;
  children: ComponentChildren;
}) {
  const lang = useLang();
  const book = bookOf(story);
  return book ? (
    <OpenPage key="yours" from="start" foot={children}>
      <div class="closed">
        <Cover book={book} />
        <p>{titleOf(story, part, lang)}</p>
      </div>
    </OpenPage>
  ) : null;
}

/** Someone else's own book: only its name, and the way to the books that everyone can read. */
function Closed({ book, fold }: { book: Book; fold: boolean }) {
  const lang = useLang();
  const { watch, open } = words[lang];
  return (
    <OpenPage from="start" foot={fold && <Flap onClick={() => go({ at: 'books' })}>{open.read}</Flap>}>
      <article class="b-words b-page">
        <h1>{book.title[lang]}</h1>
        <p class="credit">{book.author[lang]}</p>
        <p class="credit">{watch.closed}</p>
      </article>
    </OpenPage>
  );
}

function Open({ book, view, heard, fold }: Props & { book: Book }) {
  const lang = useLang();
  const say = words[lang];
  const { id, part } = view.telling;
  const next = goesOn(book, part);
  const start = storyStart(book, part);
  const text = useText(book, chapterOf(part), lang);

  const onFold = () => {
    if (next) askNext(view);
    go({ at: 'read', story: book.id, part: next?.n ?? start?.n ?? part, from: id });
  };
  const flap = fold && (
    <Flap onClick={onFold}>
      {next ? say.watch.next : book.tales ? say.watch.readStory : say.read.startOver}
    </Flap>
  );
  if (!heard) {
    return (
      <OpenPage key={id} from="start" foot={flap}>
        <div class="closed">
          <Cover book={book} />
          <p>{titleOf(book.id, part, lang)}</p>
        </div>
      </OpenPage>
    );
  }
  return (
    <OpenPage key={part} from="end" foot={flap}>
      {typeof text === 'object' && <Page book={book} n={part} lang={lang} text={text} />}
    </OpenPage>
  );
}
