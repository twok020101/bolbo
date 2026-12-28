import { describe, expect, it } from 'vitest';
import type { Book } from '../../shared/book.ts';
import { upload } from './an-upload.ts';
import { Browser, person, told } from './helpers.ts';

/** What WhatsApp and others show for a link, before anyone opens it. */
async function preview(path: string) {
  const reply = await new Browser().send('GET', path);
  const html = await reply.text();
  const of = (property: string) =>
    html.match(new RegExp(`<meta property="og:${property}" content="([^"]*)"`))?.[1];
  return { title: of('title'), picture: of('image')?.replace(/^https?:\/\/[^/]+/, ''), reply };
}

const books = import.meta.glob<Book>('../../stories/*/book.json', { eager: true, import: 'default' });
const pictures = Object.keys(import.meta.glob('../../public/links/*.jpg')).map((path) =>
  path.replace('../../public', ''),
);

describe('a shared link', () => {
  it('shows the story of a public telling, and no search engine keeps it', async () => {
    const id = await told(await person('मीरा'), { audience: 'everyone', review: 'approved' });
    const { title, picture, reply } = await preview(`/t/${id}`);
    expect(title).toContain('बड़े भाई साहब, भाग 1: मीरा की आवाज़ में');
    expect(picture).toBe('/links/bade-bhai-sahab-1.jpg');
    expect(reply.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('shows whose film it is, while there is one', async () => {
    const teller = await person('मीरा');
    const film = `/film/${teller.id}/bade-bhai-sahab`;
    await told(teller, { audience: 'everyone' });
    expect((await preview(film)).title).toBe('Bolbo');
    await told(teller, { part: 2, audience: 'everyone' });
    const { title, picture, reply } = await preview(film);
    expect(title).toBe('बड़े भाई साहब, पूरी फ़िल्म: मीरा की आवाज़ में · Bade Bhai Sahab, the film');
    expect(picture).toBe('/links/bade-bhai-sahab-1.jpg');
    expect(reply.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('shows the book that is open, and in a short story the part', async () => {
    expect(await preview('/read/alice/703')).toMatchObject({
      title: 'आश्चर्यलोक में एलिस · Alice’s Adventures in Wonderland',
      picture: '/links/alice-101.jpg',
    });
    const last = await preview('/read/shatranj-ke-khiladi/104');
    expect(last.picture).toBe('/links/shatranj-ke-khiladi-104.jpg');
  });

  it('says nothing about a book that someone has uploaded, or that never was', async () => {
    const book = await upload(await person());
    const plain = { title: 'Bolbo', picture: '/links/bolbo.jpg' };
    expect(await preview(`/read/${book}/101`)).toMatchObject(plain);
    expect(await preview('/read/nothing/x')).toMatchObject(plain);
  });

  it('finds its picture, whichever part is open', async () => {
    const parts = Object.values(books).flatMap(({ id, sections }) =>
      sections.map(({ n }) => `/read/${id}/${n}`),
    );
    const shown = await Promise.all(parts.map(async (part) => (await preview(part)).picture ?? ''));
    // Bolbo's own is for every page that is not a book of ours.
    expect([...new Set([...shown, '/links/bolbo.jpg'])].toSorted()).toEqual(pictures.toSorted());
  });
});
