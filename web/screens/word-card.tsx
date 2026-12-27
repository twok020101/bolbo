import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { type Block, type Book, type Section, sectionAt } from '../../shared/book.ts';
import { isLanguage, LANGUAGES, type Language } from '../../shared/languages.ts';
import { api } from '../api.ts';
import { keepWord } from '../book/again.ts';
import { boxesOf } from '../book/bands.ts';
import { COLOURS, type Colour } from '../book/kept.ts';
import { isSent, useWaiting, withBook } from '../book/sent.ts';
import { meaningAt } from '../book/slices.ts';
import { isSame, type Stretch, spotOf, textOf, type Word, wholeSentences } from '../book/taken.ts';
import { otherThan, translate, translatedBlocks } from '../book/translated.ts';
import { Button, Pair } from '../design/parts/buttons.tsx';
import type { Consent } from '../design/parts/consent.tsx';
import { Icon } from '../design/parts/icons.tsx';
import '../design/parts/word-card.css';
import { setAlso, useAlso, useLang } from '../session.ts';
import { loadText } from '../stories.ts';
import { useWork } from '../wait.ts';
import { words } from '../words.ts';

type Props = {
  book: Book;
  chapter: number;
  /** The chapter in the writer's own words, or as we retold it in the page's language. */
  original: Block[];
  /** What is on the page. */
  blocks: Block[];
  /** Of the page. */
  lang: string;
  taken: Stretch;
  /** The word that was tapped, when it was only one. */
  word?: Word;
  /** What it is highlighted in, if it is. */
  colour?: Colour;
  isMarked: boolean;
  onHighlight: (colour: Colour) => void;
  onRemove: () => void;
  onTake: (stretch: Stretch) => void;
  /** Has a voice read on from here, if there is one for this language. */
  onListen: false | (() => void);
  /** The words have moved, and what was taken is on another page now. */
  onLost: () => void;
  /** Before anything that our server has to do. */
  first: Consent['first'];
  paper: RefObject<HTMLElement | null>;
  sheet: RefObject<HTMLElement | null>;
  /** Changes whenever the words were laid out again. */
  laid: number;
};

/** What one can do with a word or with more: read what it means, highlight it, see its sentence in another language. */
export function WordCard(props: Props) {
  const { taken, word, colour, isMarked, onHighlight, onRemove, onTake, onListen, ...rest } = props;
  const { read } = words[useLang()];
  const whole = wholeSentences(taken);
  const isWhole = isSame(whole, taken) || textOf(rest.blocks, whole) === textOf(rest.blocks, taken);
  const fromHere = onListen && (
    <button type="button" class="from-here" aria-label={read.fromHere} onClick={onListen}>
      <Icon is="listen" isFull />
      <span>{read.fromHere}</span>
      <span class="short">{read.listen}</span>
    </button>
  );
  return (
    <Card {...rest} label={word?.word ?? read.highlight} taken={taken}>
      {word && (
        <Meaning key={String(word.from)} {...rest} word={word}>
          {fromHere}
        </Meaning>
      )}
      <div class="colours">
        <span>{read.highlight}</span>
        {COLOURS.map((each) => (
          <button
            key={each}
            type="button"
            data-colour={each}
            aria-label={`${read.highlight}: ${read.colours[each]}`}
            aria-pressed={each === colour}
            onClick={() => onHighlight(each)}
          />
        ))}
        {isMarked && (
          <button type="button" class="b-text" onClick={onRemove}>
            {read.unmark}
          </button>
        )}
      </div>
      <Translated key={`${whole.from} ${whole.to}`} {...rest} taken={whole}>
        {!isWhole && <Button onClick={() => onTake(whole)}>{read.whole}</Button>}
      </Translated>
      {!word && fromHere}
    </Card>
  );
}

/** Between the card and what it is about, and the room it likes to have. In pixels. */
const [AWAY, ENOUGH] = [12, 290];
/** Of the words, at most. */
const LINE = 50;
/** Below the last thing on the card, at most. */
const EDGE = 16;
/** Between the card and the side of the page. */
const SIDE = 8;

type CardProps = Pick<Props, 'taken' | 'paper' | 'sheet' | 'laid' | 'onLost'> & {
  label: string;
  children: ComponentChildren;
};

/** Stands below what was taken, or above it where there is more room, so that it never covers it. */
function Card({ label, taken, paper, sheet, laid, onLost, children }: CardProps) {
  const card = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!card.current || !paper.current || !sheet.current) return;
    const page = paper.current.getBoundingClientRect();
    const { left, top } = sheet.current.getBoundingClientRect();
    const lines = boxesOf(sheet.current, taken)
      .map((box) => ({
        left: box.left + left - page.left,
        right: box.right + left - page.left,
        top: box.top + top - page.top,
        bottom: box.bottom + top - page.top,
      }))
      .filter((line) => line.right > 0 && line.left < page.width); // it may begin on the page before
    if (lines.length === 0) return onLost();
    const highest = Math.min(...lines.map((line) => line.top));
    const lowest = Math.max(...lines.map((line) => line.bottom));
    const [above, below] = [highest - AWAY, page.height - lowest - AWAY];
    // On a phone that lies on its side, one of the two is at least this high.
    const enough = Math.min(ENOUGH, (page.height - LINE) / 2 - AWAY);
    const isBelow = below >= Math.min(enough, above);
    // Most of the page is taken: the card lies over its end.
    const room = Math.max(isBelow ? below : above, enough);
    const near = lines.find((line) => (isBelow ? line.bottom === lowest : line.top === highest));
    const middle = near ? (near.left + near.right) / 2 : page.width / 2;
    const { offsetWidth: width, style } = card.current;
    const from = Math.max(SIDE, Math.min(page.width - width - SIDE, middle - width / 2));
    style.left = `${from}px`;
    style.maxHeight = `${room - SIDE}px`;
    style.top = isBelow ? `${page.height - room}px` : 'auto';
    style.bottom = isBelow ? 'auto' : `${page.height - room}px`;
    card.current.dataset.at = isBelow ? 'below' : 'above';
    card.current.toggleAttribute('data-tight', room < ENOUGH);
    style.setProperty('--tip', `${Math.max(16, Math.min(width - 16, middle - from))}px`);
  }, [taken, laid]);

  // Nothing else on a phone shows that a card goes on.
  const inside = useRef<HTMLDivElement>(null);
  const [isMore, setMore] = useState(false);
  const look = () => {
    const { scrollHeight = 0, scrollTop = 0, clientHeight = 0 } = inside.current ?? {};
    setMore(scrollHeight - scrollTop - clientHeight > EDGE);
  };
  useLayoutEffect(look, [taken, laid]);
  useEffect(() => {
    if (!inside.current) return;
    const watcher = new MutationObserver(look);
    watcher.observe(inside.current, { childList: true, characterData: true, subtree: true });
    return () => watcher.disconnect();
  }, []);
  return (
    <aside class="b-card-word" ref={card} aria-label={label}>
      <div class="inside" ref={inside} onScroll={look}>
        {children}
      </div>
      {isMore && <span class="more" />}
    </aside>
  );
}

type Asked = Pick<Props, 'book' | 'chapter' | 'original' | 'blocks' | 'lang' | 'first'>;

const sectionWith = ({ book, chapter }: Asked, { from }: Stretch): Section['n'] =>
  sectionAt(book, chapter, spotOf(from))?.n ?? 0;

/** Someone who taps the next word at once, or only wanted to tap, asks for nothing. In milliseconds. */
const MEANT = 250;
/** Every answer costs money, and the same word may be tapped again. */
const meanings = new Map<string, string>();

type MeaningProps = Asked & { word: Word; children: ComponentChildren };

/** In the language of the app, and in one more if they have chosen it. */
function Meaning({ word, children, ...asked }: MeaningProps) {
  const own = useLang();
  const also = useAlso();
  const { read } = words[own];
  const [isKnown, setKnown] = useState(() => isSent(asked.book));
  const second = also === own ? undefined : also;
  return (
    <div class="meaning">
      <div class="top">
        <strong lang={asked.lang}>{word.word}</strong>
        {children}
      </div>
      <InLanguage key={own} {...asked} word={word} to={own} onFound={() => setKnown(true)} />
      {isKnown && (
        <div class="also">
          <label>
            <span lang={second}>{second ? LANGUAGES[second].own : read.also}</span>
            <select
              aria-label={read.also}
              value={second ?? ''}
              onChange={({ currentTarget: { value } }) => setAlso(isLanguage(value) ? value : undefined)}
            >
              <option value="">{second ? '–' : read.also}</option>
              {(Object.keys(LANGUAGES) as Language[])
                .filter((lang) => lang !== own)
                .map((lang) => (
                  <option key={lang} value={lang} lang={lang}>
                    {LANGUAGES[lang].own}
                  </option>
                ))}
            </select>
          </label>
          {second && <InLanguage key={second} {...asked} word={word} to={second} />}
        </div>
      )}
    </div>
  );
}

/** `onFound` only for the language of the app. */
type InLanguageProps = Asked & { word: Word; to: Language; onFound?: () => void };

function InLanguage({ word: { word, letter, from, to: end }, to, onFound, ...asked }: InLanguageProps) {
  const { read, trouble } = words[useLang()];
  const { book, chapter, blocks, lang, first } = asked;
  const n = sectionWith(asked, { from, to: end });
  const name = [book.id, n, lang, from, to].join(' ');
  // What we retold brings the meaning of its harder words, in its own language.
  const told = onFound && meaningAt(blocks[from[0]], from[1], letter);
  const known = told ?? meanings.get(name);
  const [meaning, setMeaning] = useState(known);
  const asking = useWork();
  const isOffline = useWaiting();
  const find = () =>
    asking.run(
      async () => {
        const [block, sentence] = from;
        const answer = await withBook(book, chapter, () =>
          api.meaning(book.id, n, { block, sentence, word, lang: to, page: lang }),
        );
        meanings.set(name, answer.meaning);
        return answer.meaning;
      },
      (found) => {
        setMeaning(found);
        onFound?.();
      },
    );

  // It comes back on another day, in the language of the app.
  useEffect(() => {
    if (!meaning || !onFound) return;
    const sentence = textOf(blocks, wholeSentences({ from, to: end }));
    keepWord(book.id, { word, sentence, lang, meaning });
  }, [meaning]);

  const isFree = isSent(book);
  useEffect(() => {
    if (known || !isFree) return;
    const timer = setTimeout(find, MEANT);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <div role="status">
        {meaning ? (
          <p lang={told ? lang : to}>{meaning}</p>
        ) : asking.why ? (
          <p>{trouble[asking.why].join(' ')}</p>
        ) : isOffline ? (
          <p>{trouble.offline.join(' ')}</p>
        ) : (
          (isFree || asking.busy) && <p class="waits">{read.looking}</p>
        )}
      </div>
      {!meaning && !isFree && !asking.busy && (
        <Button onClick={() => first(() => void find())}>{read.meaning(word)}</Button>
      )}
    </>
  );
}

type Answer = { text: string; lang: string; note?: string };

function Translated({ taken, children, ...asked }: Asked & { taken: Stretch; children: ComponentChildren }) {
  const own = useLang();
  const { read, trouble } = words[own];
  const { book, chapter, original, lang, first } = asked;
  const [answer, setAnswer] = useState<Answer>();
  const asking = useWork();
  const isOffline = useWaiting();
  const isOriginal = lang === book.lang;

  const find = async (): Promise<Answer> => {
    if (!book.lang) {
      const to = lang === 'hi' ? 'en' : 'hi';
      const other = await loadText(book, chapter, to);
      // The two are told differently, so a sentence has no twin, but a paragraph has.
      const { from, to: end } = taken;
      const paragraphs: Stretch = {
        from: [from[0], 0, 0],
        to: [end[0], Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
      };
      return { text: textOf(other?.blocks ?? [], paragraphs), lang: to };
    }
    if (!isOriginal) return { text: textOf(original, taken), lang: book.lang };
    const to = otherThan(book.lang, own);
    const ends = [taken, { from: taken.to, to: taken.to }].map((end) => sectionWith(asked, end));
    const translated = await Promise.all([...new Set(ends)].map((n) => translate(book, n, to)));
    return { text: textOf(translatedBlocks(original, translated), taken), lang: to, note: read.translated };
  };

  return (
    <>
      <Pair>
        <Button onClick={() => first(() => void asking.run(find, setAnswer))}>
          {isOriginal || !book.lang ? read.translateIt : read.original}
        </Button>
        {children}
      </Pair>
      <div role="status">
        {asking.busy && <p>{isOffline ? trouble.offline.join(' ') : read.translating}</p>}
        {asking.why && <p>{trouble[asking.why].join(' ')}</p>}
        {answer && (
          <>
            <p class="answer" lang={answer.lang}>
              {answer.text}
            </p>
            {answer.note && <small>{answer.note}</small>}
          </>
        )}
      </div>
    </>
  );
}
