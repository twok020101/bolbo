import { expect, it } from 'vitest';
import type { Language } from '../../shared/languages.ts';
import { inOwnLetters } from '../../worker/make/letters.ts';

it.each<[Language, wrong: string, right: string]>([
  ['te', 'एलिस ఒడ్డున కూర్చుంది।', 'ఏలిస ఒడ్డున కూర్చుంది।'],
  ['te', 'ఎల్िస', 'ఎలిస'],
  ['te', 'अरे बाप रे!', 'అరే బాప రే!'],
  ['bn', 'মোহरे', 'মোহরে'],
  ['pa', 'ਦਸਤਰਖ्वान', 'ਦਸਤਰਖ੍ਵਾਨ'],
  ['od', 'କୋକାईନ', 'କୋକାଈନ'],
  ['ta', 'खरगोश', 'கரகோஶ'],
  ['bn', 'वह', 'বহ'],
  ['ml', 'मुँह', 'മുംഹ'],
  ['te', 'ख़रगोश', 'ఖరగోశ'],
  ['en', 'He was seventeen।', 'He was seventeen.'],
])('in %s puts %s into its own letters', (lang, wrong, right) => {
  expect(inOwnLetters(lang, wrong)).toBe(right);
});

it('leaves alone what is right, and what is not Indian', () => {
  for (const [lang, text] of [
    ['hi', 'ख़रगोश ने ज़ोर से कहा, “ओह!”'],
    ['pa', 'ਖ਼ਰਗੋਸ਼ (White Rabbit)।'],
    ['en', 'The word मुरब्बा means jam.'],
  ] as const)
    expect(inOwnLetters(lang, text)).toBe(text);
});
