import { useEffect, useMemo, useState } from 'preact/hooks';
import type { TellingView } from '../shared/api.ts';
import type { Telling } from '../shared/telling.ts';
import { api } from './api.ts';
import { useLang } from './session.ts';
import { newStore } from './store.ts';
import { AS_TOLD, type Choice, choiceIn } from './subtitles.ts';
import { useWork } from './wait.ts';

/**
 * A reel that speaks another language. In a voice like a person's, nobody hears that without asking for it: each of their
 * reels begins with the real voice, each time. An AI storyteller speaks the language of the app, until they choose
 * another one, and then goes on in that.
 */
const spoken = newStore<Choice | undefined>(undefined);

/** The first reel waits this long for a voice that may be there already. In milliseconds. */
const PATIENCE = 1500;

type Voice = {
  /** What to play. */
  telling: Telling;
  /** Whether it is the real voice. */
  now: Choice;
  /** What they asked for last, while that is still being made. */
  making?: Choice;
  /** It couldn't be made. */
  failed: boolean;
  /** The reel should not start yet, or it would have to start again in another voice. */
  waits: boolean;
  hear: (next: Choice) => void;
};

/** The language in which every AI storyteller speaks from now on. */
export const speakIn = spoken.set;

type Spoken = Pick<TellingView, 'telling' | 'teller' | 'likeness'>;

/** What a telling is heard in when nobody has chosen anything on it. */
export function useFirstVoice({ telling, teller, likeness }: Spoken): Choice {
  const app = useLang();
  const last = spoken.use() ?? app;
  return likeness && teller.ai ? choiceIn(telling, last) : AS_TOLD;
}

/** `isNear`: the reel is beside the one they watch. `patience`: how long to wait for a voice when it isn't. */
export function useVoice(view: TellingView, isNear: boolean, patience = PATIENCE): Voice {
  const { telling, teller, likeness } = view;
  const [chosen, setChosen] = useState<Choice>(AS_TOLD);
  const [wanted, setWanted] = useState<Choice>(AS_TOLD);
  const { busy, why, run } = useWork();
  /** Nobody could get the first reel ready before it was on the screen. */
  const [isPatient, setPatient] = useState(!isNear);

  const make = (next: Choice) => {
    setWanted(next);
    run(
      async () => next === AS_TOLD || api.makeVoice(telling.id, next),
      () => setChosen(next),
    );
  };
  const hear = (next: Choice) => {
    if (teller.ai) spoken.set(next);
    make(next);
  };
  const first = useFirstVoice(view);
  // The teller may take it back while someone listens. What an AI storyteller says is made before its reel is here.
  useEffect(() => {
    if (wanted !== first && (isNear || isPatient || !likeness)) make(first);
  }, [isNear, likeness, first]);
  const waits = isPatient && chosen !== first && why === undefined;
  useEffect(() => {
    if (!waits) return setPatient(false);
    const giveUp = setTimeout(() => {
      make(AS_TOLD);
      setPatient(false);
    }, patience);
    return () => clearTimeout(giveUp);
  }, [waits]);
  const now = likeness ? chosen : AS_TOLD;
  const audible = useMemo(
    () =>
      now === AS_TOLD
        ? telling
        : { ...telling, audio: { ...telling.audio, url: api.voiceAddress(telling.id, now) } },
    [telling, now],
  );
  return {
    telling: audible,
    now,
    making: busy ? wanted : undefined,
    failed: why !== undefined,
    waits,
    hear,
  };
}
