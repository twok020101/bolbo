import { useState } from 'preact/hooks';
import { ANSWER_IN_ALL, ANSWER_LETTERS, ANSWER_TALK } from '../../shared/limits.ts';
import type { Thing } from '../../shared/telling.ts';
import type { Said } from '../audio/send.ts';
import { Asker } from '../design/parts/asker.tsx';
import { TextButton } from '../design/parts/buttons.tsx';
import { AnswerCard } from '../design/parts/card.tsx';
import { useConsent } from '../design/parts/consent.tsx';
import { LineField } from '../design/parts/line.tsx';
import { Ask, Foot, Prompt } from '../design/parts/prompt.tsx';
import { Closer } from '../design/parts/top.tsx';
import { VoiceButton } from '../design/parts/voice.tsx';
import { useLang } from '../session.ts';
import { unlock } from '../stage/stage.ts';
import { useCue } from '../stories.ts';
import { words } from '../words.ts';
import { useMic } from './mic.ts';
import { type Answered, isHeard } from './steps.ts';

type Props = {
  story: string;
  part: number;
  /** A relative answers. They can close the screen, but not skip the question. */
  forFamily?: boolean;
  /** What is being drawn. Undefined while we wait to know, null when there is nothing to draw. */
  thing?: Thing | null;
  /** They answered before, and this is another try at sending it. */
  answered?: Answered;
  offline?: boolean;
  /** With nothing when they skip. */
  onSaid: (said?: Said) => void;
  onClose: () => void;
};

/** Someone from the story asks one question. After the answer, their word is on a card while it is drawn. */
export function Answer({ story, part, forFamily, thing, answered, offline, onSaid, onClose }: Props) {
  const lang = useLang();
  const { answer: text, tell, trouble } = words[lang];
  const question = useCue(story, part)?.question[lang];
  const consent = useConsent();
  const [answer, setAnswer] = useState(answered);
  const [typing, setTyping] = useState<{ tapped: boolean }>();
  const [note, setNote] = useState<string>();

  const say = (said?: Said) => {
    setAnswer({ said });
    onSaid(said);
  };
  const { mic, open, finish } = useMic(
    { talk: ANSWER_TALK, inAll: ANSWER_IN_ALL },
    {
      onTake: (take, said) => (isHeard(said) ? say(take) : setNote(text.notHeard)),
      onProblem(why) {
        setNote(tell.noMic[why]);
        setTyping({ tapped: false });
      },
    },
  );
  const recorder = mic.at === 'open' ? mic.recorder : undefined;

  const talk = () => {
    setNote(undefined);
    void open();
  };
  /** Typing or skipping is a tap too, so the video may start its sound by itself. */
  const inTap = (said?: string) => {
    unlock();
    say(said);
  };

  const typed = typeof answer?.said === 'string' ? answer.said : undefined;
  const showCard = answer?.said !== undefined && thing !== null;

  return (
    <section class="b-screen b-full b-say">
      <Closer onClose={onClose} />
      <Ask>
        <Prompt sub={note ?? (forFamily && text.onlyFamily)}>{question}</Prompt>
        {typing && !answer && question && (
          <LineField label={question} hint={text.hint} letters={ANSWER_LETTERS} {...typing} onLine={inTap} />
        )}
      </Ask>
      <Asker story={story} part={part} answered={answer !== undefined}>
        {showCard && <AnswerCard said={typed ?? '…'} thing={thing} />}
      </Asker>
      <VoiceButton
        away={typing !== undefined || answer !== undefined}
        disabled={mic.at === 'opening' || mic.at === 'closing'}
        voice={recorder}
        onClick={() => (recorder ? finish() : consent.first(talk))}
      >
        {recorder ? tell.done : tell.talk}
      </VoiceButton>
      {answer ? (
        <Foot status>{offline ? trouble.offline.join(' ') : showCard ? text.drawing : text.making}</Foot>
      ) : (
        <Foot>
          {recorder && tell.listening}
          {mic.at === 'closed' && !typing && (
            <TextButton onClick={() => consent.first(() => setTyping({ tapped: true }))}>
              {text.type}
            </TextButton>
          )}
          {mic.at === 'closed' && !forFamily && <TextButton onClick={() => inTap()}>{text.skip}</TextButton>}
        </Foot>
      )}
      {consent.sheet}
    </section>
  );
}
