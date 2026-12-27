import type { ComponentChildren, Ref } from 'preact';
import type { Spot } from '../../../shared/book.ts';
import { go } from '../../route.ts';
import { useLang } from '../../session.ts';
import { unlock } from '../../stage/stage.ts';
import { words } from '../../words.ts';
import { Icon, type IconName } from './icons.tsx';
import { KitePicture } from './kite-picture.tsx';
import './reader.css';

export type Slip = 'contents' | 'translate' | 'letters';
const SLIPS: Slip[] = ['contents', 'translate', 'letters'];

type BarProps = {
  /** The slip that hangs from this line now. */
  open?: Slip;
  onOpen: (slip: Slip) => void;
  /** This page has a bookmark. Undefined where there is no page to put one on. */
  marked?: boolean;
  onBookmark: () => void;
};

/** The line above an open book: the ways out, and what helps to read. Every tool has its name under its sign. */
export function ReaderBar({ open, onOpen, marked, onBookmark }: BarProps) {
  const { places, read } = words[useLang()];
  const watch = () => {
    // A phone lets a video start its sound only after a tap, and this is the last one before the feed.
    unlock();
    go({ at: 'watch' });
  };
  return (
    <nav class="b-reader-bar">
      <Tool is="books" name={places.books} onClick={() => go({ at: 'books' })} />
      <Tool is="watch" name={places.watch} onClick={watch} />
      <span class="gap" />
      {SLIPS.map((slip) => (
        <Tool
          key={slip}
          is={slip}
          name={read[slip]}
          aria-expanded={open === slip}
          onClick={() => onOpen(slip)}
        />
      ))}
      <Tool
        is="bookmark"
        isFull={marked}
        name={read.bookmark}
        aria-pressed={marked ?? false}
        disabled={marked === undefined}
        onClick={onBookmark}
      />
    </nav>
  );
}

type ToolProps = {
  is: IconName;
  isFull?: boolean;
  name: string;
  onClick: () => void;
  disabled?: boolean;
  'aria-expanded'?: boolean;
  'aria-pressed'?: boolean;
};

const Tool = ({ is, isFull, name, ...rest }: ToolProps) => (
  <button type="button" {...rest}>
    <Icon is={is} isFull={isFull} />
    {name}
  </button>
);

type PagesProps = {
  paper: Ref<HTMLDivElement>;
  scroller: Ref<HTMLDivElement>;
  sheet: Ref<HTMLElement>;
  behind: Ref<HTMLDivElement>;
  spoken: Ref<HTMLDivElement>;
  /** Of what is on the page. */
  lang: string;
  size: number;
  retold: boolean;
  /** This page has a bookmark. */
  ribbon: false | { isDropping: boolean; onDropped: () => void };
  onTurn: (by: 1 | -1) => void;
  /** Paper that lies over the page. */
  slip?: ComponentChildren;
  children: ComponentChildren;
};

/** A chapter in columns, one for each page. web/book/leaves.ts measures it, and web/book/flip.ts turns it. */
export function Pages(props: PagesProps) {
  const { paper, scroller, sheet, behind, spoken, lang, size, retold, ribbon, onTurn, slip, children } =
    props;
  const { read } = words[useLang()];
  return (
    <div class="b-desk">
      <Arrow name={read.back} onClick={() => onTurn(-1)}>
        ‹
      </Arrow>
      <div class="b-book" ref={paper} data-size={size}>
        <div class="b-leaves" ref={scroller}>
          <div class="b-behind" ref={behind} />
          <div class="b-spoken" ref={spoken} />
          <article class="b-words" ref={sheet} lang={lang} data-size={size} data-retold={retold}>
            {children}
          </article>
        </div>
        {ribbon && <div class="b-ribbon" data-new={ribbon.isDropping} onAnimationEnd={ribbon.onDropped} />}
        {slip}
      </div>
      <Arrow name={read.on} onClick={() => onTurn(1)}>
        ›
      </Arrow>
    </div>
  );
}

/** Beside the book, where there is a mouse. It doesn't take the focus, or Shift and the space bar would press it again. */
const Arrow = ({ name, onClick, children }: { name: string; onClick: () => void; children: string }) => (
  <button
    type="button"
    class="b-arrow"
    aria-label={name}
    onMouseDown={(event) => event.preventDefault()}
    onClick={onClick}
  >
    {children}
  </button>
);

/**
 * The page after the last sentence of a section: the kite waits, and nobody has to. Where two pages lie open it is
 * always the right one, and then the left one may be blank but for a kite.
 */
export const SectionEnd = ({
  after: [block, sentence],
  what,
  line,
  children,
}: {
  after: Spot;
  what: string;
  /** What that means. */
  line?: string | undefined;
  children: ComponentChildren;
}) => (
  <>
    <div class="b-blank" data-end={`${block}.${sentence}`} hidden>
      <KitePicture />
    </div>
    <section class="b-end" data-end={`${block}.${sentence}`} lang={useLang()}>
      <KitePicture />
      <p>
        {what}
        {line && <small>{line}</small>}
      </p>
      {children}
    </section>
  </>
);

type FootProps = {
  /** The button that lets a voice read. Not on the page after a section, or for a language that no voice speaks. */
  children?: ComponentChildren;
  /** How long until it is their turn, or what went wrong. */
  left: string;
  /** Tries that again. */
  again?: () => void;
  page: number;
  /** The page on the right, when two lie open. */
  beside?: number;
  of: number;
};

/** Below the page. */
export function Foot({ children, left, again, page, beside, of }: FootProps) {
  const { read, trouble } = words[useLang()];
  return (
    <footer class="b-foot">
      {children}
      <span role="status">
        {left}
        {again && (
          <button type="button" class="again" onClick={again}>
            {trouble.again}
          </button>
        )}
      </span>
      {page > 0 && (
        <span class="page" role="img" aria-label={read.page(page, of)}>
          {beside ? `${page}–${beside}` : page} / {of}
        </span>
      )}
    </footer>
  );
}
