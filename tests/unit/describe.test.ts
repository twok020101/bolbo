import { describe, expect, it } from 'vitest';
import type { Person } from '../../shared/story.ts';
import { guestsIn } from '../../worker/make/describe.ts';
import type { AskModel, Described, Teller } from '../../worker/prompts/book.ts';

/** The people of a book that someone brought, as they are made someone to talk with. */

const mira: Person = { id: 'p1', latin: 'Mira', hindi: 'मीरा', shape: 'girl', looks: '' };
const bennet: Person = { id: 'p2', latin: 'Bennet', hindi: 'बेनेट', shape: 'man', looks: '' };
const inn: Person = { id: 'p3', latin: 'Admiral Benbow', hindi: 'बेनबो', shape: 'man', looks: '' };
const teller: Person = { id: 'p4', latin: 'narrator', hindi: 'मैं', shape: 'boy', looks: '' };

const is: Described = {
  there: 'is_there',
  body: 'human',
  is_like: 'he',
  age: 9,
  who_in_english: 'You are the a tailor who fears the rain.',
  manner_in_english: 'kind, and slow to speak.',
};
const boy: Teller = {
  name_in_the_text: 'unknown',
  name_in_hindi: 'unknown',
  is_like: 'he',
  age: 9,
  who_in_english: 'a boy who hides',
  manner_in_english: 'shy',
};

/** `say` changes what 105B answers about someone, by id, and `tell` about the one who tells it. */
async function meet(
  text: string,
  people: Person[],
  {
    say = {},
    tell = {},
    lived = 0,
  }: { say?: Record<string, Partial<Described>>; tell?: Partial<Teller>; lived?: number } = {},
) {
  const asked: string[] = [];
  const ask = (async (step: string, { said }: { said: { person?: string; he_or_she?: string } }) => {
    if (!said.person) return { ...boy, ...tell };
    asked.push(`${said.person}, ${said.he_or_she}`);
    return { ...is, ...say[step.split('-').at(-1) ?? ''] };
  }) as unknown as AskModel;
  const prism = async (_: object, questions: object) => Object.keys(questions).map(() => lived);
  return { guests: await guestsIn({ ask, prism }, 'A Book', 101, [[text]], people), asked };
}
const I = 'I ran. I hid. I laughed.';

describe('someone in a book of their own', () => {
  it('has a name, a puppet, a voice, and words that fit into our own sentence', async () => {
    const { guests, asked } = await meet('Mira sewed. Mira sang.', [mira]);
    expect(asked).toEqual(['Mira, she']);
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
    expect((await meet('Mira sewed.', [mira], { lived: 0.8 })).guests).toEqual([]);
    const text = 'The Admiral Benbow stood there. The Admiral Benbow. Mira sewed. Bennet was away.';
    const say = { p3: { there: 'not_someone' }, p2: { there: 'only_spoken_of' } } as const;
    expect((await meet(text, [inn, mira, bennet], { say })).guests.map(({ id }) => id)).toEqual(['p1']);
  });

  it('is an animal when the text says so, whatever the name sounds like', async () => {
    const { guests } = await meet('Bennet howled.', [bennet], { say: { p2: { body: 'animal' } } });
    expect(guests[0]).toMatchObject({ picture: 'animal-stand', voice: { hi: 'aditya_hi_conversational' } });

    const pictureWhen = async (who_in_english: string) =>
      (await meet('Bennet howled.', [bennet], { say: { p2: { who_in_english } } })).guests[0]?.picture;
    expect(await pictureWhen('a father wolf who guards his cave')).toBe('animal-stand');
    expect(await pictureWhen('a man with a dog who guards his cave')).toBe('man-stand');
  });

  it('is nobody when an animal is described as a person', async () => {
    const ox: Person = { ...bennet, latin: 'Moti', hindi: 'मोती', shape: 'animal' };
    const { guests, asked } = await meet('Moti ran.', [ox]);
    expect(asked).toEqual(['Moti, an animal']);
    expect(guests).toEqual([]);
    const say = { p2: { who_in_english: 'a strong and loyal ox who wants to go home' } };
    expect((await meet('Moti ran.', [ox], { say })).guests).toHaveLength(1);
  });

  it('knows who says “I”, or says it', async () => {
    const { guests } = await meet(`${I} Mira sewed.`, [mira]);
    expect(guests.map(({ id, name }) => [id, name.en])).toEqual([
      ['p1', 'Mira'],
      ['teller', 'the storyteller'],
    ]);
    expect(guests[0]?.who).toContain('told by a boy who hides');
    expect(guests[1]).toMatchObject({
      picture: 'boy-stand',
      who: expect.stringContaining('“I” in it is you'),
    });

    const hindi = await meet('मैं भागा। मीरा आई।', [mira, teller]);
    expect(hindi.asked).toEqual(['मीरा, she']);
    expect(hindi.guests.map(({ id }) => id)).toEqual(['p1', 'p4']);
  });

  it('stays themselves when the model takes them for the “I” of the book', async () => {
    const tell = { name_in_the_text: 'मीरा', who_in_english: 'a girl who sews' };
    const { guests } = await meet('मैं भागा। मीरा आई।', [mira, teller], { tell });
    expect(guests.map(({ id }) => id)).toEqual(['p1']);
    expect(guests[0]?.who).toContain('told by someone else in it');
  });

  it.each([
    ['he', 15, 'boy'],
    ['she', 38, 'woman'],
    ['he', 71, 'old_man'],
  ] as const)('who is %s and %i years old looks and sounds like it', async (is_like, age, shape) => {
    expect((await meet(I, [], { tell: { is_like, age } })).guests[0]?.picture).toBe(`${shape}-stand`);
  });

  it('has the name that others call them, when they tell it', async () => {
    const called = { name_in_the_text: 'Jim', name_in_hindi: 'जिम' };
    const named = await meet(`${I} “Jim!” they said.`, [], { tell: called });
    expect(named.guests.map(({ name }) => name)).toEqual([{ en: 'Jim', hi: 'जिम' }]);
    // Not in the text, so the model made it up.
    expect((await meet(I, [], { tell: called })).guests[0]?.name.en).toBe('the storyteller');

    const herself = await meet(`${I} “Mira!” they said.`, [mira], { tell: { name_in_the_text: 'Mira' } });
    expect(herself.guests).toHaveLength(1);
    expect(herself.guests[0]).toMatchObject({ id: 'p1', who: expect.stringContaining('“I” in it is you') });
  });

  it('is told apart from what others say, with or without marks', async () => {
    const spoken = await meet('“I ran. I hid. I laughed,” said Mira.', [mira]);
    expect(spoken.guests.map(({ who }) => who)).toEqual(['a tailor who fears the rain']);
    const unmarked = await meet('मैं भागा, मीरा बोली। मैं छिपी। मैं हँसी।', [mira]);
    expect(unmarked.guests.map(({ id }) => id)).toEqual(['p1']);
  });
});
