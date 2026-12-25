import { useEffect, useRef, useState } from 'preact/hooks';
import { ApiError } from './api.ts';

/** Waiting for the server, without anything happening on a screen that was left in the meantime. */

export type Why = ApiError['why'];

/** Anything but a refusal is a mistake of ours. It goes to the console, and they can try again. */
function whyOf(error: unknown): Why {
  if (error instanceof ApiError) return error.why;
  console.error(error);
  return 'failed';
}

function useLeft() {
  const left = useRef(false);
  useEffect(
    () => () => {
      left.current = true;
    },
    [],
  );
  return left;
}

/** What a screen needs before it can show itself. `again` asks once more. What was there stays, even if that fails. */
export function useLoad<T>(load: () => Promise<T>): { value?: T; why?: Why; again: () => Promise<void> } {
  const left = useLeft();
  const [state, setState] = useState<{ value?: T; why?: Why }>({});
  const again = async () => {
    setState(({ value }) => ({ value }));
    try {
      const value = await load();
      if (!left.current) setState({ value });
    } catch (error) {
      if (!left.current) setState(({ value }) => ({ value, why: whyOf(error) }));
    }
  };
  useEffect(() => void again(), []);
  return { ...state, again };
}

const IDLE = { busy: false };

/** Something they asked for. `then` runs once it is done, if they are still here. */
export function useWork() {
  const left = useLeft();
  const [state, setState] = useState<{ busy: boolean; why?: Why }>(IDLE);
  const run = async (work: () => Promise<unknown>, then?: () => void) => {
    setState({ busy: true });
    try {
      await work();
      if (left.current) return;
      setState(IDLE);
      then?.();
    } catch (error) {
      if (!left.current) setState({ busy: false, why: whyOf(error) });
    }
  };
  return { ...state, run, forget: () => setState(IDLE) };
}
