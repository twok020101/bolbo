import { useEffect, useRef, useState } from 'preact/hooks';
import {
  type Ending,
  MicError,
  type MicProblem,
  type Recorder,
  record,
  type Take,
} from '../audio/recorder.ts';
import { unlock } from '../stage/stage.ts';

type Mic =
  | { at: 'closed' }
  /** The phone may be asking them for permission. */
  | { at: 'opening' }
  | { at: 'open'; recorder: Recorder }
  /** The recording is being read. */
  | { at: 'closing' };

type Listener = {
  /** `said` is how many seconds they talked. `ending` is set when it ended by itself. */
  onTake: (take: Take, said: number, ending?: Ending) => void;
  onProblem: (why: MicProblem) => void;
};

/** In seconds. A second tap this soon is a shaky hand, not "Done". */
const SHAKY = 1;

/** The microphone of one screen. It closes when the screen is left, even if the phone was still asking. */
export function useMic(limits: { talk: number; inAll: number }, { onTake, onProblem }: Listener) {
  const [mic, setMic] = useState<Mic>({ at: 'closed' });
  const recorder = useRef<Recorder>(null);
  const left = useRef(false);

  useEffect(
    () => () => {
      left.current = true;
      recorder.current?.cancel();
    },
    [],
  );

  /** Call it inside a tap. */
  async function open() {
    setMic({ at: 'opening' });
    try {
      const opened = await record(limits);
      if (left.current) return opened.cancel();
      recorder.current = opened;
      setMic({ at: 'open', recorder: opened });
      opened.ended.then(close);
    } catch (error) {
      fail(error);
    }
  }

  /** For the tap on Done. The microphone closes first, and then the video may start its sound by itself. */
  function finish() {
    if (!recorder.current || recorder.current.total < SHAKY) return;
    void close();
    unlock();
  }

  async function close(ending?: Ending) {
    const open = recorder.current;
    if (!open) return;
    recorder.current = null;
    const taking = open.stop();
    setMic({ at: 'closing' });
    try {
      const take = await taking;
      if (left.current) return;
      setMic({ at: 'closed' });
      onTake(take, open.said, ending);
    } catch (error) {
      fail(error);
    }
  }

  function fail(error: unknown) {
    if (!(error instanceof MicError)) throw error;
    if (left.current) return;
    setMic({ at: 'closed' });
    onProblem(error.why);
  }

  return { mic, open, finish };
}
