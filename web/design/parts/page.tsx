import type { ComponentChildren, Ref } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Lang, Part, Stage, Story } from '../../../shared/story.ts';
import { pictureOf } from '../../stage/files.ts';
import { bitsOf } from '../../stories.ts';
import { words } from '../../words.ts';
import { Flap, TextButton } from './buttons.tsx';
import './page.css';

/** Which part this is, and the way to the other language. */
export function PartBar({
  part,
  parts,
  lang,
  onLang,
}: {
  part: number;
  parts: number;
  lang: Lang;
  onLang: (lang: Lang) => void;
}) {
  const other = lang === 'hi' ? 'en' : 'hi';
  return (
    <div class="b-bar">
      <span>
        <span class="b-parts" aria-hidden="true">
          {Array.from({ length: parts }, (_, i) => (
            <i key={i} data-on={i + 1 === part || undefined} />
          ))}
        </span>
        {words[lang].part(part)}
      </span>
      <TextButton lang={other} onClick={() => onLang(other)}>
        {words[lang].otherLang}
      </TextButton>
    </div>
  );
}

/** Space between a slip and the edge of the page. */
const EDGE = 16;

function Slip({ children }: { children: string }) {
  const slip = useRef<HTMLSpanElement>(null);

  // It starts under its word, or further left when it would stick out of the page.
  useLayoutEffect(() => {
    const page = slip.current?.closest('.b-page');
    if (!slip.current || !page) return;
    const over = slip.current.getBoundingClientRect().right + EDGE - page.getBoundingClientRect().right;
    if (over > 0) slip.current.style.left = `${-over}px`;
  }, []);

  return (
    <span class="b-slip" ref={slip}>
      {children}
    </span>
  );
}

type PageProps = {
  story: Story;
  part: number;
  lang: Lang;
  text: Part;
  art: Stage['art'];
  /** What follows the last line. */
  children?: ComponentChildren;
  pageRef?: Ref<HTMLElement>;
};

/** One part of a story. Its blocks are the same in both languages, so that a reader's place can be found again. */
export function Page({ story, part, lang, text, art, children, pageRef }: PageProps) {
  /** The word whose meaning is open, by paragraph and place in it. */
  const [open, setOpen] = useState('');
  const title = story.title[lang];

  return (
    <article
      class="b-page"
      lang={lang}
      ref={pageRef}
      onClick={() => setOpen('')}
      onKeyDown={({ key }) => key === 'Escape' && setOpen('')}
    >
      <h1 class={part > 1 ? 'credit' : ''} tabIndex={-1}>
        {part > 1 ? `${title}, ${text.credit[lang]}` : title}
      </h1>
      {part === 1 && <p class="credit">{text.credit[lang]}</p>}
      {text.text[lang].map((paragraph, i) => (
        <p key={i} class={part > 1 && i === 0 ? 'first' : ''}>
          {art[i] && (
            <img
              class="art"
              data-picture={art[i]}
              src={pictureOf(story.id, art[i])}
              alt=""
              loading="lazy"
              decoding="async"
            />
          )}
          {bitsOf(paragraph).map((bit, j) => {
            if (typeof bit === 'string') return bit;
            const id = `${i}.${j}`;
            return (
              <span key={id} class="b-word">
                <button
                  type="button"
                  aria-expanded={open === id}
                  onClick={(event) => {
                    event.stopPropagation();
                    setOpen(open === id ? '' : id);
                  }}
                >
                  {bit.word}
                </button>
                <output>{open === id && <Slip>{bit.meaning}</Slip>}</output>
              </span>
            );
          })}
        </p>
      ))}
      <p class="last">{text.last[lang]}</p>
      {children}
    </article>
  );
}

/** The bottom edge of the page: the one thing to do next. */
export function PageEnd({ children, onClick }: { children: string; onClick: () => void }) {
  const end = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!end.current) return;
    const watcher = new IntersectionObserver(([entry]) => entry?.isIntersecting && setSeen(true), {
      threshold: 0.35,
    });
    watcher.observe(end.current);
    return () => watcher.disconnect();
  }, []);

  return (
    <div class="b-page-end" data-seen={seen || undefined} ref={end}>
      <Flap onClick={onClick}>{children}</Flap>
    </div>
  );
}
