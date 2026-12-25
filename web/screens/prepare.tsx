import { useEffect } from 'preact/hooks';
import type { Book } from '../../shared/book.ts';
import { prepare, useWaiting } from '../book/sent.ts';
import { Button, Pair } from '../design/parts/buttons.tsx';
import { Notice } from '../design/parts/notice.tsx';
import { Prompt } from '../design/parts/prompt.tsx';
import { Closer } from '../design/parts/top.tsx';
import { TryAgain } from '../design/parts/trouble.tsx';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { useLoad } from '../wait.ts';
import { words } from '../words.ts';

type Props = {
  book: Book;
  part: number;
  /** They can tell it. `onlyFamily`: and everyone else may not see the video. */
  onReady: (onlyFamily: boolean) => void;
  /** Back to the page. */
  onClose: () => void;
};

/** Before someone tells a section of their own book: our server reads it, or says that it is only for reading. */
export function Prepare({ book, part, onReady, onClose }: Props) {
  const { tell, read, trouble, places } = words[useLang()];
  const { value, why, again } = useLoad(() => prepare(book, part));
  const isOffline = useWaiting();
  const { ready } = tell;

  useEffect(() => {
    if (value?.tellable && !value.onlyFamily) onReady(false);
  }, [value]);

  const content = () => {
    if (why === 'gone' || why === 'books') {
      const [what, now] = why === 'gone' ? ready.forgotten : trouble.books;
      return (
        <Notice what={what} now={now}>
          <Button onClick={() => go({ at: 'books' })}>{places.books}</Button>
        </Notice>
      );
    }
    if (why) return <TryAgain why={why} onAgain={again} />;
    if (value && !value.tellable) {
      const [what, now] = ready.readOnly[value.all ? 'book' : 'part'];
      return (
        <Notice what={what} now={now}>
          <Button onClick={onClose}>{read.goOn}</Button>
        </Notice>
      );
    }
    if (value?.onlyFamily) {
      return (
        <Notice what={ready.onlyFamily[0]} now={ready.onlyFamily[1]}>
          <Pair>
            <Button onClick={() => onReady(true)}>{ready.anyway}</Button>
            <Button onClick={onClose}>{read.goOn}</Button>
          </Pair>
        </Notice>
      );
    }
    return (
      <Prompt sub={<span role="status">{isOffline ? trouble.offline.join(' ') : ready.wait}</span>}>
        {ready.title}
      </Prompt>
    );
  };

  return (
    <section class="b-screen">
      <Closer onClose={onClose} />
      {content()}
    </section>
  );
}
