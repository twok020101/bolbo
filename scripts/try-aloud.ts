// Reads the start of a section aloud with the real Sarvam, as the app does, and lets Saaras write down when each word was
// said. The app works those times out from the sound alone, so this shows how far off its lights are. Needs ffmpeg, or a
// Mac. About Rs 2 for each language.
//   node --env-file=.env scripts/try-aloud.ts <folder> [alice-101] [en hi ta] [x8] [voice=roopa_hi_narration]
// Then listen to <folder>/<book>-<section>-<language>-<number>.mp3.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chapterOf, sectionOf } from '../shared/book.ts';
import { breathsOf } from '../shared/breaths.ts';
import { isLanguage, type Language } from '../shared/languages.ts';
import { heardIn, timesOf, wordsOf } from '../web/book/timing.ts';
import { languageIn } from '../worker/make/language.ts';
import { linesOf, piecesOf, textOf } from '../worker/make/lines.ts';
import { paragraphsOf, voiceFor, wordsIn } from '../worker/make/narrator.ts';
import { askInLines, MODELS, readAloud, transcribe } from '../worker/paid/sarvam.ts';
import { howToSayIt } from '../worker/prompts.ts';
import { readBlocks, readBook } from './book-files.ts';
import { keyOf } from './looks.ts';

const RATE = 24_000;
const [folder = '', ...only] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the sound.');
mkdirSync(folder, { recursive: true });
const languages = only.filter(isLanguage);
const sections = only.filter((word) => /-\d+$/.test(word));
const most = Number(only.find((word) => /^x\d+$/.test(word))?.slice(1) ?? 5);
const voice = only.find((word) => word.startsWith('voice='))?.slice('voice='.length);

const ticket = () => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });

/** The samples of a sound file. macOS can do it too, without ffmpeg. */
function samplesOf(mp3: string): Float32Array {
  const wav = `${mp3}.wav`;
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp3, '-ar', `${RATE}`, '-ac', '1', wav]);
  } catch {
    execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${RATE}`, '-c', '1', mp3, wav]);
  }
  const file = readFileSync(wav);
  const from = file.indexOf('data') + 8;
  return Float32Array.from(
    { length: Math.floor((file.length - from) / 2) },
    (_, i) => file.readInt16LE(from + i * 2) / 32768,
  );
}

const plain = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/** For every word that both know, how much too early or too late ours is. In seconds. */
function errorsOf(ours: { text: string; s: number }[], heard: { text: string; start: number | null }[]) {
  const errors: number[] = [];
  let next = 0;
  for (const { text, s } of ours) {
    const found = heard.findIndex((word, i) => i >= next && i < next + 6 && plain(word.text) === plain(text));
    const start = heard[found]?.start;
    if (found < 0 || start === null || start === undefined) continue;
    next = found + 1;
    errors.push(s - start);
  }
  return errors;
}

for (const name of sections.length ? sections : ['alice-101', 'bade-bhai-sahab-original-101']) {
  const [, id = '', n = ''] = name.match(/^(.+)-(\d+)$/) ?? [];
  const book = readBook(id);
  const section = book && sectionOf(book, Number(n));
  if (!book || !section) throw new Error(`There is no section ${name}.`);
  const chapter = { blocks: readBlocks(id, chapterOf(section.n)) };
  const original = textOf(book, section, chapter);
  const who = chapter.blocks.slice(section.from[0]).map((block) => block.who);

  for (const lang of languages.length ? languages : [book.lang as Language]) {
    let blocks = original;
    if (lang !== book.lang) {
      const [piece = []] = piecesOf(linesOf(original));
      const said = await askInLines(
        ticket(),
        MODELS[0],
        howToSayIt(piece, lang, { title: book.title.en, before: [] }),
      );
      const translated = said.values();
      blocks = original
        .slice(0, piece.at(-1)?.block)
        .map((sentences) => sentences.map((sentence) => `${translated.next().value ?? sentence} `));
    }
    const all: number[] = [];
    const breaths = breathsOf(paragraphsOf({ from: section.from, blocks, who })).slice(0, most);
    for (const [i, breath] of breaths.entries()) {
      const text = wordsIn(breath);
      const speaker = voice ?? voiceFor(id, lang, breath.who);
      const start = Date.now();
      const mp3 = await readAloud(ticket(), text, languageIn(lang, text), { speaker });
      const waited = Date.now() - start;
      const file = join(folder, `${name}-${lang}-${i}.mp3`);
      writeFileSync(file, new Uint8Array(mp3));
      const sound = heardIn(samplesOf(file), RATE);
      const words = wordsOf(text).map(({ text }) => text);
      const times = timesOf(words, sound);
      const heard = sound.to < 29 ? await transcribe(ticket(), mp3, 'verbatim', []) : [];
      const errors = errorsOf(
        words.map((text, w) => ({ text, s: times[w] ?? 0 })),
        heard,
      );
      all.push(...errors);
      const worst = errors.reduce((most, error) => (Math.abs(error) > Math.abs(most) ? error : most), 0);
      console.log(
        `${name} ${lang} ${i}, ${speaker}: ${text.length} letters in ${waited} ms, ${sound.to.toFixed(1)} s, ${sound.rests.length} rests, ${errors.length} of ${words.length} words compared, worst ${worst.toFixed(2)} s`,
      );
    }
    const sizes = all.map(Math.abs).sort((a, b) => a - b);
    const at = (share: number) => (sizes[Math.floor(sizes.length * share)] ?? 0).toFixed(2);
    console.log(`${name} ${lang}: half within ${at(0.5)} s, nine of ten within ${at(0.9)} s\n`);
  }
}
