import { describe, expect, it } from 'vitest';
import { newThinner, toWhole } from '../../web/audio/samples.ts';
import { lettersOf, newFollower } from '../../web/book/follow.ts';

const alice =
  'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do: once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it.'.split(
    ' ',
  );
const at = (word: string) => alice.indexOf(word);

/** The words that are lit while someone says this, one more word each time. */
function said(follower: ReturnType<typeof newFollower>, text: string): number {
  let next = 0;
  let heard = '';
  for (const word of text.split(' ')) {
    heard = `${heard} ${word}`.trim();
    next = follower.hear(heard);
  }
  follower.rest();
  return next;
}

describe('following someone who reads aloud', () => {
  it('comes along word by word', () => {
    const follower = newFollower(alice);
    let heard = '';
    for (const [i, word] of alice.entries()) {
      heard += ` ${word}`;
      expect(follower.hear(heard), word).toBe(i + 1);
    }
  });

  it('moves on when most of a word has been said', () => {
    const follower = newFollower(alice);
    expect(follower.hear('Alice was beg')).toBe(2);
    expect(follower.hear('Alice was beginn')).toBe(3);
  });

  it('does not mind words that were heard wrongly', () => {
    const follower = newFollower(alice);
    expect(said(follower, 'Alis was begining to get wary tired')).toBe(at('of'));
    expect(said(follower, 'off siting by her cister on the bank')).toBe(at('bank,') + 1);
  });

  it('stays where it is when they say something else', () => {
    const follower = newFollower(alice);
    said(follower, 'Alice was beginning to get');
    expect(said(follower, 'mummy can I have some water please')).toBe(at('very'));
    expect(said(follower, 'very tired')).toBe(at('of'));
  });

  it('takes a word that is said twice for one', () => {
    const follower = newFollower(alice);
    expect(said(follower, 'Alice was was beginning beginning to')).toBe(at('get'));
  });

  it('goes back and on with them', () => {
    const follower = newFollower(alice);
    said(follower, 'Alice was beginning to get very tired of sitting by her sister');
    expect(said(follower, 'Alice was beginning to get very tired')).toBe(at('of'));
    expect(said(follower, 'nothing to do once or twice she had')).toBe(at('peeped'));
  });

  it('finds them soon when they leave out a line', () => {
    const follower = newFollower(alice);
    follower.hear('Alice was beginning to get very tired of sitting');
    const heard = 'Alice was beginning to get very tired of sitting nothing to do once or twice';
    expect(follower.hear(heard)).toBe(at('she'));
  });

  it('stays at the nearest place when the page says the same thing again', () => {
    const line = 'the wheels on the bus go round and round';
    const song = `${line} all day long and then ${line} all through the town`.split(' ');
    const follower = newFollower(song);
    let heard = '';
    for (const [i, word] of song.entries()) {
      heard += ` ${word}`;
      expect(follower.hear(heard), `${i} ${word}`).toBe(i + 1);
    }
  });

  it('is not led astray by a short word that stands elsewhere too', () => {
    const follower = newFollower(alice);
    said(follower, 'Alice was beginning to get very tired of');
    expect(follower.hear('her')).toBeLessThanOrEqual(at('her') + 1);
    expect(follower.hear('')).toBeLessThanOrEqual(at('her') + 1);
  });

  it('begins where they do', () => {
    expect(newFollower(alice, at('once')).hear('once or')).toBe(at('twice'));
  });

  it('knows letters that are written in two ways', () => {
    expect(lettersOf('क़लम')).toEqual(lettersOf('कलम'));
    expect(lettersOf('चाँद,')).toEqual(lettersOf('चांद'));
    expect(lettersOf('“Oh dear!”')).toEqual([...'ohdear']);
  });
});

describe('the sound that is sent', () => {
  it('has a third of the samples, over all pieces together', () => {
    const thin = newThinner(48_000, 16_000);
    const made = [128, 128, 128, 128, 128, 128].flatMap((size) => thin(new Float32Array(size).fill(0.5)));
    expect(made).toHaveLength(256);
    expect(new Set(made)).toEqual(new Set([0.5]));
  });

  it('keeps time when the numbers do not divide', () => {
    const thin = newThinner(44_100, 16_000);
    let made = 0;
    for (let i = 0; i < 441; i++) made += thin(new Float32Array(100)).length;
    expect(Math.abs(made - 16_000)).toBeLessThanOrEqual(1);
  });

  it('never leaves the numbers that fit', () => {
    expect([toWhole(2), toWhole(-2), toWhole(0)]).toEqual([32767, -32767, 0]);
  });
});
