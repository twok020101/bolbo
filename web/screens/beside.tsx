import type { ComponentChildren } from 'preact';
import type { TellingView } from '../../shared/api.ts';
import { type Book, chapterOf, nextSection } from '../../shared/book.ts';
import { Flap } from '../design/parts/buttons.tsx';
import { Cover } from '../design/parts/cover.tsx';
import { OpenPage } from '../design/parts/laptop.tsx';
import { Page } from '../design/parts/page.tsx';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { bookOf, isTellable, titleOf, useText } from '../stories.ts';
import { askNext } from '../tellings.ts';
import { words } from '../words.ts';

type Props = {
  view: TellingView;
  /** They opened the next part here. */
  opened: boolean;
  /** The video has told all of its part. */
  heard: boolean;
  onOpen: (id: string) => void;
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

function Open({ book, view, opened, heard, onOpen, fold }: Props & { book: Book }) {
  const lang = useLang();
  const say = words[lang];
  const { id, part: told } = view.telling;
  const next = nextSection(book, told);
  const n = opened && next ? next.n : told;
  const text = useText(book, chapterOf(n), lang);

  const read = (part: number) => () => go({ at: 'read', story: book.id, part });
  const [label, onFold] =
    opened && isTellable(book, n)
      ? [say.read.tellIt, () => go({ at: 'tell', story: book.id, part: n })]
      : opened
        ? [say.read.goOn, read(n)]
        : next
          ? [
              say.watch.next,
              () => {
                askNext(view);
                onOpen(id);
              },
            ]
          : [say.read.startOver, read(book.sections[0]?.n ?? 1)];

  const flap = fold && <Flap onClick={onFold}>{label}</Flap>;
  if (!heard && !opened) {
    return (
      <OpenPage key={id} from="start" foot={flap}>
        <div class="closed">
          <Cover book={book} />
          <p>{titleOf(book.id, told, lang)}</p>
        </div>
      </OpenPage>
    );
  }
  return (
    <OpenPage key={`${n}/${opened}`} from={opened ? 'start' : 'end'} focus={opened} foot={flap}>
      {typeof text === 'object' && <Page book={book} n={n} lang={lang} text={text} />}
    </OpenPage>
  );
}
