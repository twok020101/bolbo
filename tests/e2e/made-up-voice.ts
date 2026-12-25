import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const RATE = 48_000;

/** Buzzes like a voice: a low hum with overtones that open and close five times a second. */
function talk(secs: number): number[] {
  return Array.from({ length: secs * RATE }, (_, i) => {
    const t = i / RATE;
    const pitch = 130 + 15 * Math.sin(2 * Math.PI * 2.5 * t);
    let sum = 0;
    for (let n = 1; n <= 24; n++) {
      const near =
        Math.exp(-(((n * pitch - 600) / 500) ** 2)) + 0.5 * Math.exp(-(((n * pitch - 1700) / 500) ** 2));
      sum += near * Math.sin(2 * Math.PI * n * pitch * t);
    }
    return 0.12 * sum * (0.55 - 0.45 * Math.cos(2 * Math.PI * 5 * t));
  });
}

const pause = (secs: number): number[] => new Array(secs * RATE).fill(0);

/** What a browser needs to be started with, to hear this instead of a microphone. */
export function speaking(...script: { talk?: number; pause?: number }[]): string[] {
  const samples = script.flatMap((part) => [...talk(part.talk ?? 0), ...pause(part.pause ?? 0)]);
  // A quiet hiss, because no room is silent.
  const sound = Int16Array.from(samples, (x) => 32767 * (x + 0.002 * (Math.random() - 0.5)));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + sound.byteLength, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(sound.byteLength, 40);
  const file = join(mkdtempSync(join(tmpdir(), 'bolbo-')), 'voice.wav');
  writeFileSync(file, Buffer.concat([head, Buffer.from(sound.buffer)]));
  return [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    `--use-file-for-fake-audio-capture=${file}%noloop`,
  ];
}
