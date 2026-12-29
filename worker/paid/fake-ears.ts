import { trouble } from './fake.ts';
import { fromBase64 } from './ticket.ts';

/** Stands in for Saaras on a line that stays open. Not in fake.ts, which scripts use too: Node has no such lines. */

/** How two of our books begin. */
const PAGES = {
  en: 'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it,',
  hi: 'मेरे भाई साहब मुझसे पाँच साल बड़े थे, लेकिन केवल तीन दरजे आगे।',
};
/** Of a sample, where 32767 is the most. */
const LOUD = 600;

/** Whenever it hears a sound, someone has read two more words of the page. */
export async function fakeEars(url: string, _: RequestInit): Promise<Response> {
  if (trouble.get('live') === 'refused') return new Response(null, { status: 429 });
  if (trouble.get('live') === 'unpaid') return new Response(null, { status: 402 });
  const { 0: theirs, 1: ours } = new WebSocketPair();
  const words = PAGES[url.includes('language_code=en') ? 'en' : 'hi'].split(' ');
  let count = 0;
  ours.accept();
  ours.send(JSON.stringify({ event: 'session.begin', request_id: 'fake' }));
  ours.addEventListener('message', ({ data }) => {
    if (trouble.get('live') === 'broken')
      return ours.send(JSON.stringify({ event: 'error', is_fatal: true }));
    const sound = new Int16Array(fromBase64(JSON.parse(String(data)).audio));
    if (!sound.some((sample) => Math.abs(sample) > LOUD) || count >= words.length) return;
    count += 2;
    const text = words.slice(0, count).join(' ');
    ours.send(JSON.stringify({ event: 'transcript.partial', utterance_idx: 0, text }));
    if (count >= words.length)
      ours.send(JSON.stringify({ event: 'transcript.final', utterance_idx: 0, text }));
  });
  return new Response(null, { status: 101, webSocket: theirs });
}
