import { useEffect, useRef, useState } from 'preact/hooks';
import type { Book } from '../../shared/book.ts';
import { addBook } from '../book/library.ts';
import { BookError } from '../book/refuse.ts';
import { Button } from '../design/parts/buttons.tsx';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { useWork } from '../wait.ts';
import { type Words, words } from '../words.ts';

/** The way in for a book of their own. It is opened here, and stays on this phone until they say yes to sending it. */
export function Bring({ off, onBrought }: { off: boolean; onBrought: (book: Book) => void }) {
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

  const isOver = useDrop(off || opening.busy ? undefined : bring);
  const why = useRef<HTMLParagraphElement>(null);
  // The file may have been dropped far from here.
  useEffect(() => why.current?.scrollIntoView({ block: 'nearest' }), [refused]);

  return (
    <div class="b-bring">
      {isOver && (
        <div class="b-drop">
          <b>{text.shelf.drop}</b>
        </div>
      )}
      {opening.busy ? (
        <p role="status">{text.shelf.opening}</p>
      ) : (
        <>
          {refused !== undefined && (
            <p role="alert" ref={why}>
              {whyNot(refused, text)}
            </p>
          )}
          <Button onClick={() => input.current?.click()}>{text.shelf.bring}</Button>
        </>
      )}
      <small>{text.shelf.stays}</small>
      {!opening.busy && <Button onClick={() => go({ at: 'paper' })}>{text.paper.enter}</Button>}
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

const hasFiles = ({ dataTransfer }: DragEvent) => dataTransfer?.types.includes('Files') ?? false;

/** A file that is dropped anywhere on the window. True while it is held there. */
function useDrop(onFile?: (file: File) => void): boolean {
  const [isOver, setIsOver] = useState(false);
  const latest = useRef(onFile);
  latest.current = onFile;
  useEffect(() => {
    const gone = new AbortController();
    const listen = (type: 'dragover' | 'dragleave' | 'drop', act: (event: DragEvent) => void) =>
      addEventListener(type, (event) => hasFiles(event) && act(event), { signal: gone.signal });
    listen('dragover', () => latest.current && setIsOver(true));
    // It also leaves every part of the page it passes. Only this one has nothing to go to.
    listen('dragleave', ({ relatedTarget }) => relatedTarget ?? setIsOver(false));
    listen('drop', ({ dataTransfer }) => {
      setIsOver(false);
      const [file] = dataTransfer?.files ?? [];
      if (file) latest.current?.(file);
    });
    return () => gone.abort();
  }, []);
  return isOver;
}

function whyNot(error: unknown, { shelf, trouble }: Words): string {
  if (error instanceof BookError) return shelf.refused[error.reason];
  console.error(error);
  // The phone's own database says no with one of these. Anything else is a piece of the app that didn't arrive.
  return error instanceof DOMException ? shelf.refused['not-kept'] : trouble.failed.join(' ');
}
