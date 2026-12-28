import { expect, it, vi } from 'vitest';
import type { PersonPage, StoryFilm, TellingView } from '../../shared/api.ts';
import { upload } from './an-upload.ts';
import { Browser, person, told } from './helpers.ts';
import { BOOK } from './made-up-book.ts';

vi.mock(import('../../worker/stories.ts'), async (load) =>
  (await import('./made-up-book.ts')).withMadeUpBook(await load()),
);

const story = BOOK.id;
const film = async (teller: Browser, viewer = new Browser(), book = story) =>
  (await viewer.read<PersonPage>(`/api/people/${teller.id}/films/${book}`)).tellings?.map(
    ({ telling }) => telling.id,
  );
const all = () => new Browser().read<StoryFilm[]>('/api/feed/films');
const tell = (teller: Browser, part: number, more = {}) =>
  told(teller, { story, part, audience: 'everyone', ...more });

it('is what someone told of a book, in the order of the book, each part once', async () => {
  const [teller, viewer] = await Promise.all([person('मीरा'), person()]);
  const third = await tell(teller, 201);
  const second = await tell(teller, 102, { at: 1 });
  const first = await tell(teller, 101);
  const secondAgain = await tell(teller, 102, { at: 2 });
  await tell(await person('राजू'), 101);
  await told(teller, { audience: 'everyone' });

  expect(await film(teller, viewer)).toEqual([first, secondAgain, third]);
  expect(await all()).toEqual([{ teller: { id: teller.id, name: 'मीरा' }, story, parts: [101, 102, 201] }]);
  // Every reel of it leads there, also the one that they told again.
  const lengthOn = async (id: string) => (await viewer.read<TellingView>(`/api/tellings/${id}`)).film;
  expect(await Promise.all([first, second, third].map(lengthOn))).toEqual([3, 3, 3]);

  await teller.send('DELETE', `/api/tellings/${second}`);
  await teller.send('DELETE', `/api/tellings/${secondAgain}`);
  expect(await viewer.status('GET', `/api/people/${teller.id}/films/${story}`)).toBe(404);
  expect(await lengthOn(first)).toBeUndefined();
  expect(await all()).toEqual([]);
});

it('has nothing that not everyone may see, not even for its teller', async () => {
  const teller = await person('मीरा');
  await tell(teller, 101);
  await tell(teller, 102, { review: 'held' });
  await tell(teller, 102, { audience: 'family' });
  await tell(teller, 102, { audience: 'me' });
  expect(await film(teller, teller)).toBeUndefined();
  expect(await all()).toEqual([]);
  const approved = await tell(teller, 102, { review: 'approved' });
  expect((await film(teller))?.at(1)).toBe(approved);
});

it('is only of a book that everyone can read', async () => {
  const teller = await person('मीरा');
  const book = await upload(teller);
  for (const part of [101, 102]) await tell(teller, part, { story: book });
  expect(await film(teller, teller, book)).toBeUndefined();
  expect((await all()).filter(({ story }) => story === book)).toEqual([]);
});

it('comes first when it was liked most, and says who is a computer', async () => {
  const [quiet, loved, fan] = await Promise.all([person('मीरा'), person('राजू'), person('दादी')]);
  for (const teller of [loved, quiet])
    for (const part of [1, 2]) await told(teller, { part, audience: 'everyone' });
  const [first = ''] = (await film(loved, fan, 'bade-bhai-sahab')) ?? [];
  await fan.send('PUT', `/api/tellings/${first}/heart`);
  const found = (await all()).filter(({ story }) => story === 'bade-bhai-sahab');
  expect(found.map(({ teller }) => teller.id)).toEqual([loved.id, quiet.id]);
});

it('shows a book again only after all the others', async () => {
  const [first, second, third] = await Promise.all([person('मीरा'), person('राजू'), person('दादी')]);
  for (const part of [101, 102]) await tell(first, part);
  for (const teller of [second, third])
    for (const part of [102, 103]) await tell(teller, part, { story: 'nasha' });
  const mine = [first.id, second.id, third.id];
  const found = (await all()).filter(({ teller }) => mine.includes(teller.id));
  // The newest first, so both of the same book came before the other.
  expect(found.map(({ teller }) => teller.id)).toEqual([third.id, first.id, second.id]);
});
