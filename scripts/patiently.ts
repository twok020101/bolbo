import { Refused } from '../worker/refused.ts';

/** Sarvam takes only so many questions a minute, and then refuses with 429 for a while. */
export async function patiently<T>(ask: () => Promise<T>): Promise<T> {
  for (let wait = 5; ; wait *= 2) {
    try {
      return await ask();
    } catch (error) {
      if (wait > 40 || !(error instanceof Refused) || !error.message.includes('429')) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait * 1000));
    }
  }
}
