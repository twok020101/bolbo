import { Fragment } from 'preact';
import {
  type Block,
  type Book,
  isLast,
  nextSection,
  type Section,
  type Spot,
  sectionsIn,
} from '../../shared/book.ts';
import type { Both } from '../../shared/story.ts';
import { useKept } from '../book/kept.ts';
import { endOf, slicesOf } from '../book/slices.ts';
import { Button, Flap, TextButton } from '../design/parts/buttons.tsx';
import { Head } from '../design/parts/page.tsx';
import { SectionEnd } from '../design/parts/reader.tsx';
import { Text } from '../design/parts/text.tsx';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { chapterName, guestsOf, sectionName } from '../stories.ts';
import { words } from '../words.ts';
import type { Offer } from './offer.ts';

type Props = {
  book: Book;
  chapter: number;
  blocks: Block[];
  credit?: Both;
  /** It says so above the words. */
  translated: boolean;
  offer?: Offer;
  onTell: (n: number) => void;
  onMeet: (n: number) => void;
  onOpen: (chapter: number, at: Spot) => void;
  onTurn: (by: 1) => void;
};

/** The words of a chapter, with a page of its own after each section that can be told, and after the last one. */
export function ChapterText({ book, chapter, blocks, credit, translated, ...rest }: Props) {
  const lang = useLang();
  const sections = sectionsIn(book, chapter);
  return (
    <>
      {sections[0] && <Head book={book} n={sections[0].n} lang={lang} credit={credit} />}
      {translated && <p class="credit">{words[lang].read.translated}</p>}
      {sections.map((section) => {
        const slices = slicesOf(blocks, section.from, endOf(book, section, blocks));
        const last = slices.at(-1);
        const stops = section.tellable || section === sections.at(-1);
        // The page after it parts two scenes already, and this line could get a page of its own.
        const shown = stops && last?.block.k === 'gap' ? slices.slice(0, -1) : slices;
        return (
          <Fragment key={section.n}>
            <Text story={book.id} slices={shown} hasCards />
            {stops && last && (
              <End
                book={book}
                chapter={chapter}
                section={section}
                after={[last.at, last.sentences.at(-1) ?? 0]}
                {...rest}
              />
            )}
          </Fragment>
        );
      })}
    </>
  );
}

type EndProps = Omit<Props, 'blocks' | 'credit' | 'translated'> & { section: Section; after: Spot };

function End({ book, chapter, section, after, offer, onTell, onMeet, onOpen, onTurn }: EndProps) {
  const lang = useLang();
  const say = words[lang];
  const { n, tellable } = section;
  useKept(book.id); // who is there may be found while this page is open
  const guests = guestsOf(book.id, n);
  const only = guests?.length === 1 ? guests[0] : undefined;
  // What is only for reading has nobody to talk with.
  const canMeet = guests ? guests.length > 0 : tellable;
  const isOver = isLast(book, n);
  const next = nextSection(book, n);
  const nextName = next && next.n !== n + 1 ? chapterName(book, chapter + 1, lang) : undefined;
  const goOn = () => (isOver ? onOpen(1, [0, 0]) : onTurn(1));
  const goOnWords = isOver ? say.read.startOver : say.read.goOn;

  return (
    <SectionEnd
      after={after}
      what={tellable ? say.read.yourTurn : isOver ? say.read.bookEnd : (nextName ?? say.read.chapterEnd)}
      line={tellable ? say.read.makesVideo : undefined}
    >
      {tellable ? (
        <>
          <Flap onClick={() => onTell(n)}>{say.read.tellIt}</Flap>
          <Button onClick={goOn}>{goOnWords}</Button>
        </>
      ) : (
        <Flap onClick={goOn}>{goOnWords}</Flap>
      )}
      {canMeet && (
        <Button onClick={() => onMeet(n)}>{only ? say.meet.one(only.name[lang]) : say.meet.some}</Button>
      )}
      {offer?.n === n && (
        <TextButton onClick={() => go({ at: 'watch', id: offer.id })}>
          {say.read.hear(offer.name, sectionName(book, n, lang))}
        </TextButton>
      )}
      {isOver && book.original && (
        <a class="b-text" href={book.original.url} target="_blank" rel="noreferrer">
          {book.original.label[lang]}
        </a>
      )}
    </SectionEnd>
  );
}
