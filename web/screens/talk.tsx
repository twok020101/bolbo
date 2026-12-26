import { useEffect, useRef, useState } from 'preact/hooks';
import { TALK, TALK_IN_ALL } from '../../shared/limits.ts';
import { prepareCleaner } from '../audio/clean.ts';
import type { MicProblem, Recorder } from '../audio/recorder.ts';
import { marksIn } from '../book/kept.ts';
import { useConsent } from '../design/parts/consent.tsx';
import { Kite } from '../design/parts/kite.tsx';
import { Foot, Prompt, Reminders } from '../design/parts/prompt.tsx';
import { Closer } from '../design/parts/top.tsx';
import { Hint, VoiceButton } from '../design/parts/voice.tsx';
import { useLang } from '../session.ts';
import { bookOf, useCue } from '../stories.ts';
import { words } from '../words.ts';
import { useMic } from './mic.ts';
import { afterTalking, NO_HELP, newHelper, type Step } from './steps.ts';

type Props = {
  story: string;
  part: number;
  fold: boolean;
  /** When the kite is gone. */
  onDone: (next: Step) => void;
  onProblem: (why: MicProblem) => void;
  onClose: () => void;
};

/** The kite listens while they tell the story. */
export function Talk({ story, part, fold, onDone, onProblem, onClose }: Props) {
  const lang = useLang();
  const text = words[lang].tell;
  const start = useCue(story, part)?.start?.[lang];
  const book = bookOf(story);
  const consent = useConsent();
  const [next, setNext] = useState<Step>();
  const [kiteGone, setKiteGone] = useState(false);
  const { mic, open, finish } = useMic(
    { talk: TALK, inAll: TALK_IN_ALL },
    { onTake: (take, said, ending) => setNext(afterTalking(take, said, ending)), onProblem },
  );
  const recorder = mic.at === 'open' ? mic.recorder : undefined;
  const { near, hint } = useHelp(recorder);
  const talking = mic.at === 'open' || mic.at === 'closing' || next !== undefined;

  useEffect(prepareCleaner, []);
  useEffect(() => {
    if (next && kiteGone) onDone(next);
  }, [next, kiteGone]);

  return (
    <section class="b-screen">
      <Closer onClose={onClose} />
      <Prompt sub={talking ? (near ? text.near : text.easy) : start && text.startWith(start)}>
        {talking ? text.listening : text.prompt}
      </Prompt>
      {book && <Reminders marks={marksIn(book, part)} />}
      <Kite
        voice={recorder}
        near={near}
        fold={fold}
        away={mic.at === 'closing' || next !== undefined}
        onGone={() => setKiteGone(true)}
      />
      <VoiceButton
        onClick={() => (recorder ? finish() : consent.first(open))}
        disabled={mic.at === 'opening' || mic.at === 'closing' || next !== undefined}
        hint={hint !== 'no' && talking && <Hint story={story} part={part} gone={hint === 'gone'} />}
      >
        {talking ? text.done : text.talk}
      </VoiceButton>
      <Foot>{!talking && text.safe}</Foot>
      {consent.sheet}
    </section>
  );
}

/** In milliseconds. */
const LOOK_EVERY = 200;

function useHelp(recorder: Recorder | undefined) {
  const [help, setHelp] = useState(NO_HELP);
  const helper = useRef(newHelper());
  useEffect(() => {
    if (!recorder) return;
    const timer = setInterval(() => setHelp(helper.current(recorder)), LOOK_EVERY);
    return () => clearInterval(timer);
  }, [recorder]);
  return help;
}
