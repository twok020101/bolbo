import { expect, it } from 'vitest';
import { bitsOf } from '../../web/stories.ts';

it('leaves a paragraph without marks whole', () => {
  expect(bitsOf('“कहाँ थे?”')).toEqual(['“कहाँ थे?”']);
});

it('finds every marked word, and loses nothing around it', () => {
  expect(bitsOf('{दरजे|क्लास} में {प्रथम|पहले नंबर पर} आया।')).toEqual([
    { word: 'दरजे', meaning: 'क्लास' },
    ' में ',
    { word: 'प्रथम', meaning: 'पहले नंबर पर' },
    ' आया।',
  ]);
});

it('keeps what touches a marked word with it', () => {
  expect(bitsOf('go home and play {gulli-danda|a street game with two sticks}!” I cry.')).toEqual([
    'go home and play ',
    { word: 'gulli-danda', meaning: 'a street game with two sticks', after: '!”' },
    ' I cry.',
  ]);
});

it('takes several words with one meaning', () => {
  expect(bitsOf('a {cut kite|a kite whose string has been cut} comes')).toEqual([
    'a ',
    { word: 'cut kite', meaning: 'a kite whose string has been cut' },
    ' comes',
  ]);
});
