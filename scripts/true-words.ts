// The words of a storyteller's script, at the times when they were heard. Speech to text misspells names, and the
// captions, the scenes and every translation are made from its words. Of a script we know what was said.
import type { Word } from '../shared/telling.ts';
import { spread } from '../worker/make/sentences.ts';

/** A line of the script, and where it is in the recording, in seconds. */
export type SpokenLine = { text: string; from: number; to: number };

/** When at least this much of a word was heard, its time is sure. The others share the time between those. */
const SURE = 0.6;

export const trueWords = (lines: SpokenLine[], heard: Word[]): Word[] =>
  lines.flatMap((line) =>
    inLine(
      line,
      heard.filter(({ s, e }) => s + e >= line.from * 2 && s + e < line.to * 2),
    ),
  );

type Letter = { letter: string; word: number; from: number; to: number };

function inLine({ text, from, to }: SpokenLine, heard: Word[]): Word[] {
  const said = text.split(' ');
  const letters = lettersOf(said.map((w) => ({ w, s: 0, e: 0 })));
  const pairs = matched(letters, lettersOf(heard));
  const times = said.map((_, i) => {
    const mine = pairs.filter(([{ word }]) => word === i);
    const isSure = mine.length > 0 && mine.length >= letters.filter(({ word }) => word === i).length * SURE;
    return isSure ? { s: mine[0]?.[1].from ?? from, e: mine.at(-1)?.[1].to ?? to } : null;
  });

  const words: Word[] = [];
  while (words.length < said.length) {
    const [i, time] = [words.length, times[words.length]];
    if (time) {
      words.push({ w: said[i] ?? '', ...time });
      continue;
    }
    const next = times.findIndex((time, j) => j > i && time);
    const until = next < 0 ? said.length : next;
    const start = words.at(-1)?.e ?? from;
    words.push(...spread(said.slice(i, until).join(' '), start, Math.max(start, times[until]?.s ?? to)));
  }
  return words;
}

/** Each letter with its part of the time of its word. Signs that sound the same, or say nothing, make no difference. */
const lettersOf = (words: Word[]): Letter[] =>
  words.flatMap(({ w, s, e }, word) => {
    const letters = [
      ...w
        .normalize('NFD')
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]|[\u093c\u09bc]/gu, ''),
    ];
    const each = (e - s) / letters.length;
    return letters.map((letter, i) => ({ letter, word, from: s + i * each, to: s + (i + 1) * each }));
  });

/** The longest row of letters that both have in the same order. */
function matched(said: Letter[], heard: Letter[]): [Letter, Letter][] {
  const same = (i: number, j: number) => said[i]?.letter === heard[j]?.letter;
  const rows = [new Array<number>(heard.length + 1).fill(0)];
  const longest = (i: number, j: number) => rows[said.length - i]?.[j] ?? 0;
  for (let i = said.length - 1; i >= 0; i--) {
    const row = new Array<number>(heard.length + 1).fill(0);
    for (let j = heard.length - 1; j >= 0; j--) {
      row[j] = same(i, j) ? longest(i + 1, j + 1) + 1 : Math.max(longest(i + 1, j), row[j + 1] ?? 0);
    }
    rows.push(row);
  }
  const pairs: [Letter, Letter][] = [];
  let [i, j] = [0, 0];
  while (i < said.length && j < heard.length) {
    const [mine, theirs] = [said[i], heard[j]];
    if (mine && theirs && same(i, j)) {
      pairs.push([mine, theirs]);
      [i, j] = [i + 1, j + 1];
    } else if (longest(i + 1, j) >= longest(i, j + 1)) i++;
    else j++;
  }
  return pairs;
}
