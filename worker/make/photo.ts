import type { ReadPhoto } from '../../shared/api.ts';
import type { Language } from '../../shared/languages.ts';
import type { Bindings, Person } from '../env.ts';
import { PRICE, paid, potsForOwn } from '../paid/index.ts';
import { readPage } from '../paid/sarvam.ts';
import { linesOf } from './photo-lines.ts';

/** Sarvam reads a photo of a page from a paper book. We keep neither the photo nor its words. */
export function readPhoto(env: Bindings, me: Person, photo: ArrayBuffer, lang: Language): Promise<ReadPhoto> {
  return paid(
    { env, book: 'paper', pots: potsForOwn(me) },
    {
      name: `photo-${crypto.randomUUID()}`,
      price: PRICE.readPhoto,
      saved: async () => null,
      run: async (ticket) => ({ lines: linesOf(await readPage(ticket, photo, `${lang}-IN`)) }),
    },
  );
}
