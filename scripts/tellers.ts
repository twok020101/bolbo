// Our AI storytellers: who they are and what they say. The scripts are in tellers/, one file for each.
import { readdirSync } from 'node:fs';
import { z } from 'zod';
import { read } from './looks.ts';

/** One request to the voice holds at most this many letters, with its marks. */
const LINE_LETTERS = 500;
/** `<happy>` sets how the next sentence is said, and `[LAUGH]` is a sound. Any other mark would be read aloud. */
const MARKS = /<\/?(happy|sad|angry|fear|confused|whisper|shout)>|\[(LAUGH|CRY|SIGH|COUGH)\]/g;

/** What is really said, for a voice that doesn't act, and to compare with what was heard. */
export const withoutMarks = (line: string) => line.replace(MARKS, '').replace(/\s+/g, ' ').trim();

const Line = z
  .string()
  .min(1)
  .max(LINE_LETTERS)
  .refine((line) => !/[<>[\]]/.test(withoutMarks(line)), 'has a mark that would be read aloud');

const Script = z.strictObject({
  story: z.string(),
  part: z.int(),
  /** Each line is said on its own, so that its mark is strong, with a short pause after it. */
  lines: z.array(Line).min(1),
  /** To the question of the section. It says that a computer is talking, and names one thing that can be drawn. */
  answer: z.array(Line).min(1),
});
export type Script = z.infer<typeof Script>;

const Teller = z.strictObject({
  name: z.string().max(24),
  /** For whoever writes the next script. */
  manner: z.string(),
  /** One of Sarvam's voices. */
  voice: z.string(),
  lang: z.string(),
  tellings: z.array(Script).min(1),
});
/** `ai` is the name of the file. The app knows the storyteller by it, so it never changes. */
export type Teller = z.infer<typeof Teller> & { ai: string };

export const tellers: Teller[] = readdirSync(new URL('tellers/', import.meta.url))
  .filter((file) => file.endsWith('.json'))
  .map((file) => ({ ai: file.replace('.json', ''), ...Teller.parse(read(`./tellers/${file}`)) }));

/** Unlike in length or spelling marks, two words that sound the same are the same. */
const soundsOf = (text: string): string[] =>
  text
    .normalize('NFD')
    .toLowerCase()
    .replace(/[\u093c\u200c\u200d]/g, '')
    .replace(/\u0901/g, '\u0902')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);

/** How much of a line was heard in the right order, from 0 to 1. A word too many counts as much as one that is missing. */
export function likeness(line: string, heard: string): number {
  const [said, got] = [soundsOf(line).join(''), soundsOf(heard).join('')];
  // Letters, because "फिर से" and "फिरसे" are the same to a listener.
  let above = new Array<number>(got.length + 1).fill(0);
  for (const letter of said) {
    const row = [0];
    for (let i = 1; i <= got.length; i++) {
      row.push(letter === got[i - 1] ? (above[i - 1] ?? 0) + 1 : Math.max(above[i] ?? 0, row[i - 1] ?? 0));
    }
    above = row;
  }
  return (above.at(-1) ?? 0) / Math.max(said.length, got.length, 1);
}
