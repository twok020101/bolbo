import { expect, it } from 'vitest';
import { cutMp3, joinMp3s, mp3Seconds } from '../../worker/mp3.ts';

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

const joined = (...parts: number[][]) => Uint8Array.from(parts.flat());
const hum = (...more: number[]) => [...VOICE.slice(0, 40), ...more, ...VOICE.slice(40 + more.length)];
const size = (file: ArrayBuffer | null) => file && file.byteLength / VOICE.length;

it('cuts out whole frames', () => {
  const file = joined(...Array.from({ length: 100 }, (_, i) => hum(i))); // 24 ms each
  const cut = cutMp3(file, 0.5, 1);
  expect(size(cut)).toBe(41);
  expect(new Uint8Array(cut ?? new ArrayBuffer())[40]).toBe(21);
  expect(size(cutMp3(file, 2, 9))).toBe(16);
  expect(size(cutMp3(file, 9, 9))).toBe(0);
  expect(cutMp3(joined(VOICE, [1, 2]), 0, 1)).toBeNull();
});

it('puts each clip at its time, and fills the rest with silence', () => {
  const clip = joined(hum(7), hum(7)).buffer;
  const file = joinMp3s(
    [
      { at: 0.24, mp3: clip },
      { at: 0.48, mp3: clip },
    ],
    0.96,
  );
  expect(size(file)).toBe(40);
  const loud = (i: number) => new Uint8Array(file ?? new ArrayBuffer())[i * VOICE.length + 40] === 7;
  expect(Array.from({ length: 40 }, (_, i) => i).filter(loud)).toEqual([10, 11, 20, 21]);
});

it('lets a clip that is too long finish, and is itself never too long to read', () => {
  const long = joined(...Array.from({ length: 20 }, () => hum(7))).buffer;
  expect(
    size(
      joinMp3s(
        [
          { at: 0, mp3: long },
          { at: 0.24, mp3: long },
        ],
        0.5,
      ),
    ),
  ).toBe(40);
});

const text = (letters: string) => [...new TextEncoder().encode(letters)];
const bytesOf = (file: ArrayBuffer | null) => new Uint8Array(file ?? new ArrayBuffer());

it('leaves out what is not sound: titles, stray bytes, half a frame, and one that says how long the clip was', () => {
  const xing = [...VOICE.slice(0, 36), ...text('Xing'), ...VOICE.slice(40)];
  const title = [...text('ID3'), 4, 0, 0, 0, 0, 0, 5, 1, 2, 3, 4, 5];
  const tag = [...text('TAG'), ...new Array(125).fill(32)];
  const half = VOICE.slice(0, 90);
  for (const mp3 of [
    joined(title, xing, hum(7), VOICE, tag),
    joined([0], hum(7), VOICE, half),
    joined(hum(7), VOICE, [1, 2]),
  ])
    expect(bytesOf(joinMp3s([{ at: 0, mp3: mp3.buffer }], 0.024)).subarray(0, VOICE.length)).toEqual(
      joined(hum(7)),
    );
  expect(
    mp3Seconds(bytesOf(joinMp3s([{ at: 0, mp3: joined(title, xing, hum(7), VOICE).buffer }], 0.048))),
  ).toBeCloseTo(0.048);
});

it('does not join clips that a player can’t play as one', () => {
  const slower = joined(PIECE, PIECE).buffer;
  const clip = joined(VOICE, VOICE).buffer;
  expect(
    joinMp3s(
      [
        { at: 0, mp3: clip },
        { at: 1, mp3: slower },
      ],
      2,
    ),
  ).toBeNull();
  // Another bitrate is fine.
  const better = joined(frame([0xff, 0xfb, 0x94, 0xc4], 384)).buffer;
  expect(
    joinMp3s(
      [
        { at: 0, mp3: clip },
        { at: 0.048, mp3: better },
      ],
      0.072,
    )?.byteLength,
  ).toBe(2 * 192 + 384);
});

it('makes nothing from a clip that is no MP3', () => {
  expect(joinMp3s([{ at: 0, mp3: new Uint8Array([1, 2, 3]).buffer }], 1)).toBeNull();
  expect(joinMp3s([{ at: 0, mp3: new ArrayBuffer() }], 1)).toBeNull();
});
