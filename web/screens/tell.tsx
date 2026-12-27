import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Book } from '../../shared/book.ts';
import { isUpload } from '../../shared/upload.ts';
import { api } from '../api.ts';
import { dropCleaner } from '../audio/clean.ts';
import { isSent } from '../book/sent.ts';
import { Button, Pair, TextButton } from '../design/parts/buttons.tsx';
import { Notice } from '../design/parts/notice.tsx';
import { Foot, Prompt } from '../design/parts/prompt.tsx';
import { Closer } from '../design/parts/top.tsx';
import { WriteField } from '../design/parts/write.tsx';
import { go, leave } from '../route.ts';
import { useLang } from '../session.ts';
import { unlock } from '../stage/stage.ts';
import { isTellable, useBook } from '../stories.ts';
import { type Says, words } from '../words.ts';
import { Prepare } from './prepare.tsx';
import { Question } from './question.tsx';
import { afterFailing, isOnlyHere, type Step } from './steps.ts';
import { Talk } from './talk.tsx';
import { Video } from './video.tsx';

/** A section that can't be told leads to its page, and so does a book that they haven't sent: it asks there. */
export function Tell({ story, part }: { story: string; part: number }) {
  const book = useBook(story);
  // Decided once. What we learn of this section later is said here, before they go back to the page.
  const may = useRef<boolean>(undefined);
  if (book) may.current ??= book !== 'gone' && isTellable(book, part) && isSent(book);
  useEffect(() => {
    if (may.current === false) go({ at: 'read', story, part }, { replace: true });
  }, [book]);
  if (!may.current || !book || book === 'gone') return <section class="b-screen" />;
  return <Telling book={book} part={part} />;
}

/** Telling, the question and the finished video. They are one screen, because the recording lives only here. */
function Telling({ book, part }: { book: Book; part: number }) {
  const { id: story } = book;
  const [step, setStep] = useState<Step>(isUpload(story) ? { at: 'prepare' } : { at: 'talk', fold: true });
  const [onlyFamily, setOnlyFamily] = useState(false);
  const text = words[useLang()];
  const toPage = () => leave({ at: 'read', story, part });
  const talk = () => setStep({ at: 'talk' });
  const write = () => setStep({ at: 'type' });

  useTellingsLeft(step.at === 'talk', () => setStep({ at: 'over', why: 'day' }));
  useWarning(isOnlyHere(step));
  useEffect(() => dropCleaner, []);

  switch (step.at) {
    case 'prepare':
      return (
        <Prepare
          book={book}
          part={part}
          onReady={(onlyFamily) => {
            setOnlyFamily(onlyFamily);
            setStep({ at: 'talk', fold: true });
          }}
          onClose={toPage}
        />
      );

    case 'talk':
      return (
        <Talk
          story={story}
          part={part}
          fold={step.fold ?? false}
          onDone={setStep}
          onProblem={(why) => setStep({ at: 'type', why })}
          onWrite={write}
          onClose={toPage}
        />
      );

    case 'type':
      return (
        <section class="b-screen">
          <Closer onClose={toPage} />
          <Prompt sub={step.why && text.tell.noMic[step.why]}>{text.tell.write}</Prompt>
          <WriteField
            label={text.tell.write}
            note={text.tell.readByUs}
            ok={text.tell.done}
            tapped={!step.why}
            onText={(said) => {
              unlock();
              setStep({ at: 'question', said });
            }}
          />
          <Foot>
            <TextButton onClick={talk}>{text.tell.aloud}</TextButton>
          </Foot>
        </section>
      );

    case 'silent':
      return (
        <Trouble says={text.tell.trouble.silent} onClose={toPage}>
          <Button onClick={talk}>{text.tell.again}</Button>
          <TextButton onClick={write}>{text.tell.write}</TextButton>
        </Trouble>
      );

    case 'kept':
      return (
        <Trouble says={text.tell.trouble[step.flaw]} onClose={toPage}>
          <Pair>
            <Button
              onClick={() => {
                unlock();
                setStep({ at: 'question', said: step.take });
              }}
            >
              {text.tell.use}
            </Button>
            <Button onClick={talk}>{text.tell.again}</Button>
          </Pair>
        </Trouble>
      );

    case 'question':
      return (
        <Question
          story={story}
          part={part}
          said={step.said}
          before={step.answered}
          onMade={(telling, sending, answered) =>
            setStep({ at: 'video', said: step.said, answered, telling, sending })
          }
          onFailed={(error, answered) => setStep(afterFailing(error, step.said, answered))}
          onClose={toPage}
        />
      );

    case 'video': {
      const { said, answered, telling, sending } = step;
      const leaveIt = (next: Step) => {
        sending.cancel();
        setStep(next);
      };
      return (
        <Video
          telling={telling}
          sending={sending}
          onlyFamily={onlyFamily}
          onRetry={() => leaveIt({ at: 'question', said, answered })}
          onAgain={() => leaveIt({ at: 'talk' })}
        />
      );
    }

    case 'stopped': {
      const { why, said, answered } = step;
      const what = why === 'notPrepared' ? text.tell.notPrepared : text.trouble[why][0];
      return (
        <Trouble says={[what, text.tell.stillHere]} onClose={toPage}>
          <Button
            onClick={() => {
              unlock();
              setStep({ at: 'question', said, answered });
            }}
          >
            {text.trouble.again}
          </Button>
        </Trouble>
      );
    }

    case 'over':
      return (
        <Trouble says={text.trouble[step.why]} onClose={toPage}>
          <Button onClick={() => go({ at: 'watch' })}>{text.places.watch}</Button>
        </Trouble>
      );
  }
}

/** What happened, what is safe, and what they can do now. */
const Trouble = ({
  says: [what, now],
  children,
  onClose,
}: {
  says: Says;
  children: ComponentChildren;
  onClose: () => void;
}) => (
  <section class="b-screen">
    <Closer onClose={onClose} />
    <Notice what={what} now={now}>
      {children}
    </Notice>
  </section>
);

/** Better to hear it before telling a story than after. Someone new, or offline, is not told anything. */
function useTellingsLeft(willTell: boolean, onNone: () => void) {
  useEffect(() => {
    if (!willTell) return;
    let gone = false;
    api.me().then(
      ({ left }) => left === 0 && !gone && onNone(),
      () => undefined,
    );
    return () => {
      gone = true;
    };
  }, [willTell]);
}

/** The browser asks before it closes the page. While something is being sent, send.ts does this itself. */
function useWarning(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [on]);
}
