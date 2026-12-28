import { describe, expect, it } from 'vitest';
import { heardRight } from '../../worker/make/heard-right.ts';

/** What copied voices really said on 28 December, as Saaras heard it. */

const words = (text: string) => text.split(' ').map((text, i) => ({ text, start: i / 2, end: i / 2 + 0.4 }));
const MR = 'दोन भाऊ होते. मोठा भाऊ दिवसभर पुस्तक घेऊन बसायचा, आणि धाकटा खेळायला पळून जायचा.';
const BN = 'দুই ভাই ছিল। বড় ভাই সারাদিন বই নিয়ে বসে থাকত, আর ছোট ভাই খেলতে ছুটে যেত।';

describe('a copied voice', () => {
  it('that said it right is left as it is', () => {
    expect(heardRight('There were two brothers.', words('there were two brothers'))).toEqual({ off: 0 });
  });

  it.each([
    ['the last words again', `${MR} आणि धाकडा खेळायला पळून जायचा`, 14],
    ['one more syllable', `${MR} म`, 14],
  ])('that said %s ends after the last word of the text', (_, heard, count) => {
    const { off, until } = heardRight(MR, words(heard));
    expect(off).toBeLessThan(0.05);
    expect(until).toBeCloseTo((count - 1) / 2 + 0.4);
  });

  it('that made up words in the middle is wrong', () => {
    const heard = BN.replace('ছিল।', 'ছিল আ আঠ পন্টভাইতামেন্দ্রু');
    expect(heardRight(BN, words(heard)).off).toBeGreaterThan(0.2);
    expect(heardRight(BN, words(BN.replace('ছিল।', 'ছিল ভাই ছিল'))).off).toBeGreaterThan(0.08);
  });

  it('that said nothing, or something else, is all wrong', () => {
    expect(heardRight(BN, []).off).toBe(1);
    expect(heardRight(BN, words('hello there')).off).toBeGreaterThan(0.9);
  });

  it('ends where the next word starts when Saaras lost the time of the last one', () => {
    const heard = words('two brothers two');
    expect(
      heardRight('Two brothers.', [heard[0], { ...heard[1], end: null }, heard[2]] as typeof heard).until,
    ).toBe(1);
  });
});
