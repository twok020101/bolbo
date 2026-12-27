import { expect, it } from 'vitest';
import { LANGUAGES } from '../../shared/languages.ts';
import { inOneText, whatHappened } from '../../worker/prompts/so-far.ts';

it('asks in the language of the page, and only about what was read', () => {
  const { system, said, answer } = whatHappened('Alice', { read: 'She fell.', last: 'She fell.' }, 'hi');
  expect(system).toContain(LANGUAGES.hi.name);
  expect(said).toEqual({ 'what they read': 'She fell.', 'the last lines': 'She fell.' });
  const hindi = {
    began: 'मैं और भाई साहब साथ रहते थे।',
    next: 'भाई साहब फ़ेल हुए और मैं पास हो गया।',
    lately: 'मैं एक पतंग के पीछे भागा।',
    now: 'अब अब भाई साहब ने मेरा हाथ पकड़ लिया है।',
  };
  expect(answer.safeParse(hindi).success).toBe(true);
  expect(inOneText(hindi)).toMatch(/भागा। अब भाई साहब ने मेरा हाथ पकड़ लिया है।$/);
  const isRefused = (lately: string) => !answer.safeParse({ ...hindi, lately }).success;
  expect(isRefused('I ran after a kite with the other boys.')).toBe(true);
  expect(isRefused('भाई साहब फ़ेल हुए और narrator पास हो गया।')).toBe(true);
  expect(isRefused('फिर एक कबूतर ने उसे')).toBe(true);
});
