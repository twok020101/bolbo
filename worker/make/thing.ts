import type { Cue } from '../../shared/story.ts';
import type { Thing } from '../../shared/telling.ts';
import { isUpload } from '../../shared/upload.ts';
import { readJson, writeJson, writeOnce } from '../files.ts';
import { PRICE, paid, type Work } from '../paid/index.ts';
import { draw } from '../paid/openrouter.ts';
import { drawingOf, whichThing } from '../prompts.ts';
import { Refused } from '../refused.ts';
import { allowedThing, type Named, NOTHING } from './allowed.ts';
import { askEither } from './ask.ts';

/** Finds the one thing in an answer that can be drawn, and saves it. */
export async function findThing(work: Work & { cue: Cue }, answer: string): Promise<Named> {
  if (!answer) return NOTHING;
  const { env, telling, cue } = work;
  const named = await askEither(
    work,
    'thing',
    whichThing(cue.question.en, answer, isUpload(telling.story)),
    () => readJson(env.MEDIA, telling.id, 'named'),
    async (reply) => {
      const allowed = allowedThing(answer, reply);
      await writeJson(env.MEDIA, telling.id, 'named', allowed);
      return allowed;
    },
  );
  return named ?? NOTHING;
}

/** Draws that thing, or returns the one already drawn. Without it, the stage shows our own drawing, or their word. */
export async function drawThing(work: Work): Promise<Thing> {
  const { env, telling } = work;
  const { said, name } = (await readJson(env.MEDIA, telling.id, 'named')) ?? NOTHING;
  if (!name) return { said, state: 'word' };
  const word: Thing = { said, name, state: 'word' };

  try {
    return await paid(work, {
      name: 'draw',
      price: PRICE.draw,
      saved: async () => {
        const thing = await readJson(env.MEDIA, telling.id, 'thing');
        return thing?.state === 'ready' ? thing : null;
      },
      run: async (ticket) => {
        const { file, type } = await draw(ticket, drawingOf(name));
        await writeOnce(env.MEDIA, telling.id, 'picture', file, type);
        const thing: Thing = { said, name, state: 'ready', picture: `/api/media/${telling.id}/picture` };
        await writeJson(env.MEDIA, telling.id, 'thing', thing);
        return thing;
      },
    });
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    // People who watch it later shouldn't wait for a drawing that isn't coming.
    if (error.why !== 'busy') await writeJson(env.MEDIA, telling.id, 'thing', word);
    return word;
  }
}
