import { describe, expect, it } from 'vitest';
import { type Block, sentencesOf } from '../../shared/book.ts';
import { type Breath, breathAt, breathsOf, type Paragraph } from '../../shared/breaths.ts';
import alice from '../../stories/alice/chapter-1.json' with { type: 'json' };

const placed = (blocks: string[][]): Paragraph[] =>
  blocks.map((sentences, block) => ({ at: [block, 0], sentences }));
const LONG = `${'On and on it went, '.repeat(10)}and then it ended. `;
/** Where each begins, and what it says. */
const textIn = ({ pieces }: Breath) => pieces.map(({ text }) => text).join('');
const startOf = ({ pieces }: Breath) => pieces[0]?.at.join('.');

describe('what a voice says in one go', () => {
  it('is several sentences when they are short, and never of two paragraphs', () => {
    const breaths = breathsOf(placed([['Down. ', 'Down. ', LONG, 'Up. ', 'Up.'], ['Out.']]));
    expect(breaths.map(({ pieces }) => pieces.map(({ at }) => at.join('.')))).toEqual([
      ['0.0.0', '0.1.0', '0.2.0'],
      ['0.3.0', '0.4.0'],
      ['1.0.0'],
    ]);
  });

  it('leaves out what has no words', () => {
    const breaths = breathsOf(placed([['One.'], ['* * *'], ['“…” ', 'Two.']]));
    expect(breaths.map(startOf)).toEqual(['0.0.0', '2.1.0']);
  });

  it('is found by any place in it, or before it', () => {
    const breaths = breathsOf(placed([['Down. ', 'Down. ', LONG, 'Up.'], ['* * *'], ['Out.']]));
    expect(breathAt(breaths, [0, 1, 0])).toBe(0);
    expect(breathAt(breaths, [1, 0, 0])).toBe(2);
    // After the last sentence of a section.
    expect(breathAt(breaths, [2, 1, 0])).toBe(-1);
  });

  it('says every word of a real chapter once, and little enough to begin soon', () => {
    const blocks = alice.blocks as Block[];
    const all = breathsOf(
      blocks.map((block, i) => ({ at: [i, 0], sentences: sentencesOf(block), who: block.who })),
    );
    const words = (text: string) => text.match(/\p{L}+/gu);
    expect(words(all.map(textIn).join(' '))).toEqual(words(blocks.map(({ t }) => t).join(' ')));
    // Lewis Carroll writes long sentences.
    const lengths = all.map((breath) => textIn(breath).length);
    expect(lengths.filter((length) => length > 600).length).toBeLessThan(all.length / 10);
    expect(Math.max(...lengths)).toBeLessThan(2400);
  });
});

describe('a long sentence', () => {
  const partsOf = (text: string) =>
    breathsOf(placed([[text]])).map((breath) => [startOf(breath), textIn(breath)]);

  it('is said in parts, cut where something new begins, or after a comma', () => {
    const first = `${'It went on and on '.repeat(8)}until it stopped; `;
    const second = `${'then it went on, '.repeat(16)}`;
    const rest = `${'and nobody knew why '.repeat(8)}at all.`;
    const parts = partsOf(first + second + rest);
    expect(parts[0]).toEqual(['0.0.0', first]);
    expect(parts.map(([, text]) => text).join('')).toBe(first + second + rest);
    for (const [, text = ''] of parts.slice(0, -1)) expect(text).toMatch(/[;,] $/);
    for (const [, text = ''] of parts) expect(text.length).toBeGreaterThanOrEqual(120);
    expect(parts[1]?.[0]).toBe(`0.0.${first.length}`);
  });

  it('stays whole when there is nowhere to breathe, or it isn’t long', () => {
    for (const text of ['word '.repeat(90), `${'a, '.repeat(80)}`]) expect(partsOf(text)).toHaveLength(1);
  });
});

describe('a voice for each of them', () => {
  const said = (sentences: string[], who: string[]) =>
    breathsOf([{ at: [3, 0], sentences, who }]).map((breath) => [
      breath.who ?? 'narrator',
      startOf(breath),
      textIn(breath),
    ]);

  it('is found by any word that it says', () => {
    const breaths = breathsOf([
      { at: [3, 0], sentences: ['“Who?” said Alice; “not me.” '], who: ['Alice', 'Alice'] },
    ]);
    expect([0, 8, 21].map((letter) => breathAt(breaths, [3, 0, letter]))).toEqual([0, 1, 2]);
  });

  it('begins and ends in the middle of a sentence', () => {
    expect(said(['“Oh! ', 'Who?” said Alice; “not me.” ', 'She ran.'], ['Alice', 'Alice'])).toEqual([
      ['Alice', '3.0.0', '“Oh! Who?”'],
      ['narrator', '3.1.5', ' said Alice; '],
      ['Alice', '3.1.18', '“not me.”'],
      ['narrator', '3.2.0', 'She ran.'],
    ]);
  });

  it('leaves out a name that only a play needs', () => {
    expect(said(['मीर—चलिए। ', 'आइए।'], ['Meer', 'Meer'])).toEqual([['Meer', '3.0.4', 'चलिए। आइए।']]);
    expect(said(['मीर ने कहा—चलिए।'], ['Meer'])).toEqual([
      ['narrator', '3.0.0', 'मीर ने कहा—'],
      ['Meer', '3.0.11', 'चलिए।'],
    ]);
  });

  it('is the narrator for a sign, and wherever a translation has other quotation marks', () => {
    expect(said(['It said “EAT ME” in red.'], [''])).toEqual([
      ['narrator', '3.0.0', 'It said “EAT ME” in red.'],
    ]);
    expect(said(['“Oh,” she said, “no.”'], ['Alice'])).toEqual([
      ['narrator', '3.0.0', '“Oh,” she said, “no.”'],
    ]);
  });
});
