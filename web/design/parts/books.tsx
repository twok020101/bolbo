import type { ComponentChildren } from 'preact';
import type { Book } from '../../../shared/book.ts';
import { useLang } from '../../session.ts';
import { Flap } from './buttons.tsx';
import { Cover, isPlain } from './cover.tsx';
import './books.css';

type Props = {
  book: Book;
  /** Who wrote it, or in whose words it is. */
  writer: string;
  /** How long it takes. */
  time: string;
  onOpen: () => void;
};

/** The book they are in, on a sheet of paper that is folded where it goes on. `children` is what its other page says. */
export function OpenBookRow({
  book,
  writer,
  place,
  fold,
  onOpen,
  children,
}: Omit<Props, 'time'> & { place: string; fold: string; children?: ComponentChildren }) {
  return (
    <div class="b-now">
      <button type="button" onClick={onOpen}>
        <Cover book={book} bare />
        <span class="about">
          <b lang={book.original ? undefined : book.lang}>{book.title[useLang()]}</b>
          {writer && <small>{writer}</small>}
          <small>{place}</small>
        </span>
      </button>
      {children}
      <Flap onClick={onOpen}>{fold}</Flap>
    </div>
  );
}

/** Two side by side on a phone. */
export const Books = ({ children }: { children: ComponentChildren }) => <ul class="b-books">{children}</ul>;

/** A book among the others. `children` is a smaller choice under it. */
export const BookTile = ({
  book,
  writer,
  time,
  onOpen,
  children,
}: Props & { children?: ComponentChildren }) => (
  <li>
    <button type="button" onClick={onOpen}>
      <span class="hinge">
        <Cover book={book} />
      </span>
      {writer && !isPlain(book) && <small>{writer}</small>}
      <small>{time}</small>
    </button>
    {children}
  </li>
);
