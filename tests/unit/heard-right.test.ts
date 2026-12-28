import { describe, expect, it } from 'vitest';
import { heardRight } from '../../worker/make/heard-right.ts';

/** What copied voices really said on 28 December, as Saaras heard it. */

const words = (text: string) => text.split(' ').map((text, i) => ({ text, start: i / 2, end: i / 2 + 0.4 }));
const MR = 'दोन भाऊ होते. मोठा भाऊ दिवसभर पुस्तक घेऊन बसायचा, आणि धाकटा खेळायला पळून जायचा.';
const BN = 'দুই ভাই ছিল। বড় ভাই সারাদিন বই নিয়ে বসে থাকত, আর ছোট ভাই খেলতে ছুটে যেত।';

const at = (word: number) => word / 2;

describe('a copied voice', () => {
  it('that said it right is left as it is', () => {
    expect(heardRight('There were two brothers.', words('there were two brothers'))).toEqual({
      off: 0,
      extra: [],
    });
    expect(heardRight(MR, words(MR.replace('दिवसभर', 'दिवस भर'))).extra).toEqual([]);
  });

  it.each([
    ['the last words again', `${MR} आणि धाकडा खेळायला पळून जायचा`, 14],
    ['one more syllable', `${MR} म`, 14],
    ['words that nobody knows', `${MR} मग दोन भाऊ`, 14],
  ])('that said %s ends after the last word of the text', (_, heard, count) => {
    const { off, extra } = heardRight(MR, words(heard));
    expect(off).toBeLessThan(0.05);
    expect(extra).toHaveLength(1);
    expect(extra[0]?.from).toBeCloseTo(at(count), 0);
    expect(extra[0]?.to).toBe(Number.POSITIVE_INFINITY);
  });

  it.each([
    ['one word', 'ছিল অট', 1],
    ['a word that starts like the next one', 'ছিল বট', 1],
    ['three words', 'ছিল অর তর্ট কর্নার', 3],
    ['the first sentence again', 'ছিল দুই ভাই ছিল', 3],
  ])('that said %s too much in the middle is cut there', (_, heard, count) => {
    const { off, extra } = heardRight(BN, words(BN.replace('ছিল।', heard)));
    expect(off).toBeCloseTo(0);
    expect(extra).toHaveLength(1);
    expect((extra[0]?.to ?? 0) - (extra[0]?.from ?? 0)).toBeCloseTo(at(count), 0);
  });

  it('that said a word wrong keeps it', () => {
    const { off, extra } = heardRight('Two old brothers.', words('two bold brothers'));
    expect(extra).toEqual([]);
    expect(off).toBeCloseTo(1 / 14);
  });

  it('that said nothing, or something else, is all wrong', () => {
    expect(heardRight(BN, []).off).toBe(1);
    expect(heardRight(BN, words('hello there')).off).toBeGreaterThan(0.9);
  });

  it('is cut where the words around it are when Saaras lost the time of one', () => {
    const [two, brothers, again] = words('two brothers two') as [Heard, Heard, Heard];
    const lost = { ...again, start: null, end: null };
    expect(heardRight('Two brothers.', [two, brothers, lost]).extra).toHaveLength(1);
    expect(heardRight('Two brothers.', [two, { ...lost, text: 'uh' }, brothers]).extra).toHaveLength(1);
  });
});

type Heard = Parameters<typeof heardRight>[1][number];
