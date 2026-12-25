import type { Refusal } from '../shared/api.ts';

/** Stops a request with a refusal that the screens know. `detail` is for the log: never words or names. */
export class Refused extends Error {
  // Written out, because `constructor(readonly why)` doesn't run in plain Node, where scripts/try-ai.ts does.
  readonly why: Refusal;

  constructor(why: Refusal, detail: string = why) {
    super(detail);
    this.why = why;
  }
}

/** For a step that has another way out: `.catch(orNull)`. Mistakes in our own code still stop the request. */
export function orNull(error: unknown): null {
  if (error instanceof Refused) return null;
  throw error;
}
