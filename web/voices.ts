import { useEffect, useMemo, useState } from 'preact/hooks';
import type { TellingView } from '../shared/api.ts';
import type { Telling } from '../shared/telling.ts';
import { api } from './api.ts';
import { newStore } from './store.ts';
import { AS_TOLD, type Choice, choiceIn } from './subtitles.ts';
import { useWork } from './wait.ts';

/**
 * A reel that speaks another language. In a voice like a person's, nobody hears that without asking for it: each of their
 * reels begins with the real voice, each time. An AI storyteller goes on in the language that was chosen last.
 */
const spoken = newStore<Choice>(AS_TOLD);

type Voice = {
  /** What to play. */
  telling: Telling;
  /** Whether it is the real voice. */
  now: Choice;
  /** What they asked for last, while that is still being made. */
  making?: Choice;
  /** It couldn't be made. */
  failed: boolean;
  hear: (next: Choice) => void;
};

/** `isNear`: the reel is beside the one they watch. */
export function useVoice({ telling, teller, likeness }: TellingView, isNear: boolean): Voice {
  const [chosen, setChosen] = useState<Choice>(AS_TOLD);
  const [wanted, setWanted] = useState<Choice>(AS_TOLD);
  const { busy, why, run } = useWork();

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
  const last = spoken.use();
  const first = likeness && teller.ai ? choiceIn(telling, last) : AS_TOLD;
  // The teller may take it back while someone listens. What an AI storyteller says is made before its reel is here.
  useEffect(() => {
    if (wanted !== first && (isNear || !likeness)) make(first);
  }, [isNear, likeness, first]);
  const now = likeness ? chosen : AS_TOLD;
  const audible = useMemo(
    () =>
      now === AS_TOLD
        ? telling
        : { ...telling, audio: { ...telling.audio, url: api.voiceAddress(telling.id, now) } },
    [telling, now],
  );
  return { telling: audible, now, making: busy ? wanted : undefined, failed: why !== undefined, hear };
}
