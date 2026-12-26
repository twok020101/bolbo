import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { type Bit, bitsOf, type Slice } from '../../book/slices.ts';
import { pictureOf } from '../../stage/files.ts';
import './text.css';

/**
 * The words of a book. Each block has its number in the chapter as `data-b`, and each sentence its number in the block
 * as `data-s`, so that a place in the text can be found again on any page.
 */
export const Text = ({ slices, ...rest }: { slices: Slice[] } & Where) => (
  <>
    {slices.map((slice) => (
      <BlockOf key={slice.at} {...rest} {...slice} />
    ))}
  </>
);

type Where = {
  story: string;
  /** The page has a card for every word, also for the harder ones. Otherwise those open a slip of their own. */
  hasCards?: boolean;
};

const BlockOf = ({ story, hasCards, ...slice }: Slice & Where) => (
  <>
    <WordsOf story={story} hasCards={hasCards} {...slice} />
    {slice.block.notes?.map(([mark, text]) => (
      <p key={mark} class="note">
        {mark} {text}
      </p>
    ))}
  </>
);

function WordsOf({ story, hasCards, block, at, sentences }: Slice & Where) {
  const inside = (
    <>
      {block.art && (
        <img
          class="art"
          data-picture={block.art}
          src={pictureOf(story, block.art)}
          alt=""
          loading="lazy"
          decoding="async"
        />
      )}
      {sentences.map((s) => (
        <span key={s} class="b-sentence" data-s={s}>
          {bitsOf(block, s).map((bit, i) => (
            <BitOf key={i} hasCards={hasCards} {...bit} />
          ))}
        </span>
      ))}
    </>
  );
  switch (block.k) {
    case 'h2':
      return <h2 data-b={at}>{inside}</h2>;
    case 'h3':
      return <h3 data-b={at}>{inside}</h3>;
    case 'quote':
      return <blockquote data-b={at}>{inside}</blockquote>;
    case 'gap':
      return <hr />;
    case 'pic':
      return null;
    default:
      return (
        <p data-b={at} class={block.k === 'p' ? undefined : block.k}>
          {inside}
        </p>
      );
  }
}

function BitOf({ t, em, meaning, after, hasCards }: Bit & Pick<Where, 'hasCards'>) {
  if (meaning && hasCards) {
    return (
      <span class="b-word">
        <button type="button">{t}</button>
        {after}
      </span>
    );
  }
  if (meaning) return <Word word={t} meaning={meaning} after={after} />;
  return em ? <em>{t}</em> : t;
}

/** A harder word. It opens a slip with an easier one, and any tap closes that again. */
function Word({ word, meaning, after }: { word: string; meaning: string; after?: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const shut = () => setOpen(false);
    const onKey = ({ key }: KeyboardEvent) => key === 'Escape' && shut();
    document.addEventListener('click', shut);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', shut);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <span class="b-word">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {word}
      </button>
      <output>{open && <Slip>{meaning}</Slip>}</output>
      {after}
    </span>
  );
}

/** Space between a slip and the edge of the page. */
const EDGE = 16;

function Slip({ children }: { children: string }) {
  const slip = useRef<HTMLSpanElement>(null);

  // It starts under its word: further left when it would stick out of the page, and above it on the last line.
  useLayoutEffect(() => {
    const page = slip.current?.closest('.b-book, .b-page')?.getBoundingClientRect();
    if (!slip.current || !page) return;
    const box = slip.current.getBoundingClientRect();
    const over = box.right + EDGE - page.right;
    if (over > 0) slip.current.style.left = `${-over}px`;
    if (box.bottom > page.bottom) slip.current.dataset.up = '';
  }, []);

  return (
    <span class="b-slip" ref={slip}>
      {children}
    </span>
  );
}
