import { expect, it } from 'vitest';
import { LANGUAGES } from '../../shared/languages.ts';
import { whatHappened } from '../../worker/prompts/so-far.ts';

it('asks in the language of the page, and only about what was read', () => {
  const { system, said, answer } = whatHappened('Alice', { read: 'She fell.', last: 'She fell.' }, 'hi');
  expect(system).toContain(LANGUAGES.hi.name);
  expect(said).toEqual({ 'what they read': 'She fell.', 'the last lines': 'She fell.' });
  const hindi = { before: 'ऐलिस एक गड्ढे में गिर गई।', now: 'अब वह नीचे पहुँच गई है।' };
  expect(answer.safeParse(hindi).success).toBe(true);
  expect(answer.safeParse({ ...hindi, now: 'Now she is at the bottom.' }).success).toBe(false);
  expect(answer.safeParse({ ...hindi, now: 'अब narrator नीचे पहुँच गया है।' }).success).toBe(false);
  expect(answer.safeParse({ ...hindi, now: 'अब वह NASA के दफ़्तर में है।' }).success).toBe(true);
});
