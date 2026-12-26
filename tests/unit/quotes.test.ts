import { expect, it } from 'vitest';
import { withQuotes } from '../../worker/make/quotes.ts';

it.each([
  ['"Oh dear!" she said.', '“Oh dear!” she said.'],
  ['उसने कहा, "मुझे देर हो जाएगी!"', 'उसने कहा, “मुझे देर हो जाएगी!”'],
  ['वह बोली,"हाँ।"', 'वह बोली,“हाँ।”'],
  // One end of a longer speech.
  ['"मैं कल आऊँगा।', '“मैं कल आऊँगा।'],
  ['फिर मिलेंगे।"', 'फिर मिलेंगे।”'],
  ['वह चुप रहा। "', 'वह चुप रहा। ”'],
  [`A girl's name isn't "Dinah".`, 'A girl’s name isn’t “Dinah”.'],
  [`"She said 'no' twice," he told me.`, '“She said ‘no’ twice,” he told me.'],
  [`"'Tis late," he said (or "nearly").`, '“‘Tis late,” he said (or “nearly”).'],
  ['“Already right,” she said.', '“Already right,” she said.'],
])('prints %s as a book does', (straight, printed) => {
  expect(withQuotes(straight)).toBe(printed);
});
