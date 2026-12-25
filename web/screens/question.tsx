import { useEffect, useRef, useState } from 'preact/hooks';
import type { Telling, Thing } from '../../shared/telling.ts';
import { type Said, sendTelling } from '../audio/send.ts';
import { Answer } from './answer.tsx';
import type { Answered, SendingTelling } from './steps.ts';

type Props = {
  story: string;
  part: number;
  said: Said;
  before?: Answered;
  onMade: (telling: Telling, sending: SendingTelling, answered: Answered) => void;
  onFailed: (error: unknown, answered?: Answered) => void;
  onClose: () => void;
};

/** In milliseconds: they see their own word on its card before the video starts. */
const SEE_WORD = 1500;

/** The telling is sent and made while they answer. Leaving stops that. */
export function Question({ story, part, said, before, onMade, onFailed, onClose }: Props) {
  const [thing, setThing] = useState<Thing | null>();
  const [offline, setOffline] = useState(false);
  const sending = useRef<SendingTelling>(null);
  const answered = useRef(before);

  useEffect(() => {
    const sent = sendTelling({ story, part, said, onOffline: setOffline });
    sending.current = sent;
    if (before) sent.answer(before.said);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let left = false;
    let made = false;

    sent.finished.then(
      (telling) => {
        if (left) return;
        const named = telling.thing ?? null;
        setThing(named);
        const show = () => {
          made = true;
          onMade(telling, sent, answered.current ?? {});
        };
        timer = setTimeout(show, named ? SEE_WORD : 0);
      },
      (error) => !left && onFailed(error, answered.current),
    );
    sent.drawn.then(
      (drawn) => drawn && !left && setThing(drawn),
      () => undefined, // `finished` tells why
    );
    return () => {
      left = true;
      clearTimeout(timer);
      if (!made) sent.cancel();
    };
  }, []);

  return (
    <Answer
      story={story}
      part={part}
      thing={thing}
      answered={before}
      offline={offline}
      onSaid={(answer) => {
        answered.current = { said: answer };
        sending.current?.answer(answer);
      }}
      onClose={onClose}
    />
  );
}
