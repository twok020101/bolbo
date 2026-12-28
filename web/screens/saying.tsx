import type { ComponentChild } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { HeardTalk } from '../../shared/api.ts';
import { MEET_IN_ALL, MEET_LETTERS, MEET_TALK } from '../../shared/limits.ts';
import { dropCleaner, prepareCleaner } from '../audio/clean.ts';
import type { Take } from '../audio/recorder.ts';
import { turnOf } from '../audio/turn.ts';
import { TextButton } from '../design/parts/buttons.tsx';
import { useTalkConsent } from '../design/parts/consent.tsx';
import { LineField } from '../design/parts/line.tsx';
import { Foot } from '../design/parts/prompt.tsx';
import { VoiceButton } from '../design/parts/voice.tsx';
import { useLang } from '../session.ts';
import { unlock } from '../stage/stage.ts';
import { words } from '../words.ts';
import { useMic } from './mic.ts';
import { isHeard } from './steps.ts';

/** What the reader says: a recording, or typed. */
export type Mine = Take | string;

type Options = {
  /** For a screen reader: what the field to type in is for. */
  label: string;
  /** It can't be used yet, or not now. */
  off: boolean;
  /** Changes with each turn, so that the field is empty again. */
  turn: number;
  onSaid: (mine: Mine) => void;
  /** The microphone is about to open, so nobody else may talk. */
  onStart: () => void;
  /** Said under the button, beside the way to type. */
  under?: ComponentChild;
};

/** The ways to say something to someone from a book: the round button, or a line to type. For a screen to put in place. */
export function useSaying({ label, off, turn, onSaid, onStart, under }: Options) {
  const { meet, tell, answer } = words[useLang()];
  const [typing, setTyping] = useState<{ tapped: boolean }>();
  const [note, setNote] = useState<string>();
  const consent = useTalkConsent();

  const { mic, open, finish } = useMic(
    { talk: MEET_TALK, inAll: MEET_IN_ALL },
    {
      onTake: (take, said) => (isHeard(said) ? onSaid(take) : setNote(answer.notHeard)),
      onProblem(why) {
        setNote(tell.noMic[why]);
        setTyping({ tapped: false });
      },
    },
  );
  const recorder = mic.at === 'open' ? mic.recorder : undefined;

  useEffect(() => {
    prepareCleaner();
    return dropCleaner;
  }, []);

  const listen = () => {
    setNote(undefined);
    onStart();
    void open();
  };

  return {
    isListening: recorder !== undefined,
    note,
    /** Without one, what was said last is all right. */
    setNote,
    field: typing && (
      <LineField
        key={turn}
        label={label}
        hint={meet.type}
        letters={MEET_LETTERS}
        {...typing}
        onLine={(line) => {
          unlock();
          onSaid(line);
        }}
      />
    ),
    below: (
      <>
        <VoiceButton
          away={typing !== undefined}
          disabled={off || mic.at === 'opening' || mic.at === 'closing'}
          voice={recorder}
          onClick={() => (recorder ? finish() : consent.first(listen))}
        >
          {recorder ? tell.done : tell.talk}
        </VoiceButton>
        <Foot>
          {recorder && tell.listening}
          {mic.at === 'closed' && (
            <>
              {under}
              {typing ? (
                <TextButton onClick={() => setTyping(undefined)}>{meet.aloud}</TextButton>
              ) : (
                !off && (
                  <TextButton onClick={() => consent.first(() => setTyping({ tapped: true }))}>
                    {meet.type}
                  </TextButton>
                )
              )}
            </>
          )}
        </Foot>
        {consent.sheet}
      </>
    ),
  };
}

/** Undefined when nothing was heard. `hear` writes it down. */
export async function wordsOf(mine: Mine, hear: (mp3: Blob) => Promise<HeardTalk>) {
  if (typeof mine === 'string') return { text: mine };
  const mp3 = await turnOf(mine);
  const heard = mp3 && (await hear(mp3));
  return heard?.text ? heard : undefined;
}
