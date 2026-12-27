import { describe, expect, it } from 'vitest';
import type { Person } from '../../shared/story.ts';
import { guestsIn } from '../../worker/make/describe.ts';
import type { AskModel, Described } from '../../worker/prompts/book.ts';

/** The people of a book that someone brought, as they are made someone to talk with. */

const mira: Person = { id: 'p1', latin: 'Mira', hindi: 'मीरा', shape: 'girl', looks: '' };
const bennet: Person = { id: 'p2', latin: 'Bennet', hindi: 'बेनेट', shape: 'man', looks: '' };
const inn: Person = { id: 'p3', latin: 'Admiral Benbow', hindi: 'बेनबो', shape: 'man', looks: '' };
const teller: Person = { id: 'p4', latin: 'narrator', hindi: 'मैं', shape: 'boy', looks: '' };

const is: Described = {
  there: 'is_there',
  tells_it: 'no',
  sounds_like: 'boy',
  who_in_english: 'You are a tailor who fears the rain.',
  manner_in_english: 'kind, and slow to speak.',
};

/** `say` changes what 105B answers about each of them, in the order they are asked about. */
async function meet(text: string, people: Person[], say: Partial<Described>[] = [], i = 'nobody', lived = 0) {
  const asked: string[] = [];
  const ask = (async (_: string, { said }: { said: object }) => {
    asked.push(...Object.values(said).slice(0, -1));
    const persons = Object.keys(said).filter((key) => key.startsWith('person'));
    return {
      i_is_in_english: i,
      ...Object.fromEntries(persons.map((key, at) => [key, { ...is, ...say[at] }])),
    };
  }) as unknown as AskModel;
  const prism = async (_: object, questions: object) => Object.keys(questions).map(() => lived);
  return { guests: await guestsIn({ ask, prism }, 'A Book', 101, [[text]], people), asked };
}
const I = 'I ran. I hid. I laughed.';

describe('someone in a book of their own', () => {
  it('has a name, a puppet, a voice, and words that fit into our own sentence', async () => {
    const { guests, asked } = await meet('Mira sewed. Mira sang.', [mira]);
    expect(asked).toEqual(['Mira, a girl']);
    expect(guests).toEqual([
      {
        id: 'p1',
        name: { hi: 'मीरा', en: 'Mira' },
        picture: 'girl-stand',
        h: 43,
        voice: { hi: 'chhavi_hi_kids', en: 'nupur_en_kids' },
        who: 'a tailor who fears the rain',
        manner: 'kind, and slow to speak',
      },
    ]);
  });

  it('is called as everyone there calls them', async () => {
    const text = 'Mr. Bennet laughed. “My dear Mr. Bennet!” said Mrs. Bennet.';
    expect((await meet(text, [bennet])).guests[0]?.name.en).toBe('Mr. Bennet');
    expect((await meet('Bennet laughed at Mr. Bennet.', [bennet])).guests[0]?.name.en).toBe('Bennet');
  });

  it('is nobody who truly lived, no inn, and nobody who is only spoken of', async () => {
    expect((await meet('Mira sewed.', [mira], [], 'nobody', 0.9)).guests).toEqual([]);
    const text = 'The Admiral Benbow stood there. The Admiral Benbow. Mira sewed. Bennet was away.';
    const { guests } = await meet(
      text,
      [inn, mira, bennet],
      [{ there: 'not_someone' }, {}, { there: 'only_spoken_of' }],
    );
    expect(guests.map(({ id }) => id)).toEqual(['p1']);
  });

  it('knows who says “I”, or says it', async () => {
    const boy = 'a boy who hides';
    const english = await meet(`${I} Mira sewed.`, [mira], [], boy);
    expect(english.guests.map(({ id, name }) => [id, name.en])).toEqual([
      ['p1', 'Mira'],
      ['teller', 'the storyteller'],
    ]);
    expect(english.guests[0]?.who).toContain('told by a boy who hides');
    expect(english.guests[1]).toMatchObject({
      picture: 'boy-stand',
      who: expect.stringContaining('“I” in it is you'),
    });

    // Mira tells it herself.
    const herself = await meet(`${I} “Mira!” they said.`, [mira], [{ tells_it: 'yes' }], boy);
    expect(herself.guests.map(({ id }) => id)).toEqual(['p1']);
    expect(herself.guests[0]?.who).toContain('“I” in it is you');

    const hindi = await meet('मैं भागा। मैं छिपा। मैं हँसा। मीरा आई।', [mira, teller], [], boy);
    expect(hindi.guests.map(({ id }) => id).sort()).toEqual(['p1', 'p4']);
  });

  it('is told apart from what others say, with or without marks', async () => {
    const spoken = await meet('“I ran. I hid. I laughed,” said Mira.', [mira], [], 'a boy');
    expect(spoken.guests.map(({ who }) => who)).toEqual(['a tailor who fears the rain']);
    const unmarked = await meet(`${I} Mira sewed.`, [mira]);
    expect(unmarked.guests.map(({ id, who }) => [id, who])).toEqual([['p1', 'a tailor who fears the rain']]);
  });
});
