import { expect, it } from 'vitest';
import { mp3Seconds } from '../../worker/mp3.ts';

/** One silent frame with this header, `bytes` long. */
const frame = (header: number[], bytes: number) => [...header, ...new Array(bytes - header.length).fill(0)];

// The two kinds that our own encoder writes.
const PIECE = frame([0xff, 0xf3, 0x68, 0xc4], 216); // 48 kbit/s at 16 kHz
const VOICE = frame([0xff, 0xfb, 0x54, 0xc4], 192); // 64 kbit/s at 48 kHz

it('adds up the frames', () => {
  expect(mp3Seconds(Uint8Array.from([...PIECE, ...PIECE]))).toBeCloseTo(0.072);
  expect(mp3Seconds(Uint8Array.from([...VOICE, ...VOICE, ...VOICE]))).toBeCloseTo(0.072);
});

it('refuses a file with anything else in it', () => {
  expect(mp3Seconds(new Uint8Array())).toBeNull();
  expect(mp3Seconds(Uint8Array.from([0x52, 0x49, 0x46, 0x46]))).toBeNull();
  expect(mp3Seconds(Uint8Array.from([...VOICE, 0x3c, 0x68, 0x31]))).toBeNull();
});
