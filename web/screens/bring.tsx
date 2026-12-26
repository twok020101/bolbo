import { useRef, useState } from 'preact/hooks';
import type { Book } from '../../shared/book.ts';
import { addBook } from '../book/library.ts';
import { BookError } from '../book/refuse.ts';
import { Button } from '../design/parts/buttons.tsx';
import { useLang } from '../session.ts';
import { useWork } from '../wait.ts';
import { type Words, words } from '../words.ts';

/** The way in for a book of their own. It is opened here, and stays on this phone until they say yes to sending it. */
export function Bring({ onBrought }: { onBrought: (book: Book) => void }) {
  const text = words[useLang()];
  const input = useRef<HTMLInputElement>(null);
  const [refused, setRefused] = useState<unknown>();
  const opening = useWork();

  const bring = (file: File) => {
    setRefused(undefined);
    let book: Book | undefined;
    void opening.run(
      async () => {
        try {
          book = await addBook(file);
        } catch (error) {
          setRefused(error);
        }
      },
      // Not when they have gone somewhere else in the meantime.
      () => book && onBrought(book),
    );
  };

  return (
    <div class="b-bring">
      {opening.busy ? (
        <p role="status">{text.shelf.opening}</p>
      ) : (
        <>
          {refused !== undefined && <p role="alert">{whyNot(refused, text)}</p>}
          <Button onClick={() => input.current?.click()}>{text.shelf.bring}</Button>
        </>
      )}
      <small>{text.shelf.stays}</small>
      <input
        ref={input}
        type="file"
        accept=".epub,application/epub+zip"
        aria-label={text.shelf.bring}
        hidden
        onChange={({ currentTarget }) => {
          const [file] = currentTarget.files ?? [];
          if (file) bring(file);
          // So that the same file can be chosen again.
          currentTarget.value = '';
        }}
      />
    </div>
  );
}

function whyNot(error: unknown, { shelf, trouble }: Words): string {
  if (error instanceof BookError) return shelf.refused[error.reason];
  console.error(error);
  // The phone's own database says no with one of these. Anything else is a piece of the app that didn't arrive.
  return error instanceof DOMException ? shelf.refused['not-kept'] : trouble.failed.join(' ');
}
