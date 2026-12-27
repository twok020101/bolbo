import { type BookWork, PRICE, type Price, paid, type Work } from '../paid/index.ts';
import { ask, askInLines, MODELS, type Model } from '../paid/sarvam.ts';
import type { LinesQuestion, Question } from '../prompts.ts';
import { orNull, Refused } from '../refused.ts';

/** Asks 105B, and the smaller model when it fails, unless `models` has another order. Refuses when both did, for the reason that the last one gave. */
export async function askInTurn<Answer, Result>(
  work: Work | BookWork,
  step: string,
  question: Question<Answer> | LinesQuestion<Answer>,
  saved: () => Promise<Result | null>,
  save: (answer: Answer) => Promise<Result>,
  price: Price = PRICE.ask,
  models: readonly Model[] = MODELS,
): Promise<Result> {
  let refusal = new Refused('failed');
  for (const model of models) {
    try {
      return await paid(work, {
        name: `${step}:${model}`,
        price,
        saved,
        run: async (ticket) =>
          save(
            await ('read' in question ? askInLines(ticket, model, question) : ask(ticket, model, question)),
          ),
      });
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      refusal = error;
    }
  }
  throw refusal;
}

/** Null when both failed: every step of a telling has a way on without them. */
export const askEither = <Answer, Result>(
  work: Work,
  step: string,
  question: Question<Answer>,
  saved: () => Promise<Result | null>,
  save: (answer: Answer) => Promise<Result>,
): Promise<Result | null> => askInTurn(work, step, question, saved, save).catch(orNull);
