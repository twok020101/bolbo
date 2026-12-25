import { env } from 'cloudflare:workers';
import type { MyBook, NewBook } from '../../shared/api.ts';
import type { Chapter } from '../../shared/book.ts';
import { CONSENT } from '../../shared/consent.ts';
import type { Cue } from '../../shared/story.ts';
import { readBookFile, saveBookFile } from '../../worker/files.ts';
import { silence } from '../silence.ts';
import type { Browser } from './helpers.ts';
import { BOOK, CHAPTERS } from './made-up-book.ts';

/** The made-up book again, but as a phone uploads it, and everything that can then be done with it. */

export const NEW_BOOK: Omit<NewBook, 'id'> = {
  title: 'The Fox’s Coat',
  author: 'Nobody',
  lang: 'en',
  chapters: BOOK.chapters,
  sections: BOOK.sections.map(({ n, from, words }) => ({ n, from, words })),
};

/** A phone sends a pause between two scenes without its stars. */
export const TEXT: Chapter[] = CHAPTERS.map(({ blocks }) => ({
  blocks: blocks.map((block) => (block.k === 'gap' ? { k: 'gap', t: '' } : block)),
}));

/** As a phone makes one. */
export const newId = () => `u_${crypto.randomUUID().replaceAll('-', '')}`;

export const start = async (owner: Browser, change: Partial<NewBook> = {}) =>
  owner.send('POST', '/api/books', { json: { id: newId(), ...NEW_BOOK, ...change } });

export const sendChapter = (owner: Browser, id: string, n: number, chapter: unknown = TEXT[n - 1]) =>
  owner.status('PUT', `/api/books/${id}/chapters/${n}`, { json: chapter });

/** A whole book. Returns its id. */
export async function upload(owner: Browser, change?: Partial<NewBook>): Promise<string> {
  const { id } = await (await start(owner, change)).json<MyBook>();
  for (const n of TEXT.keys()) await sendChapter(owner, id, n + 1);
  return id;
}

export const CUE: Cue = {
  last: { hi: 'आख़िरी पंक्ति', en: 'The last line of this part.' },
  start: { hi: 'एक लोमड़ी थी…', en: 'There was a fox…' },
  question: { hi: 'आपके कोट में क्या है?', en: 'What is in your coat?' },
  names: ['लोमड़ी'],
  scenes: [{ id: 'hole', when: 'The fox finds a hole in her coat', keywords: ['fox'] }],
};

/** As if the owner had asked for this section, without what Sarvam would say. */
export const prepare = (book: string, n: number, cue = CUE) => saveBookFile(env.MEDIA, book, `cue-${n}`, cue);

/** Tells a section of it the way a phone does, up to the final voice. Returns the id of the telling. */
export async function tell(owner: Browser, book: string, n: number): Promise<string> {
  const id = crypto.randomUUID();
  const telling = `/api/tellings/${id}`;
  if (!(await readBookFile(env.MEDIA, book, `cue-${n}`))) await prepare(book, n);
  await owner.send('POST', '/api/tellings', { json: { id, story: book, part: n, consent: CONSENT } });
  await owner.send('PUT', `${telling}/pieces/0?at=0`, { body: silence(20) });
  await owner.send('POST', `${telling}/make`, { json: { pieces: 1, cuts: [], secs: 20, loud: '0' } });
  await owner.send('PUT', `${telling}/voice`, { body: silence(20) });
  return id;
}

export const share = (owner: Browser, id: string, audience: 'family' | 'everyone' = 'everyone') =>
  owner.send('PATCH', `/api/tellings/${id}`, { json: { audience } });
