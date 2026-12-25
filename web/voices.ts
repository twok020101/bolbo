import { useEffect, useMemo, useState } from 'preact/hooks';
import type { TellingView } from '../shared/api.ts';
import type { Telling } from '../shared/telling.ts';
import { api } from './api.ts';
import { AS_TOLD, type Choice } from './subtitles.ts';
import { useWork } from './wait.ts';

/**
 * A reel that speaks another language, in a voice like its teller's. Nobody hears that without asking for it: every reel
 * begins with the real voice, each time.
 */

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
export function useVoice({ telling, likeness }: TellingView, isNear: boolean): Voice {
  const [chosen, setChosen] = useState<Choice>(AS_TOLD);
  const [wanted, setWanted] = useState<Choice>(AS_TOLD);
  const { busy, why, run } = useWork();

  const hear = (next: Choice) => {
    setWanted(next);
    run(
      async () => next === AS_TOLD || api.makeVoice(telling.id, next),
      () => setChosen(next),
    );
  };
  // The teller may take it back while someone listens.
  useEffect(() => {
    if (wanted !== AS_TOLD && (isNear || !likeness)) hear(AS_TOLD);
  }, [isNear, likeness]);
  const now = likeness ? chosen : AS_TOLD;
  const spoken = useMemo(
    () =>
      now === AS_TOLD
        ? telling
        : { ...telling, audio: { ...telling.audio, url: api.voiceAddress(telling.id, now) } },
    [telling, now],
  );
  return { telling: spoken, now, making: busy ? wanted : undefined, failed: why !== undefined, hear };
}
