import type { TellingView } from '../../shared/api.ts';
import { type Book, chapterOf, nextSection } from '../../shared/book.ts';
import { Flap } from '../design/parts/buttons.tsx';
import { OpenPage } from '../design/parts/laptop.tsx';
import { Page } from '../design/parts/page.tsx';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { bookOf, isTellable, useText } from '../stories.ts';
import { askNext } from '../tellings.ts';
import { words } from '../words.ts';

type Props = {
  view: TellingView;
  /** They opened the next part here. */
  opened: boolean;
  onOpen: (id: string) => void;
  /** False at the end of the feed, which has its own fold. */
  fold: boolean;
};

/** On a laptop: the words of this section beside its video, open at the end. */
export function Beside(props: Props) {
  const book = bookOf(props.view.telling.story);
  if (!book) return null;
  return book.closed ? (
    <Closed book={book} fold={props.fold} />
  ) : (
    <Open key={book.id} book={book} {...props} />
  );
}

/** Someone else's own book: only its name, and the way to the books that everyone can read. */
function Closed({ book, fold }: { book: Book; fold: boolean }) {
  const lang = useLang();
  const { watch, open } = words[lang];
  return (
    <OpenPage from="start">
      <article class="b-words b-page">
        <h1>{book.title[lang]}</h1>
        <p class="credit">{book.author[lang]}</p>
        <p class="credit">{watch.closed}</p>
      </article>
      {fold && <Flap onClick={() => go({ at: 'books' })}>{open.read}</Flap>}
    </OpenPage>
  );
}

function Open({ book, view, opened, onOpen, fold }: Props & { book: Book }) {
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

  return (
    <OpenPage key={`${n}/${opened}`} from={opened ? 'start' : 'end'}>
      {typeof text === 'object' && <Page book={book} n={n} lang={lang} text={text} />}
      {fold && <Flap onClick={onFold}>{label}</Flap>}
    </OpenPage>
  );
}
