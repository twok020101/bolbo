import { useState } from 'preact/hooks';
import { consentWords } from '../../shared/consent.ts';
import { ANSWER_LETTERS } from '../../shared/limits.ts';
import type { Thing } from '../../shared/telling.ts';
import type { Said } from '../audio/send.ts';
import { Asker } from '../design/parts/asker.tsx';
import { Button, TextButton } from '../design/parts/buttons.tsx';
import { Heading } from '../design/parts/heading.tsx';
import { Notice } from '../design/parts/notice.tsx';
import { Closer } from '../design/parts/top.tsx';
import { agree, hasAgreed, useLang } from '../session.ts';
import { unlock } from '../stage/stage.ts';
import { usePart } from '../stories.ts';
import { words } from '../words.ts';
import '../design/parts/field.css';

type Props = {
  story: string;
  part: number;
  forFamily?: boolean;
  thing?: Thing | null;
  offline?: boolean;
  onSaid: (said?: Said) => void;
  onClose: () => void;
};

/** A stand-in with typing only, until the question screen of the `tell` worker takes this file's place. */
export function Answer({ story, part, forFamily, thing, offline, onSaid, onClose }: Props) {
  const lang = useLang();
  const { answer: text, trouble } = words[lang];
  const question = usePart(story, part)?.question[lang];
  const [step, setStep] = useState<'asked' | 'consent' | 'typing' | 'said'>('asked');
  const [said, setSaid] = useState('');
  return (
    <section class="b-screen">
      <Closer onClose={onClose} />
      <Heading note={forFamily ? text.onlyFamily : undefined}>{question}</Heading>
      {step === 'consent' && (
        <Notice what={consentWords[lang]}>
          <Button
            onClick={() => {
              agree();
              setStep('typing');
            }}
          >
            {lang === 'hi' ? 'मंज़ूर है' : 'I agree'}
          </Button>
        </Notice>
      )}
      {step === 'typing' && (
        <form
          class="b-field"
          onSubmit={(event) => {
            event.preventDefault();
            if (!said.trim()) return;
            unlock();
            setStep('said');
            onSaid(said.trim());
          }}
        >
          <input
            type="text"
            maxLength={ANSWER_LETTERS}
            aria-label={question}
            placeholder={text.hint}
            value={said}
            onInput={(event) => setSaid(event.currentTarget.value)}
          />
          <Button submit>{text.ok}</Button>
        </form>
      )}
      <Asker story={story} part={part}>
        {step === 'said' && (thing?.said ?? said)}
      </Asker>
      {step === 'said' && <p role="status">{offline ? trouble.offline.join(' ') : text.drawing}</p>}
      {step === 'asked' && (
        <TextButton onClick={() => setStep(hasAgreed() ? 'typing' : 'consent')}>{text.type}</TextButton>
      )}
    </section>
  );
}
