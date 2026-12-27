import { expect, it } from 'vitest';
import { LANGUAGES } from '../../shared/languages.ts';
import { inOneText, whatHappened } from '../../worker/prompts/so-far.ts';

it('asks in the language of the page, and only about what was read', () => {
  const { system, said, answer } = whatHappened('Alice', { read: 'She fell.', last: 'She fell.' }, 'hi');
  expect(system).toContain(LANGUAGES.hi.name);
  expect(said).toEqual({ 'what they read': 'She fell.', 'the last lines': 'She fell.' });
  const hindi = {
    i_am: 'छोटा भाई',
    began: 'दो भाई साथ रहते थे।',
    went_on: 'बड़े भाई फ़ेल हुए और narrator पास हो गया।',
    now: 'अब वे पतंग के पीछे भाग रहे हैं।',
  };
  expect(answer.safeParse(hindi).success).toBe(true);
  expect(inOneText(hindi)).toBe(
    'दो भाई साथ रहते थे। बड़े भाई फ़ेल हुए और छोटा भाई पास हो गया। अब वे पतंग के पीछे भाग रहे हैं।',
  );
  expect(answer.safeParse({ ...hindi, now: 'Now they run after a kite.' }).success).toBe(false);
  expect(answer.safeParse({ ...hindi, went_on: 'फिर एक कबूतर ने उसे' }).success).toBe(false);
});
