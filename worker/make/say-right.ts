import { cutMp3 } from '../mp3.ts';
import { speakLike, transcribe } from '../paid/sarvam.ts';
import type { Ticket } from '../paid/ticket.ts';
import { orNull, Refused } from '../refused.ts';
import { heardRight } from './heard-right.ts';

/** Saaras hears a letter in thirty otherwise, also when all is well. */
const RIGHT = 0.08;
/** Above this nobody knows what was said, so there is no right place to end it. */
const LOST = 0.4;
/** How often it is said, at most. */
const TRIES = 3;
/** Later than this after the start of all the lines, in milliseconds, nothing is said again. */
export const PATIENCE = 18_000;
/** After the last word, in seconds. */
const FADES = 0.12;

/** Saaras listens to what the copied voice said. What is too much at the end is cut off, and what is wrong is said again. */
export async function sayRight(
  ticket: Ticket,
  sample: ArrayBuffer,
  line: Parameters<typeof speakLike>[2],
  noLaterThan: number,
): Promise<ArrayBuffer> {
  let best: { mp3: ArrayBuffer; off: number } | undefined;
  for (let i = 0; i < TRIES; i++) {
    if (best && Date.now() > noLaterThan) break;
    const said = speakLike(ticket, sample, line);
    const mp3 = await (best ? said.catch(orNull) : said);
    if (!mp3) break;
    const heard = await transcribe(ticket, mp3, 'verbatim', []).catch(orNull);
    if (!heard) return best?.mp3 ?? mp3;
    const { off, until } = heardRight(line.text, heard);
    const cut = until && off < LOST ? cutMp3(new Uint8Array(mp3), 0, until + FADES) : null;
    if (!best || off < best.off) best = { mp3: cut?.byteLength ? cut : mp3, off };
    if (off < RIGHT) break;
  }
  if (!best) throw new Refused('failed', 'no copied voice');
  return best.mp3;
}
