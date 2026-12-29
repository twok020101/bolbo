import { describe, expect, it } from 'vitest';
import type { Telling } from '../../shared/telling.ts';
import { ApiError } from '../../web/api.ts';
import type { Take } from '../../web/audio/recorder.ts';
import {
  afterFailing,
  afterTalking,
  hasNoWords,
  isOnlyHere,
  newHelper,
  type Step,
} from '../../web/screens/steps.ts';

const take: Take = { sound: new Float32Array(1), secs: 20, lostEnd: false, file: new Blob(), decodeMs: 0 };

describe('after talking', () => {
  it('goes on to the question', () => {
    expect(afterTalking(take, 20)).toEqual({ at: 'question', said: take });
    expect(afterTalking(take, 45, 'limit')).toEqual({ at: 'question', said: take });
  });

  it.each([
    ['short', take, 2, undefined],
    ['interrupted', take, 20, 'interrupted'],
    ['interrupted', take, 2, 'interrupted'],
    ['lostEnd', { ...take, lostEnd: true }, 20, undefined],
  ] as const)('asks what to do with a recording that is %s', (flaw, take, said, ending) => {
    expect(afterTalking(take, said, ending)).toEqual({ at: 'kept', take, flaw });
  });

  it('never offers a recording in which nobody was heard', () => {
    expect(afterTalking(take, 0.1)).toEqual({ at: 'silent' });
    expect(afterTalking(take, 0.1, 'interrupted')).toEqual({ at: 'silent' });
  });
});

it('warns only while what they said is nowhere else', () => {
  const steps: [Step, boolean][] = [
    [{ at: 'talk' }, false],
    [{ at: 'silent' }, false],
    [{ at: 'kept', take, flaw: 'short' }, true],
    [{ at: 'stopped', why: 'failed', said: take }, true],
    [{ at: 'stopped', why: 'resting', said: take }, true],
    [{ at: 'over', why: 'day' }, false],
  ];
  for (const [step, warns] of steps) expect(isOnlyHere(step)).toBe(warns);
});

describe('when there is no video', () => {
  it('keeps the telling and the answer for another try', () => {
    const kept = { said: take, answered: { said: 'पतंग' } };
    expect(afterFailing(new ApiError('failed'), kept.said, kept.answered)).toEqual({
      at: 'stopped',
      why: 'failed',
      ...kept,
    });
    expect(afterFailing(new Error('The clean-up did not load'), take)).toMatchObject({ why: 'notPrepared' });
  });

  it('offers no other try when today is used up', () => {
    expect(afterFailing(new ApiError('day'), take)).toEqual({ at: 'over', why: 'day' });
    expect(afterFailing(new ApiError('full'), take)).toEqual({ at: 'over', why: 'full' });
  });
});

it('knows a telling in which no word was understood', () => {
  const telling = (w: string) =>
    ({
      words: [
        { w: '', s: 0, e: 5 },
        { w, s: 5, e: 9 },
      ],
    }) as Telling;
  expect(hasNoWords(telling(''))).toBe(true);
  expect(hasNoWords(telling('भाई'))).toBe(false);
});

describe('while they talk', () => {
  /** Plays a recording: from second to second, talking or not. */
  const listen = (...stretches: [secs: number, talks: boolean][]) => {
    const look = newHelper();
    let [said, total] = [0, 0];
    return stretches.map(([secs, talks]) => {
      let help = look({ said, total, talking: () => talks });
      for (let i = 0; i < secs * 5; i++) {
        total += 0.2;
        if (talks) said += 0.2;
        help = look({ said, total, talking: () => talks });
      }
      return help;
    });
  };

  it('shows one picture after four quiet seconds, once', () => {
    const hints = listen([3, true], [3, false], [2, true], [5, false], [1, true], [9, false]).map(
      (h) => h.hint,
    );
    expect(hints).toEqual(['no', 'no', 'no', 'shown', 'gone', 'gone']);
  });

  it('asks to finish near the end of the talking, or of the time in all', () => {
    expect(listen([36, true], [2, true]).map((h) => h.near)).toEqual([false, true]);
    expect(listen([10, true], [100, false], [3, false]).map((h) => h.near)).toEqual([false, false, true]);
  });
});
