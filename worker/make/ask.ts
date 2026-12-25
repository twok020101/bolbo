import { PRICE, paid, type Work } from '../paid/index.ts';
import { ask, MODELS } from '../paid/sarvam.ts';
import type { Question } from '../prompts.ts';
import { orNull } from '../refused.ts';

/** Asks 105B, and the smaller model when it fails. Null when both did: every caller has a way on without them. */
export async function askEither<Answer, Result>(
  work: Work,
  step: string,
  question: Question<Answer>,
  saved: () => Promise<Result | null>,
  save: (answer: Answer) => Promise<Result>,
): Promise<Result | null> {
  for (const model of MODELS) {
    const result = await paid(work, {
      name: `${step}:${model}`,
      price: PRICE.ask,
      saved,
      run: async (ticket) => save(await ask(ticket, model, question)),
    }).catch(orNull);
    if (result !== null) return result;
  }
  return null;
}
