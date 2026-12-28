import { type HeardSoFar, LINE_REFUSED, type Refusal } from '../../shared/api.ts';
import type { Language } from '../../shared/languages.ts';
import { LIVE_IN_ALL, LIVE_PIECE, LIVE_RATE } from '../../shared/limits.ts';
import { openEars } from '../paid/ears.ts';
import { type BookWork, paidLine } from '../paid/index.ts';
import { Refused } from '../refused.ts';

/**
 * Someone reads a page aloud, and their phone lights up each word. Their voice only passes through here to Saaras, and
 * what it hears goes back. Nothing of it is kept or logged. The phone finds the place in the text.
 */

const BYTES_A_SECOND = 2 * LIVE_RATE;
/** A phone may send twice as much at once as it should. */
const MOST_BYTES = 2 * LIVE_PIECE * BYTES_A_SECOND;
/** The next minute is paid for so long before it begins. In seconds. */
const EARLY = 5;

/**
 * The answer to a phone that opens a line. Why it may not, or what went wrong, is said when the line closes: a browser
 * can't read anything else.
 */
export function openLine(act: (phone: WebSocket) => Promise<void>): { reply: Response; over: Promise<void> } {
  const { 0: theirs, 1: phone } = new WebSocketPair();
  phone.binaryType = 'arraybuffer';
  phone.accept();
  const over = act(phone).then(
    () => phone.close(1000),
    (error) => phone.close(LINE_REFUSED, error instanceof Refused ? error.why : 'failed'),
  );
  return { reply: new Response(null, { status: 101, webSocket: theirs }), over };
}

/** Until the phone hangs up. What it gets first is empty, and says that Saaras is there. */
export async function follow(work: BookWork, lang: Language, phone: WebSocket): Promise<void> {
  const line = Promise.withResolvers<void>();
  const end = (why: Refusal) => line.reject(new Refused(why));
  const tell = (heard: HeardSoFar) =>
    phone.readyState === WebSocket.OPEN && phone.send(JSON.stringify(heard));
  phone.addEventListener('close', () => line.resolve());

  const { ticket, another } = await paidLine(work);
  const ears = await openEars(ticket, lang, { heard: tell, closed: () => end('failed') });
  let [paidFor, isPaying, bytes] = [60, false, 0];
  const pay = async () => {
    isPaying = true;
    if (await another()) paidFor += 60;
    else end('full');
    isPaying = false;
  };
  phone.addEventListener('message', ({ data }) => {
    if (!(data instanceof ArrayBuffer) || data.byteLength > MOST_BYTES || data.byteLength % 2)
      return end('bad');
    bytes += data.byteLength;
    const secs = bytes / BYTES_A_SECOND;
    if (secs > LIVE_IN_ALL) return line.resolve();
    if (secs > paidFor - EARLY && !isPaying) pay().catch(line.reject);
    if (secs <= paidFor) ears.hear(data);
  });
  tell({ text: '', isLast: false });
  try {
    await line.promise;
  } finally {
    ears.close();
  }
}
