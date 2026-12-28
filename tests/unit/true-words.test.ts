import { expect, it } from 'vitest';
import { trueWords } from '../../scripts/true-words.ts';
import type { Word } from '../../shared/telling.ts';

/** One word each half second, from `at`. */
const heard = (text: string, at = 0): Word[] =>
  text.split(' ').map((w, i) => ({ w, s: at + i / 2, e: at + i / 2 + 0.4 }));
const shown = (words: Word[]) => words.map(({ w, s, e }) => `${w} ${s.toFixed(1)}-${e.toFixed(1)}`);

it('keeps the times of what was heard, with the spelling and the marks of the script', () => {
  const line = { text: 'Phatik sat down, and laughed!', from: 0, to: 2.5 };
  expect(shown(trueWords([line], heard('fatik sat down and laughed')))).toEqual([
    ...['Phatik 0.1-0.4', 'sat 0.5-0.9', 'down, 1.0-1.4', 'and 1.5-1.9', 'laughed! 2.0-2.4'],
  ]);
});

it('gives a word that was heard as something else the time that is left for it', () => {
  const line = { text: 'তখন ফটিক বলল, চল!', from: 0, to: 2 };
  expect(shown(trueWords([line], heard('তখন Biskard বলল চল')))).toEqual([
    ...['তখন 0.0-0.4', 'ফটিক 0.4-1.0', 'বলল, 1.0-1.4', 'চল! 1.5-1.9'],
  ]);
});

it('knows a word that was heard in two parts, or two that were heard as one', () => {
  const lines = [{ text: 'फिरसे चल पड़ा', from: 0, to: 2 }];
  expect(shown(trueWords(lines, heard('फिर से चलपड़ा')))).toEqual([
    ...['फिरसे 0.0-0.9', 'चल 1.0-1.2', 'पड़ा 1.2-1.4'],
  ]);
});

it('never takes a time from another line, and still shows a line that nobody understood', () => {
  const lines = [
    { text: 'one two', from: 0, to: 1.2 },
    { text: 'drum drum', from: 1.4, to: 2.4 },
    { text: 'one two', from: 3, to: 4 },
  ];
  const words = trueWords(lines, [...heard('one two'), ...heard('one two', 3)]);
  expect(shown(words)).toEqual([
    ...['one 0.0-0.4', 'two 0.5-0.9', 'drum 1.4-1.9', 'drum 1.9-2.4', 'one 3.0-3.4', 'two 3.5-3.9'],
  ]);
});
