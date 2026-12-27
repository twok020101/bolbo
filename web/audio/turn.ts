import { useEffect, useState } from 'preact/hooks';
import { openCleaner, prepareCleaner } from './clean.ts';
import { newDigits } from './loudness.ts';
import type { Take } from './recorder.ts';
import { decode } from './sound.ts';

/** The sound of a talk: what the reader said, on its way to speech to text, and what they hear back. */

/** One turn of the reader, as an MP3. It can be asked for twice: the recording is still in `file`. */
export async function turnOf({ sound, file }: Take): Promise<Blob | undefined> {
  const cleaner = openCleaner();
  try {
    const [piece] = await cleaner.add(sound.length ? sound : await decode(file));
    return piece?.mp3;
  } finally {
    cleaner.close();
    prepareCleaner(); // for the next turn
  }
}

export type Voice = { url: string; loud: string };

/** An MP3 that came as base64, and how loud it is. Whoever asks for it has to let go of the address again. */
export async function voiceOf(base64: string): Promise<Voice> {
  const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  const mp3 = new Blob([bytes], { type: 'audio/mpeg' });
  const digits = newDigits();
  digits.add(await decode(mp3));
  return { url: URL.createObjectURL(mp3), loud: digits.read() };
}

/** What is said now. The sound that was heard before it is let go. */
export function useVoice() {
  const [voice, setVoice] = useState<Voice>();
  useEffect(() => () => URL.revokeObjectURL(voice?.url ?? ''), [voice]);
  return [voice, setVoice] as const;
}
