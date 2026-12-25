import type { Character } from '../../shared/story.ts';
import type { Cast } from '../../shared/telling.ts';
import { earlierTellings } from '../db/tellings.ts';
import { castAddresses, copyFile, folder, readJson, writeJson, writeOnce } from '../files.ts';
import { PRICE, paid, type Work } from '../paid/index.ts';
import { draw } from '../paid/openrouter.ts';
import { type BrothersSeen, newLookOf, type Seen, whichLook } from '../prompts.ts';
import { orNull } from '../refused.ts';
import { castOfStory, sheetOf } from '../stories.ts';
import { isDrawable } from './allowed.ts';
import { askEither } from './ask.ts';
import { askBrothers } from './look.ts';
import { isLikely } from './mood.ts';

/**
 * The teller's own characters. Each is drawn once, in every pose of the story at the same time, so that they stay the
 * same person. Later parts by the same teller get a copy, so deleting one telling never undresses another.
 */
export async function castFor(work: Work, text: string): Promise<Cast> {
  const { env, telling } = work;
  const saved = await readJson(env.MEDIA, telling.id, 'cast');
  if (saved) return castAddresses(telling.id, saved);

  const characters = castOfStory(telling.story);
  if (!characters.length || !text) return {};
  const earlier = await earlierTellings(env.DB, telling);
  let asked: Promise<Described | null> | undefined;
  const describe = () => {
    asked ??= describeThem(work, text);
    return asked;
  };
  const own = await Promise.all(
    characters.map(async (character) => {
      const isOwn = (await keep(work, character, earlier)) || (await drawAnew(work, character, describe));
      return isOwn ? [character.id] : [];
    }),
  );
  const ids = own.flat();
  // With none, the next request may try again.
  if (ids.length) await writeJson(env.MEDIA, telling.id, 'cast', ids);
  return castAddresses(telling.id, ids);
}

/** Copies the character from this teller's newest telling that has it. */
async function keep({ env, telling }: Work, { id }: Character, earlier: string[]): Promise<boolean> {
  for (const other of earlier) {
    if (await copyFile(env.MEDIA, `cast-${id}`, other, telling.id)) return true;
  }
  return false;
}

type Described = Record<string, { seen: Seen; hasGlasses: boolean }>;

/** How the teller sees both brothers, by the ids they have in cast.json. */
async function describeThem(work: Work, text: string): Promise<Described | null> {
  const { env, telling } = work;
  const [seen, brothers] = await Promise.all([
    askEither<BrothersSeen, BrothersSeen>(
      work,
      'seen',
      whichLook(text),
      () => readJson(env.MEDIA, telling.id, 'seen'),
      async (answer) => {
        await writeJson(env.MEDIA, telling.id, 'seen', answer);
        return answer;
      },
    ),
    askBrothers(work, text),
  ]);
  return (
    seen && {
      elder: { seen: seen.big_brother, hasGlasses: isLikely(brothers?.big_brother_glasses) },
      boy: { seen: seen.little_brother, hasGlasses: isLikely(brothers?.little_brother_glasses) },
    }
  );
}

/** False when it can't be drawn. Then the story's own puppet plays the part. */
async function drawAnew(
  work: Work,
  character: Character,
  describe: () => Promise<Described | null>,
): Promise<boolean> {
  const { env, telling } = work;
  const look = (await describe())?.[character.id];
  if (!look || !Object.values(look.seen).every(isDrawable)) return false;
  const name = `cast-${character.id}` as const;
  const drawn = await paid(work, {
    name,
    price: PRICE.sheet,
    saved: async () => ((await env.MEDIA.head(`${folder(telling.id)}${name}`)) ? true : null),
    run: async (ticket) => {
      const prompt = newLookOf(character, look.seen, look.hasGlasses);
      const { file, type } = await draw(ticket, prompt, {
        picture: sheetOf(telling.story, character),
        shape: character.shape,
      });
      await writeOnce(env.MEDIA, telling.id, name, file, type);
      return true;
    },
  }).catch(orNull);
  return drawn === true;
}
