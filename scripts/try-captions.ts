// Translates what the AI storytellers say with the real Sarvam, once and in one go, the way the app asks for captions.
// Run it before a change of that question goes live. Costs about 5 paise for each.
//   node --env-file=.env scripts/try-captions.ts <folder> [en hi pa …]
// It says how often a sentence was split or joined, which makes the app ask again in halves. Then read
// <folder>/<language>.txt: under each sentence stands its translation.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isLanguage } from '../shared/languages.ts';
import type { Cue } from '../shared/story.ts';
import { CAPTION_WORDS, splitSentences, spread } from '../worker/make/sentences.ts';
import { askInLines, MODELS } from '../worker/paid/sarvam.ts';
import { howToCaption } from '../worker/prompts.ts';
import { keyOf } from './looks.ts';
import { type Script, tellers, withoutMarks } from './tellers.ts';

const [folder = '', ...langs] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });

const ticket = () => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });
const AT_ONCE = 3;
/** Only its sentences matter here, not when they are said. */
const SECS = 60;

/** A section that we retold has them in part-N.json, all others in cue-N.json. */
function namesIn({ story, part }: Script): string[] {
  const file = (kind: string) => new URL(`../stories/${story}/${kind}-${part}.json`, import.meta.url);
  const cue: Cue = JSON.parse(readFileSync(existsSync(file('part')) ? file('part') : file('cue'), 'utf8'));
  return cue.names;
}

for (const lang of (langs.length ? langs : ['en', 'hi']).filter(isLanguage)) {
  const scripts = tellers
    .filter((teller) => !teller.lang.startsWith(`${lang}-`))
    .flatMap(({ ai, tellings }) =>
      tellings.map((script) => ({ name: `${ai} ${script.story} ${script.part}`, script })),
    );
  const counts = { right: 0, 'out of step': 0, 'missing a line': 0, failed: 0 };
  const pages: string[] = [];
  const left = scripts.entries();
  const work = async () => {
    for (const [i, { name, script }] of left) {
      const said = [...script.lines, ...script.answer].map(withoutMarks).join(' ');
      const lines = splitSentences(spread(said, 0, SECS), CAPTION_WORDS).map(({ text }) => text);
      const answer = await askInLines(ticket(), MODELS[0], howToCaption(lines, lang, namesIn(script))).catch(
        () => null,
      );
      const result = !answer
        ? 'failed'
        : answer.at(-1) === null
          ? 'out of step'
          : answer.includes(null)
            ? 'missing a line'
            : 'right';
      counts[result]++;
      const pairs = lines.map((line, i) => `${line}\n${answer?.[i] ?? '—'}`);
      pages[i] = `## ${name}: ${result}\n\n${pairs.join('\n\n')}\n`;
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  writeFileSync(join(folder, `${lang}.txt`), pages.join('\n'));
  console.log(`${lang}: ${JSON.stringify(counts)}`);
}
