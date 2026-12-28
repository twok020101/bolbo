import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/** Samples in a second. */
export const RATE = 24_000;

/** The samples of a sound file. macOS can do it too, without ffmpeg. */
export function samplesOf(mp3: string): Float32Array {
  const wav = `${mp3}.wav`;
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp3, '-ar', `${RATE}`, '-ac', '1', wav]);
  } catch {
    execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${RATE}`, '-c', '1', mp3, wav]);
  }
  const file = readFileSync(wav);
  const from = file.indexOf('data') + 8;
  return Float32Array.from(
    { length: Math.floor((file.length - from) / 2) },
    (_, i) => file.readInt16LE(from + i * 2) / 32768,
  );
}

/** How high a voice is, in hertz: the middle of all the moments in which it sounds. */
export function pitchOf(samples: Float32Array): number {
  const size = RATE * 0.04;
  const [shortest, longest] = [Math.floor(RATE / 400), Math.floor(RATE / 70)];
  const found: number[] = [];
  for (let from = 0; from + size + longest < samples.length; from += size * 2) {
    const at = (lag: number) => {
      let [both, one, other] = [0, 0, 0];
      for (let i = from; i < from + size; i += 2) {
        const [a = 0, b = 0] = [samples[i], samples[i + lag]];
        both += a * b;
        one += a * a;
        other += b * b;
      }
      return one / size > 1e-4 ? both / Math.sqrt(one * other || 1) : 0;
    };
    let [best, lag] = [0, 0];
    for (let i = shortest; i <= longest; i++) {
      const alike = at(i);
      // A little more for the shorter one, or it hears an octave below.
      if (alike > best + 0.02) [best, lag] = [alike, i];
    }
    if (best > 0.7) found.push(RATE / lag);
  }
  return found.toSorted((a, b) => a - b)[Math.floor(found.length / 2)] ?? 0;
}
