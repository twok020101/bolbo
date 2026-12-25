import { readFile, writeOnce } from '../files.ts';
import { PRICE, paid, type Work } from '../paid/index.ts';
import { readAloud } from '../paid/sarvam.ts';
import { languageOf } from './language.ts';

/** Reads a typed telling aloud. Each telling has one reading, whatever text comes later. */
export function speak(work: Work, text: string): Promise<ArrayBuffer> {
  const { env, telling } = work;
  return paid(work, {
    name: 'speak',
    price: PRICE.readAloud,
    saved: () => readFile(env.MEDIA, telling.id, 'speech.mp3'),
    run: async (ticket) => {
      const mp3 = await readAloud(ticket, text, languageOf(text));
      await writeOnce(env.MEDIA, telling.id, 'speech.mp3', mp3, 'audio/mpeg');
      return mp3;
    },
  });
}
