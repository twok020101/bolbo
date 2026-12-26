import { createEncoder } from 'wasm-media-encoders';
import { RATE, type Sound } from './sound.ts';

/** Sound to MP3, wherever it runs: mp3.ts loads this in the browser, and a script can load it too. */

export type Mp3 = { add(sound: Sound): void; end(): Blob };

/** Two encoders, because an answer is sent to speech to text while the voice file is still open. */
export async function newMp3(wasm: WebAssembly.Module) {
  const [small, full] = await Promise.all([
    createEncoder('audio/mpeg', wasm),
    createEncoder('audio/mpeg', wasm),
  ]);
  return {
    /** For speech to text: 16 kHz, 6 KB a second. */
    piece: () => start(small, { bitrate: 48, outputSampleRate: 16_000 }),
    /** For people: 8 KB a second. */
    voice: () => start(full, { bitrate: 64 }),
  };
}

type Encoder = Awaited<ReturnType<typeof createEncoder<'audio/mpeg'>>>;
type Quality = { bitrate: 48 | 64; outputSampleRate?: 16_000 };

function start(encoder: Encoder, quality: Quality): Mp3 {
  encoder.configure({ channels: 1, sampleRate: RATE, ...quality });
  const parts: Uint8Array<ArrayBuffer>[] = [];
  return {
    add(sound) {
      // A second at a time, so that the encoder's memory stays small. What it returns is overwritten by the next call.
      for (let at = 0; at < sound.length; at += RATE) {
        parts.push(encoder.encode([sound.subarray(at, at + RATE)]).slice());
      }
    },
    end() {
      parts.push(encoder.finalize().slice());
      return new Blob(parts, { type: 'audio/mpeg' });
    },
  };
}
