import { z } from 'zod';
import type { HeardSoFar } from '../../shared/api.ts';
import type { Language } from '../../shared/languages.ts';
import { LIVE_RATE } from '../../shared/limits.ts';
import { Refused } from '../refused.ts';
import { type Ticket, toBase64 } from './ticket.ts';

/**
 * Saaras, live, as docs.sarvam.ai described it on 28 December 2026. Not in sarvam.ts: scripts run in Node, which opens a
 * socket in another way.
 */

const Event = z.object({
  event: z.string().optional(),
  type: z.string().optional(),
  text: z.string().default(''),
  is_fatal: z.boolean().default(false),
});

/** Its live line has another code for Odia than everything else. */
const liveCode = (lang: Language) => (lang === 'od' ? 'or-IN' : `${lang}-IN`);

export type Ears = {
  /** 16-bit samples, `LIVE_RATE` in a second, not more than half a second of them. */
  hear: (sound: ArrayBuffer) => void;
  close: () => void;
};

/** Opens a line to Saaras, which writes down what it hears while it is said. It closes itself after a minute without sound. */
export async function openEars(
  { key, fetch, signal }: Ticket,
  lang: Language,
  on: { heard: (heard: HeardSoFar) => void; closed: () => void },
): Promise<Ears> {
  const asked = new URLSearchParams({
    language_code: liveCode(lang),
    model: 'saaras:v4',
    stream_type: 'fast',
    sample_rate: String(LIVE_RATE),
  });
  // A Worker opens a socket with an https address.
  const url = `https://api.sarvam.ai/speech-to-text-realtime/ws?${asked}`;
  // Not as a part of the request: it would cut the line later on.
  const tooLate = new Promise<never>((_, reject) =>
    signal.addEventListener('abort', () => reject(signal.reason)),
  );
  const opening = fetch(url, { headers: { 'api-subscription-key': key, upgrade: 'websocket' } });
  const reply = await Promise.race([opening, tooLate]).catch((error) => {
    throw new Refused('failed', error instanceof Error ? error.name : 'unknown');
  });
  const socket = reply.webSocket;
  if (!socket) throw new Refused('failed', `status ${reply.status}`);
  socket.addEventListener('message', ({ data }) => {
    const { success, data: said } = Event.safeParse(JSON.parse(String(data)));
    if (!success) return on.closed();
    const { type, event = type, text, is_fatal } = said;
    if (event === 'transcript.partial' || event === 'transcript.final')
      on.heard({ text, isLast: event === 'transcript.final' });
    else if (event === 'error' && is_fatal) on.closed();
  });
  socket.addEventListener('close', on.closed);
  socket.accept();
  return {
    hear: (sound) =>
      socket.readyState === WebSocket.OPEN &&
      socket.send(JSON.stringify({ event: 'audio_input', audio: toBase64(sound) })),
    close: () => socket.close(1000),
  };
}
