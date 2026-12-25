import type { ComponentChildren, Ref } from 'preact';
import type { Spot } from '../../../shared/book.ts';
import { go } from '../../route.ts';
import { useLang } from '../../session.ts';
import { unlock } from '../../stage/stage.ts';
import { words } from '../../words.ts';
import { KitePicture } from './kite-picture.tsx';
import './reader.css';

export type Slip = 'contents' | 'letters';

type BarProps = {
  /** The slip that hangs from this line now. */
  open?: Slip;
  onOpen: (slip: Slip) => void;
  /** This page's corner is folded. Undefined where there is no page to fold. */
  folded?: boolean;
  onFold: () => void;
};

/** The line above an open book: the ways out, and what helps to read. */
export function ReaderBar({ open, onOpen, folded, onFold }: BarProps) {
  const { places, read } = words[useLang()];
  const watch = () => {
    // A phone lets a video start its sound only after a tap, and this is the last one before the feed.
    unlock();
    go({ at: 'watch' });
  };
  return (
    <nav class="b-reader-bar">
      <button type="button" onClick={() => go({ at: 'books' })}>
        {places.books}
      </button>
      <button type="button" onClick={watch}>
        {places.watch}
      </button>
      <button type="button" aria-expanded={open === 'contents'} onClick={() => onOpen('contents')}>
        {read.contents}
      </button>
      <button type="button" aria-expanded={open === 'letters'} onClick={() => onOpen('letters')}>
        {read.letters}
      </button>
      <button type="button" aria-pressed={folded ?? false} disabled={folded === undefined} onClick={onFold}>
        {read.fold}
      </button>
    </nav>
  );
}

type PagesProps = {
  scroller: Ref<HTMLDivElement>;
  sheet: Ref<HTMLElement>;
  snaps: Ref<HTMLDivElement>;
  /** Of what is on the page. */
  lang: string;
  size: number;
  retold: boolean;
  folded: boolean;
  /** Paper that lies over the page. */
  slip?: ComponentChildren;
  children: ComponentChildren;
};

/** A chapter in columns, one for each page. web/book/leaves.ts measures it. */
export const Pages = ({ scroller, sheet, snaps, lang, size, retold, folded, slip, children }: PagesProps) => (
  <div class="b-book">
    <div class="b-leaves" ref={scroller}>
      <article class="b-words" ref={sheet} lang={lang} data-size={size} data-retold={retold}>
        {children}
      </article>
      <div class="b-snaps" ref={snaps} />
    </div>
    {folded && <div class="b-corner" />}
    {slip}
  </div>
);

/** The page after the last sentence of a section: the kite waits, and nobody has to. */
export const SectionEnd = ({
  after: [block, sentence],
  what,
  children,
}: {
  after: Spot;
  what: string;
  children: ComponentChildren;
}) => (
  <section class="b-end" data-end={`${block}.${sentence}`} lang={useLang()}>
    <KitePicture />
    <p>{what}</p>
    {children}
  </section>
);

type FootProps = {
  /** How long until it is their turn, or what went wrong. */
  left: string;
  /** Tries that again. */
  again?: () => void;
  page: number;
  of: number;
  onTurn: (by: 1 | -1) => void;
};

/** Below the page. The arrows are for a mouse, which can't swipe. */
export function Foot({ left, again, page, of, onTurn }: FootProps) {
  const { read, trouble } = words[useLang()];
  return (
    <footer class="b-foot">
      <span role="status">
        {left}
        {again && (
          <button type="button" class="again" onClick={again}>
            {trouble.again}
          </button>
        )}
      </span>
      <span class="turn">
        <button type="button" aria-label={read.back} onClick={() => onTurn(-1)}>
          ‹
        </button>
        {page > 0 && (
          <span role="img" aria-label={read.page(page, of)}>
            {page} / {of}
          </span>
        )}
        <button type="button" aria-label={read.on} onClick={() => onTurn(1)}>
          ›
        </button>
      </span>
    </footer>
  );
}
