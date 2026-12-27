import { expect, it } from 'vitest';
import { isSpelledOut } from '../../scripts/spelled-out.ts';

it.each([
  ['Five attempts have been made.', 'फाइव अटेम्प्ट्स हैव बीन मेड.', true],
  ['Five attempts have been made.', 'पाँच बार कोशिश की जा चुकी है।', false],
  ['We were both in the photograph.', 'வீ வேர் போத் இன் த போட்டோகிராப்.', true],
  ['We were both in the photograph.', 'நாங்கள் இருவரும் அந்தப் புகைப்படத்தில் இருந்தோம்.', false],
  // Too short to tell.
  ['Stolen.', 'स्टोलन.', false],
])('sees whether “%s” was only spelled as “%s”', (english, said, isSpelled) => {
  expect(isSpelledOut(english, said)).toBe(isSpelled);
});
