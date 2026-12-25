import { ApiError } from '../api.ts';

/** In seconds. Longer than a slow phone needs for the voice file. */
const STALLED = 60;
const LONGEST_WAIT = 8;

/**
 * Makes a function that sends a request until it arrives. A lost connection is waited out, however long it takes.
 * When the server is busy or a service failed, `tries` says how often to ask. The server never pays twice for the
 * same request, so sending one again is always safe. Every other refusal is final.
 */
export function newDelivery(signal: AbortSignal, onOffline: (offline: boolean) => void) {
  let offline = false;
  const setOffline = (now: boolean) => {
    if (now !== offline) onOffline(now);
    offline = now;
  };

  return async function deliver<T>(request: () => Promise<T>, tries = 2): Promise<T> {
    let failed = 0;
    for (let wait = 1; ; wait = Math.min(LONGEST_WAIT, wait * 2)) {
      signal.throwIfAborted();
      try {
        const reply = await inTime(request());
        setOffline(false);
        return reply;
      } catch (error) {
        const why = error instanceof ApiError ? error.why : undefined;
        setOffline(why === 'offline');
        if (why === 'busy' || why === 'failed') failed++;
        else if (why !== 'offline') throw error;
        if (failed === tries) throw error;
        await pause(wait);
      }
    }
  };
}

/** A connection that has stalled counts as a lost one. */
async function inTime<T>(reply: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stalled = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ApiError('offline')), STALLED * 1000);
  });
  return Promise.race([reply, stalled]).finally(() => clearTimeout(timer));
}

/** Ends early when the phone says that it is connected again. */
function pause(secs: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      removeEventListener('online', done);
      resolve();
    };
    const timer = setTimeout(done, secs * 1000);
    addEventListener('online', done);
  });
}
