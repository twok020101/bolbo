// Asks the real 105B about books, and keeps every reply in a folder. What is there already is not paid for again.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { ask, MODELS } from '../worker/paid/sarvam.ts';
import type { AskModel } from '../worker/prompts/book.ts';
import { Refused } from '../worker/refused.ts';
import { keyOf, resultsIn } from './looks.ts';

/** Sarvam's price for a million tokens until the end of 2026, in rupees. */
const PRICE = { in: 10, out: 25 };
/** Fewer than there are, so that we never expect too little. */
const LETTERS_A_TOKEN = 2;
const TRIES = 3;
const PAUSE = 5000;
const PATIENCE = 60_000;

const Usage = z.object({ usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }) });

export const rupeesFor = (tokensIn: number, tokensOut: number) =>
  (tokensIn * PRICE.in + tokensOut * PRICE.out) / 1_000_000;

/** `most` is in rupees. The script stops before a question that could cost more than what is left. */
export function savedModel(folder: string, most: number) {
  const { once } = resultsIn(folder);
  const key = keyOf('SARVAM_API_KEY');
  let rupees = 0;
  let asked = 0;

  async function reply(url: string, init: RequestInit, tokens: number): Promise<string> {
    const atMost = rupeesFor(String(init.body).length / LETTERS_A_TOKEN, tokens);
    if (rupees + atMost > most)
      throw new Error(`Stopped at Rs ${rupees.toFixed(2)}, before it passes Rs ${most}.`);
    // Set aside before the call: two questions are asked at once.
    rupees += atMost;
    asked++;
    for (let i = 1; ; i++) {
      const answer = await fetch(url, { ...init, signal: AbortSignal.timeout(PATIENCE) });
      const text = await answer.text();
      if (answer.ok) {
        const { usage } = Usage.parse(JSON.parse(text));
        rupees += rupeesFor(usage.prompt_tokens, usage.completion_tokens) - atMost;
        return text;
      }
      if (i === TRIES || (answer.status < 500 && answer.status !== 429)) {
        throw new Error(`Sarvam said ${answer.status}: ${text.slice(0, 300)}`);
      }
      await new Promise((resolve) => setTimeout(resolve, i * PAUSE));
    }
  }

  const askModel: AskModel = async (step, question) => {
    for (const model of MODELS) {
      let broke: unknown;
      const kept = async (url: string, init: RequestInit) => {
        // The same question is the same file. After a change of the prompt it is asked again.
        const name = createHash('sha256').update(String(init.body)).digest('hex').slice(0, 10);
        try {
          return new Response(
            new Uint8Array(await once(`${step}-${name}.json`, () => reply(url, init, question.tokens))),
          );
        } catch (error) {
          broke = error;
          throw error;
        }
      };
      try {
        return await ask(
          { key, fetch: kept, signal: AbortSignal.timeout(PATIENCE * TRIES) },
          model,
          question,
        );
      } catch (error) {
        // The network, or the limit. A section with something simpler would hide it, and trying again is free.
        if (broke) throw broke;
        if (!(error instanceof Refused)) throw error;
        console.log(`  ${step}: no good answer from ${model} (${error.message})`);
      }
    }
    return null;
  };

  return { ask: askModel, spent: () => `${asked} questions, Rs ${rupees.toFixed(2)}` };
}
