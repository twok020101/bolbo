import type { TellingRow } from '../db/common.ts';
import { personById } from '../db/people.ts';
import type { Bindings } from '../env.ts';
import { readJson, writeJson } from '../files.ts';
import { PRICE, paid } from '../paid/index.ts';
import { chances } from '../paid/sarvam.ts';
import { isItHarmful } from '../prompts.ts';
import { orNull } from '../refused.ts';
import { textOf } from './sentences.ts';

/** Prism is seldom sure in Indian languages. From this chance of a yes, the owner looks at the post. */
const DOUBT = 0.3;

/** Asked before a telling goes to everyone. Any doubt or failure is false, and then the owner decides. */
export async function isSafe(env: Bindings, telling: TellingRow): Promise<boolean> {
  const made = await readJson(env.MEDIA, telling.id, 'telling');
  const text = textOf(made?.words ?? []).trim();
  // Without words nobody can tell what the voice says.
  if (!text) return false;

  const safe = await paid(
    { env, telling },
    {
      name: 'safe',
      price: PRICE.ask,
      saved: () => readJson(env.MEDIA, telling.id, 'safe'),
      run: async (ticket) => {
        // Read only now: once this step has started, rename() refuses, so this name is the one that is posted.
        const teller = await personById(env.DB, telling.person_id);
        const found = await chances(ticket, { name: teller?.name ?? '', telling: text }, isItHarmful);
        const nothingFound = found.every((chance) => chance < DOUBT);
        await writeJson(env.MEDIA, telling.id, 'safe', nothingFound);
        return nothingFound;
      },
    },
  ).catch(orNull);
  return safe === true;
}
