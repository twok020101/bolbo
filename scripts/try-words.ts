// Asks the real Sarvam what hard words from the books mean, in several languages, the way the app does. Run it before a
// change of that question goes live, and read what comes back. About Rs 2 for all.
//   node --env-file=.env scripts/try-words.ts <folder> [ta bn] [x10]
// <folder>/words.md has a table for each language: the word, its sentence, and what 105B said.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chapterOf, sentencesOf } from '../shared/book.ts';
import { isLanguage, LANGUAGES, type Language } from '../shared/languages.ts';
import { ask, MODELS } from '../worker/paid/sarvam.ts';
import type { Ticket } from '../worker/paid/ticket.ts';
import { whatItMeans } from '../worker/prompts.ts';
import { Refused } from '../worker/refused.ts';
import { readBlocks, readBook } from './book-files.ts';
import { keyOf } from './looks.ts';
import { patiently } from './patiently.ts';
import { ways } from './tmp-word-ways.ts';

/** Verbs whose sense hangs on the sentence, old things, and Urdu and Persian in a Hindi book. */
const WORDS: Record<string, string[]> = {
  'alice-1': ['peeped', 'waistcoat-pocket', 'hedge', 'daisy-chain', 'curiosity', 'marmalade', 'curtsey'],
  'alice-7': ['dormouse', 'civil', 'sulkily'],
  'sherlock-holmes-1': ['eclipses', 'abhorrent', 'gibe', 'brougham', 'vizard', 'seized'],
  'time-machine-1': ['recondite', 'incandescent', 'twinkled'],
  'shatranj-ke-khiladi-1': ['विलासिता', 'बिसात', 'बटेर', 'मुहरे'],
  'bade-bhai-sahab-original-1': ['तालीम', 'निपुण', 'अव्वल', 'फटकार'],
};

const [folder = '', ...only] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });
const chosen = only.filter(isLanguage);
const languages: Language[] = chosen.length ? chosen : ['hi', 'ta', 'bn', 'te', 'pa', 'od'];
const most = Number(only.find((word) => /^x\d+$/.test(word))?.slice(1) ?? 99);

const ticket = (): Ticket => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });

const way = ways[process.env.WAY ?? ''];
type Asked = { word: string; sentence: string; title: string; of: Language };
const asked: Asked[] = Object.entries(WORDS).flatMap(([place, words]) => {
  const [, id = '', chapter = ''] = place.match(/^(.+)-(\d+)$/) ?? [];
  const book = readBook(id);
  const title = book ? `${book.title.en}, by ${book.author.en}` : '';
  const of: Language = book?.lang === 'en' ? 'en' : 'hi';
  const sentences = readBlocks(id, chapterOf(Number(chapter) * 100)).flatMap(sentencesOf);
  return words.flatMap((word) => {
    const sentence = sentences.find((one) =>
      new RegExp(`(?<![\\p{L}\\p{M}])${word}(?![\\p{L}\\p{M}])`, 'iu').test(one),
    );
    if (!sentence) console.log(`${word} isn't in ${place}`);
    return sentence ? [{ word, sentence: sentence.trim().slice(0, 1000), title, of }] : [];
  });
});

async function answerTo({ word, sentence, title, of }: Asked, lang: Language): Promise<string> {
  for (const model of MODELS)
    try {
      const answer = await patiently(() =>
        ask(
          ticket(),
          model,
          way ? way({ word, sentence, lang, title, of }) : whatItMeans(word, sentence, lang),
        ),
      );
      return `${Object.values(answer).join(' → ')}${model === MODELS[0] ? '' : ' (the other model)'}`;
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
    }
  return 'NOTHING';
}

const jobs = languages.flatMap((lang) => asked.slice(0, most).map((one) => ({ lang, one, said: '' })));
const waiting = [...jobs];
const work = async () => {
  for (let job = waiting.shift(); job; job = waiting.shift()) job.said = await answerTo(job.one, job.lang);
};
await Promise.all([work(), work(), work(), work()]);

const tables = languages.map((lang) => {
  const rows = jobs.filter((job) => job.lang === lang).map(({ one, said }) => `| ${one.word} | ${said} |`);
  return `## ${LANGUAGES[lang].name}\n\n| Word | A word in its place → what it means |\n| --- | --- |\n${rows.join('\n')}`;
});
const where = asked.map(({ word, sentence }) => `- **${word}**: ${sentence}`).join('\n');
writeFileSync(join(folder, 'words.md'), `${tables.join('\n\n')}\n\n## The sentences\n\n${where}\n`);
console.log(
  `${jobs.length} asked, ${jobs.filter(({ said }) => said === 'NOTHING').length} without an answer`,
);
