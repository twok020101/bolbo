import { describe, expect, it } from 'vitest';
import { sayRight } from '../../worker/make/say-right.ts';
import { mp3Seconds } from '../../worker/mp3.ts';
import { silence } from '../silence.ts';

const LINE = { text: 'Two brothers lived here.', language: 'en-IN', most: 5 };
const later = Date.now() + 3600_000;

/** Each copy lasts five seconds, and one word of it half a second. 'broken' stands for a service that fails. */
async function say(heard: string[], until = later) {
  let copies = 0;
  const reply = (body: object) => Response.json({ request_id: 'test', ...body });
  const fetch = async (url: string) => {
    const said = heard[url.endsWith('/voices/clone') ? copies++ : copies - 1];
    if (url.endsWith('/voices/clone'))
      return said === undefined
        ? new Response(null, { status: 400 })
        : reply({ audio_b64: btoa(String.fromCharCode(...new Uint8Array(silence(5)))) });
    if (said === 'broken') return new Response(null, { status: 400 });
    const words = (said ?? '').split(' ').map((text, i) => ({ text, start: i / 2, end: i / 2 + 0.4 }));
    return reply({ words });
  };
  const ticket = { key: 'none', fetch, signal: AbortSignal.timeout(5000) };
  const mp3 = await sayRight(ticket as Parameters<typeof sayRight>[0], silence(5), LINE, until);
  return { copies, secs: mp3Seconds(new Uint8Array(mp3)) ?? 0 };
}

describe('Saaras listens to a copied voice', () => {
  it.each([
    ['is right, and stays as it is', ['two brothers lived here'], 1, 5],
    ['says its last words again, which are cut off', ['two brothers lived here lived here'], 1, 2],
    ['makes up a word in the middle, which is cut out', ['two brothers grumph lived here'], 1, 4.5],
    ['says something else, so it is said again', ['who are you', 'two brothers lived here'], 2, 5],
    ['is never right, so the best one counts', ['hello', 'two brothers went there you', 'no'], 3, 2],
    ['cannot be listened to, and stays as it is', ['broken'], 1, 5],
    ['is wrong, and cannot be said again', ['two brothers love'], 2, 5],
  ])('that %s', async (_, heard, copies, secs) => {
    const made = await say(heard);
    expect(made.copies).toBe(copies);
    expect(made.secs).toBeCloseTo(secs, 0.3);
  });

  it('that is wrong is not said again when it is late', async () => {
    expect((await say(['who are you', 'two brothers lived here'], 0)).copies).toBe(1);
  });
});
