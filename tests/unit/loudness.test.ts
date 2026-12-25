import { expect, it } from 'vitest';
import type { Word } from '../../shared/telling.ts';
import { evenOut, findPauses, loudnessOf, newDigits, newMeter } from '../../web/audio/loudness.ts';
import { RATE, type Sound } from '../../web/audio/sound.ts';

/** Hiss, `size` loud for so many seconds each. */
function hiss(...parts: [secs: number, size: number][]): Sound {
  const samples = parts.flatMap(([secs, size]) =>
    Array.from({ length: Math.round(secs * RATE) }, (_, i) => size * Math.sin(i * i)),
  );
  return new Float32Array(samples);
}
const VOICE = 0.1;
const TV = 0.04;
const ROOM = 0.001;
const word = (s: number, e: number): Word => ({ w: 'शब्द', s, e });
const near = (cuts: number[][]) => cuts.map((cut) => cut.map((at) => Math.round(at * 5) / 5));

it('finds a pause in a quiet room without knowing the words', () => {
  expect(near(findPauses(hiss([2, VOICE], [2, ROOM], [2, VOICE]), []))).toEqual([[2, 4]]);
});

it('finds a pause with a TV on, once it knows the words', () => {
  const sound = hiss([2, VOICE], [2, TV], [2, VOICE]);
  expect(near(findPauses(sound, [word(0, 2), word(4, 6)]))).toEqual([[2, 4]]);
});

it('keeps a word that speech to text missed', () => {
  const sound = hiss([2, VOICE], [1, TV], [0.6, VOICE], [1, TV], [2, VOICE]);
  expect(near(findPauses(sound, [word(0, 2), word(4.6, 6.6)]))).toEqual([
    [2, 3],
    [3.6, 4.6],
  ]);
});

it('does not take soft talking for a pause where speech to text failed', () => {
  const sound = hiss([4, VOICE], [12, TV], [1, ROOM]);
  expect(near(findPauses(sound, [word(0, 4)]))).toEqual([[16, 17]]);
});

it('makes a soft and a loud voice equally loud', () => {
  const [soft, loud] = [hiss([2, 0.02]), hiss([2, 0.9])];
  evenOut(soft);
  evenOut(loud);
  expect(loudnessOf(soft)).toBeCloseTo(-19, 0);
  expect(loudnessOf(loud)).toBeCloseTo(-19, 0);
});

it('counts only talking, whatever the room sounds like', () => {
  for (const room of [-75, -45]) {
    const hear = newMeter();
    // 2 s of room, 5 s of talking, 3 s of room: a reading every 0.05 s.
    const readings = Array.from({ length: 200 }, (_, i) => hear(i >= 40 && i < 140 ? -25 : room));
    const said = readings.filter(({ talking }) => talking).length * 0.05;
    expect(said).toBeGreaterThanOrEqual(5);
    expect(said).toBeLessThan(5.4);
  }
});

type Stretch = [secs: number, loudness: number];
const QUIET = -60;
const again = (times: number, ...part: Stretch[]) => Array.from({ length: times }, () => part).flat();
/** Two words a second, with a short gap after each. */
const talk = (secs: number) => again(secs * 2, [0.4, -25], [0.1, QUIET]);

/** Seconds that count as talking, with a reading every 0.05 s. */
function said(...parts: Stretch[]) {
  const hear = newMeter();
  const readings = parts.flatMap(([secs, loudness]) =>
    Array.from({ length: secs * 20 }, () => hear(loudness)),
  );
  return readings.filter(({ talking }) => talking).length / 20;
}

it('does not count horns outside while the teller is quiet for twelve seconds', () => {
  const street = again(4, [2, QUIET], [1, -38]);
  const secs = said(...talk(10), ...street, ...talk(5));
  expect(secs).toBeGreaterThan(14.5);
  expect(secs).toBeLessThan(15.5);
});

it('still hears the teller after something louder than their voice', () => {
  expect(said([1, QUIET], [2, -10], [1, QUIET], ...talk(10))).toBeGreaterThan(9.5);
});

it('keeps one digit for every 0.1 s when an answer follows a telling', () => {
  const digits = newDigits();
  digits.add(hiss([0.25, 0]));
  digits.add(hiss([0.75, VOICE]));
  expect(digits.read()).toMatch(/^00[1-9]{8}$/);
});
