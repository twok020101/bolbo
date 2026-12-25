import { describe, expect, it } from 'vitest';
import { afterCuts, type Cut, isFiller, planCuts, shiftWords } from '../../shared/cut.ts';
import type { Word } from '../../shared/telling.ts';

const word = (w: string, s: number, e: number): Word => ({ w, s, e });
const near = (cuts: Cut[]) => cuts.map((cut) => cut.map((at) => Number(at.toFixed(3))));

describe('isFiller', () => {
  it('knows the sounds people make while they think', () => {
    for (const w of [
      'अं',
      'अँ',
      'उम्म',
      'उम्म्म',
      'अम्म',
      'हम्म',
      'ह्म्म',
      'उह',
      'umm',
      'Um,',
      'uhh…',
      'aah',
      'hmm',
      'erm',
    ])
      expect(isFiller(w), w).toBe(true);
  });
  it('never takes a real word for one', () => {
    for (const w of [
      'आ',
      'तो',
      'हाँ',
      'हम',
      'हूँ',
      'अम्मा',
      'उम्मीद',
      'अब',
      'उस',
      'और',
      'aa',
      'hum',
      'haan',
      'to',
      'aam',
      'a',
      'I',
      '',
    ])
      expect(isFiller(w), w).toBe(false);
  });
});

describe('planCuts', () => {
  it('shortens a long pause to 0.4 s and leaves a short one', () => {
    const words = [word('एक', 0, 1), word('दिन', 3, 4), word('मैं', 4.5, 5)];
    expect(
      near(
        planCuts(
          [
            [1, 3],
            [4, 4.5],
          ],
          [],
          words,
          5,
        ),
      ),
    ).toEqual([[1.2, 2.8]]);
  });

  it('takes away all the quiet before the first word and after the last', () => {
    const quiet: Cut[] = [
      [0, 2],
      [3, 5.98],
    ];
    expect(near(planCuts(quiet, [], [word('भाई', 2, 3)], 6))).toEqual([
      [0, 1.8],
      [3.2, 6],
    ]);
  });

  it('cuts a filler between two words without touching them', () => {
    const words = [word('मैं', 0, 1), word('उम्म', 1.02, 1.5), word('गया', 1.52, 2)];
    expect(near(planCuts([], [[1.02, 1.5]], words, 2))).toEqual([[1, 1.52]]);
  });

  it('turns pause, filler, pause into one short pause', () => {
    const words = [word('लेकिन', 0, 1), word('वह', 4, 5)];
    const quiet: Cut[] = [
      [1, 2],
      [2.6, 4],
    ];
    expect(near(planCuts(quiet, [[2.1, 2.5]], words, 5))).toEqual([[1.2, 3.8]]);
  });

  it('keeps a real word that speech to text also heard as a filler', () => {
    expect(planCuts([], [[1, 1.4]], [word('आ', 1, 1.4)], 3)).toEqual([]);
  });

  it('keeps a word that was said so softly that it sounds like a pause', () => {
    const cuts = planCuts([[1, 5]], [], [word('एक', 0, 1), word('तो', 2.8, 3.1), word('वह', 5, 6)], 6);
    expect(near(cuts)).toEqual([
      [1.2, 2.6],
      [3.3, 4.8],
    ]);
  });
});

it('captions still match after the cuts', () => {
  const words = [word('बड़े', 1, 1.5), word('भाई', 1.5, 2), word('साहब', 5, 5.6), word('आ', 7, 7.2)];
  const quiet: Cut[] = [
    [0, 1],
    [2, 5],
    [5.6, 7],
  ];
  const cuts = planCuts(quiet, [[3, 3.4]], words, 8);
  const shifted = shiftWords(words, cuts);
  shifted.forEach((now, i) => {
    const before = words[i] as Word;
    // Nothing of a word was cut, so it lasts as long as it did.
    expect(now.e - now.s).toBeCloseTo(before.e - before.s, 6);
    expect(now.s).toBeGreaterThanOrEqual(shifted[i - 1]?.e ?? 0);
  });
  expect(shifted.map(({ s }) => Number(s.toFixed(2)))).toEqual([0.2, 0.7, 1.6, 2.6]);
  expect(afterCuts(8, cuts)).toBeCloseTo(8 - cuts.reduce((sum, [from, to]) => sum + to - from, 0), 6);
});
