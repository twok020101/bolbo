// Tries every language of shared/languages.ts on real Sarvam: one telling of an AI storyteller is translated the way the
// captions are, said in the storyteller's voice, and written down again by speech to text. Costs about Rs 25 for all.
//   node --env-file=.env scripts/try-languages.ts <folder> [zoya [pa od]]
// Listen to <folder>/<storyteller>-<language>.mp3, and read what is beside it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isLanguage, LANGUAGES } from '../shared/languages.ts';
import { languageIn } from '../worker/make/language.ts';
import { cutMp3, joinMp3s, secondsOfSound } from '../worker/mp3.ts';
import { askInLines, MODELS, readAloud, transcribe } from '../worker/paid/sarvam.ts';
import { howToCaption } from '../worker/prompts.ts';
import { keyOf } from './looks.ts';
import { likeness, tellers, withoutMarks } from './tellers.ts';

const [folder = '', name = 'tara-nani', ...only] = process.argv.slice(2);
const teller = tellers.find(({ ai }) => ai === name);
const script = teller?.tellings[0];
if (!folder || !script) throw new Error('Name a folder for the results, and one of the storytellers.');
mkdirSync(folder, { recursive: true });

const PIECE = 28;
const ticket = () => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });
const lines = [...script.lines, ...script.answer].map(withoutMarks);

for (const lang of Object.keys(LANGUAGES).filter(isLanguage)) {
  if (teller.lang.startsWith(`${lang}-`) || (only.length && !only.includes(lang))) continue;
  try {
    const answer = await askInLines(ticket(), MODELS[0], howToCaption(lines, lang, []));
    const said = answer.map((line, i) => line ?? lines[i] ?? '');
    const clips: ArrayBuffer[] = [];
    for (const line of said)
      clips.push(await readAloud(ticket(), line, languageIn(lang, line), { speaker: teller.voice }));
    let secs = 0;
    const placed = clips.map((mp3) => {
      const at = secs;
      secs += secondsOfSound(mp3) + 0.35;
      return { at, mp3 };
    });
    const voice = joinMp3s(placed, secs);
    if (!voice) throw new Error('No sound came back');
    let heard = '';
    for (let from = 0; from < secs; from += PIECE) {
      const piece = cutMp3(new Uint8Array(voice), from, PIECE);
      if (!piece?.byteLength) continue;
      heard += ` ${(await transcribe(ticket(), piece, 'codemix', [])).map(({ text }) => text).join(' ')}`;
    }
    const file = join(folder, `${name}-${lang}`);
    writeFileSync(`${file}.mp3`, new Uint8Array(voice));
    writeFileSync(
      `${file}.txt`,
      `${said.map((line, i) => `${lines[i]}\n${line}`).join('\n\n')}\n\nHeard:${heard}\n`,
    );
    const missing = answer.filter((line) => line === null).length;
    const right = Math.round(likeness(said.join(' '), heard) * 100);
    console.log(
      `${LANGUAGES[lang].name}: ${missing} of ${lines.length} lines missing, ${secs.toFixed(0)} s, ${right}% heard right`,
    );
  } catch (error) {
    process.exitCode = 1;
    console.log(`${LANGUAGES[lang].name} FAILED. ${error}`);
  }
}
