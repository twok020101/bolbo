// Sarvam voices read the beginning of a page, as readers do, and Saaras listens to them live. Shows how soon each word
// lights up after it was said, and where the light is wrong. About Rs 2 for each language.
//   node --env-file=.env scripts/try-read-aloud.ts <folder> [en hi ta …] [fast balanced]
// What was heard, and when, is kept in the folder. `again` counts it once more, for a change in web/book/follow.ts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sentencesOf } from '../shared/book.ts';
import { isLanguage, LANGUAGES, type Language } from '../shared/languages.ts';
import { newFollower } from '../web/book/follow.ts';
import { wordsOf } from '../web/book/timing.ts';
import { languageIn } from '../worker/make/language.ts';
import { voiceFor } from '../worker/make/narrator.ts';
import { askInLines, MODELS, readAloud, transcribe } from '../worker/paid/sarvam.ts';
import { howToSayIt } from '../worker/prompts.ts';
import { readBlocks } from './book-files.ts';
import { keyOf } from './looks.ts';
import { patiently } from './patiently.ts';
import { RATE, samplesOf } from './sound.ts';

const [folder = '', ...rest] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the results.');
mkdirSync(folder, { recursive: true });
const isAgain = rest.includes('again');
/** `balanced` is as right, and a little later. */
const STREAMS = ['fast', 'balanced'] as const;
type Stream = (typeof STREAMS)[number];
const some = <T>(all: readonly T[], chosen: T[]) => (chosen.length ? chosen : all);
const languages = some(Object.keys(LANGUAGES) as Language[], rest.filter(isLanguage));
const streams = some(
  STREAMS,
  STREAMS.filter((stream) => rest.includes(stream)),
);

/** Saaras listens to this many samples in a second. */
const HEARS = 16_000;
/** As the app sends them. In seconds. */
const STEP = 0.2;
/** A page of this many is said in less than the 30 seconds that Saaras takes at once. */
const WORDS = 40;

/** The words of a page, the second at which each was said, and what came back from Saaras and when. */
type Reading = {
  name: string;
  words: string[];
  said: { word: number; end: number }[];
  heard: { s: number; text: string; isLast: boolean }[];
  opened: number;
};

const ticket = () => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });
const report: string[] = [];
const note = (line: string) => {
  report.push(line);
  console.log(line);
  writeFileSync(join(folder, 'read-aloud.md'), report.join('\n'));
};

async function pageIn(lang: Language): Promise<string> {
  const isHindi = lang === 'hi' || lang === 'mr';
  const [id, chapter] = isHindi ? ['bade-bhai-sahab-original', 1] : ['alice', 1];
  const sentences = readBlocks(id, chapter)
    .filter(({ k }) => k === 'p')
    .flatMap(sentencesOf);
  const lines: string[] = [];
  for (const line of sentences) {
    if (wordsOf(lines.join(' ')).length > WORDS) break;
    lines.push(line.trim());
  }
  if (lang === 'hi' || lang === 'en') return lines.join(' ');
  const file = join(folder, `page-${lang}.txt`);
  if (existsSync(file)) return readFileSync(file, 'utf8');
  const asked = lines.map((text, sentence) => ({ block: 0, sentence, text }));
  const said = await patiently(() =>
    askInLines(ticket(), MODELS[0], howToSayIt(asked, lang, { title: 'A story', before: [] })),
  );
  const text = [...said.values()].join(' ');
  writeFileSync(file, text);
  return text;
}

async function soundOf(name: string, text: string, lang: Language, pace: number) {
  const file = join(folder, `${name}.mp3`);
  if (!existsSync(file)) {
    const speaker = voiceFor('', lang);
    const mp3 = await patiently(() => readAloud(ticket(), text, languageIn(lang, text), { speaker, pace }));
    writeFileSync(file, new Uint8Array(mp3));
  }
  return { file, samples: samplesOf(file) };
}

const plain = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/** Someone who reads well. Saaras says afterwards when each word was said. */
async function fluent(lang: Language, words: string[]) {
  const { file, samples } = await soundOf(`${lang}-fluent-0`, words.join(' '), lang, 1);
  const bytes = readFileSync(file);
  const mp3 = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const heard =
    samples.length / RATE < 29.5 ? await patiently(() => transcribe(ticket(), mp3, 'verbatim', [])) : [];
  let next = 0;
  const said = words.flatMap((text, word) => {
    const found = heard.findIndex((one, i) => i >= next && i < next + 5 && plain(one.text) === plain(text));
    const end = heard[found]?.end;
    if (found < 0 || end == null) return [];
    next = found + 1;
    return [{ word, end }];
  });
  return { samples, said };
}

type Turn = {
  /** The words from one number up to another. */
  from: number;
  to: number;
  /** Silence before it, in seconds. */
  rest: number;
  /** Said instead of them, by someone who talks about something else. */
  aside?: string;
};

/** A few words at a time. The room is as loud as `noise`, where 1 is the most. */
async function inTurns(
  name: string,
  lang: Language,
  words: string[],
  turns: Turn[],
  pace: number,
  noise = 0,
) {
  const parts: Float32Array[] = [];
  const said: Reading['said'] = [];
  let end = 0;
  const add = (samples: Float32Array) => {
    parts.push(samples);
    end += samples.length / RATE;
  };
  for (const [i, { from, to, rest, aside }] of turns.entries()) {
    add(new Float32Array(Math.round(RATE * rest)));
    const text = aside ?? words.slice(from, to).join(' ');
    const { samples } = await soundOf(`${lang}-${name}-${i}`, text, lang, pace);
    // Bulbul leaves some silence at the end.
    const last = samples.findLastIndex((x) => Math.abs(x) > 0.02);
    add(samples.slice(0, last + RATE * 0.05));
    if (!aside) said.push({ word: to - 1, end });
  }
  const samples = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    samples.set(part, at);
    at += part.length;
  }
  return { samples: samples.map((x) => x + (Math.random() * 2 - 1) * noise), said };
}

/** Someone who is only learning to: some words twice, and a rest before each few of them. */
function slow(lang: Language, words: string[]) {
  const turns: Turn[] = [];
  for (let from = 0, i = 0; from < Math.min(words.length, 36); i++) {
    const to = from + ([3, 1, 4, 2, 5][i % 5] ?? 3);
    turns.push({ from: from - (i % 4 === 3 ? 1 : 0), to, rest: [0.4, 1.4, 0.7, 2.2][i % 4] ?? 1 });
    from = to;
  }
  return inTurns('slow', lang, words, turns, 0.8);
}

/** In a loud room: begins the sentence again, leaves a line out, talks to someone, and goes back to where they were. */
const lost = (lang: Language, words: string[]) =>
  inTurns(
    'lost',
    lang,
    words,
    [
      { from: 0, to: 9, rest: 0.4 },
      { from: 0, to: 12, rest: 0.6 },
      { from: 19, to: 26, rest: 0.5 },
      { from: 0, to: 0, rest: 1, aside: lang === 'en' ? 'Mummy, can I have some water please?' : ASIDE },
      { from: 26, to: 31, rest: 1 },
      { from: 12, to: 24, rest: 1.5 },
    ],
    1,
    0.01,
  );
const ASIDE = 'मम्मी, थोड़ा पानी मिलेगा क्या?';

/** As 16-bit samples, the way Saaras wants them. */
function toHear(samples: Float32Array): Int16Array {
  const by = RATE / HEARS;
  return Int16Array.from({ length: Math.floor(samples.length / by) }, (_, i) => {
    const [a = 0, b = 0] = [samples[Math.floor(i * by)], samples[Math.floor(i * by) + 1]];
    return Math.max(-1, Math.min(1, a + (b - a) * ((i * by) % 1))) * 32767;
  });
}

/** Sends the sound as fast as it is said, and notes when each answer came. In seconds after the first sound. */
function listenLive(samples: Int16Array, lang: Language, stream: Stream) {
  const asked = new URLSearchParams({
    language_code: lang === 'od' ? 'or-IN' : `${lang}-IN`,
    model: 'saaras:v4',
    stream_type: stream,
    mode: 'transcribe',
    sample_rate: `${HEARS}`,
  });
  const opening = Date.now();
  const url = `wss://api.sarvam.ai/speech-to-text-realtime/ws?${asked}`;
  const socket = new WebSocket(url, [`api-subscription-key.${keyOf('SARVAM_API_KEY')}`]);
  const heard: Reading['heard'] = [];
  let start = 0;
  let opened = 0;
  return new Promise<{ heard: Reading['heard']; opened: number }>((resolve, reject) => {
    let timer: NodeJS.Timeout;
    const end = () => {
      clearInterval(timer);
      socket.close();
      resolve({ heard, opened });
    };
    socket.addEventListener('message', ({ data }) => {
      const event = JSON.parse(String(data));
      if (event.event === 'session.begin' || event.type === 'session.begin') {
        opened = (Date.now() - opening) / 1000;
        start = Date.now();
        let sent = 0;
        const size = HEARS * STEP;
        // Two seconds of silence at the end, so that the last words are written down too.
        const all = new Int16Array(samples.length + HEARS * 2);
        all.set(samples);
        timer = setInterval(() => {
          while (sent < all.length && sent + size <= ((Date.now() - start) / 1000) * HEARS) {
            const piece = all.slice(sent, sent + size);
            const audio = Buffer.from(piece.buffer).toString('base64');
            socket.send(JSON.stringify({ event: 'audio_input', audio }));
            sent += size;
          }
          if (sent < all.length) return;
          clearInterval(timer);
          socket.send(JSON.stringify({ event: 'end' }));
        }, 20);
        return;
      }
      const kind = event.event ?? event.type;
      if (kind === 'transcript.partial' || kind === 'transcript.final')
        heard.push({ s: (Date.now() - start) / 1000, text: event.text, isLast: kind === 'transcript.final' });
      else if (kind === 'error') note(`  error: ${JSON.stringify(event)}`);
      else if (kind === 'session.end') end();
    });
    socket.addEventListener('close', ({ code, reason }) => {
      if (code !== 1000 && code !== 1005) note(`  closed: ${code} ${reason}`);
      end();
    });
    socket.addEventListener('error', () => reject(new Error('The socket could not be opened.')));
  });
}

/** When the light passed each word, how long that took, and where the light was ahead of the voice. */
function count({ name, words, said, heard, opened }: Reading) {
  const follower = newFollower(words);
  const lit: { s: number; next: number }[] = [];
  for (const { s, text, isLast } of heard) {
    lit.push({ s, next: follower.hear(text) });
    if (isLast) follower.rest();
  }
  const late: number[] = [];
  let missed = 0;
  for (const { word, end } of said) {
    // Someone who goes back says words that were lit before.
    const passed = lit.find(({ s, next }) => next > word && next <= word + 4 && s > end - 1.5 && s < end + 6);
    if (passed) late.push(passed.s - end);
    else missed++;
  }
  late.sort((a, b) => a - b);
  const at = (share: number) => (late[Math.floor(late.length * share)] ?? Number.NaN).toFixed(2);
  const ahead = lit.filter(({ s, next }) => {
    const now = said.findLast(({ end }) => end < s)?.word ?? -1;
    return next > now + 6;
  });
  const last = said.at(-1)?.word ?? words.length - 1;
  note(
    `- ${name}: opened in ${opened.toFixed(2)} s, ${heard.length} answers, half of the words after ${at(0.5)} s, nine of ten after ${at(0.9)} s, ${missed} of ${said.length} never, ${ahead.length} times too far, ended at ${lit.at(-1)?.next} of ${last + 1}`,
  );
  if (ahead.length)
    note(`  - too far: ${ahead.slice(0, 5).map(({ s, next }) => `${s.toFixed(1)} s ${next}`)}`);
  note(
    `  - heard: ${heard
      .filter(({ isLast }) => isLast)
      .map(({ text }) => text)
      .join(' | ')}`,
  );
}

const saved = (name: string) => join(folder, `${name}.json`);

for (const lang of languages) {
  const page = isAgain && !existsSync(join(folder, `${lang}-fluent-0.mp3`)) ? '' : await pageIn(lang);
  if (!page) continue;
  const words = wordsOf(page).map(({ text }) => text);
  note(`\n## ${lang}\n${page}`);
  for (const [kind, readBy] of Object.entries({ fluent, slow, lost })) {
    const sound = isAgain ? undefined : await readBy(lang, words);
    for (const stream of streams) {
      const name = `${lang} ${kind} ${stream}`;
      if (!sound) {
        if (existsSync(saved(name))) count(JSON.parse(readFileSync(saved(name), 'utf8')));
        continue;
      }
      const reading: Reading = {
        name,
        words,
        said: sound.said,
        ...(await listenLive(toHear(sound.samples), lang, stream)),
      };
      writeFileSync(saved(name), JSON.stringify(reading));
      count(reading);
      if (reading.heard.length) {
        const [first] = reading.heard;
        note(`  - first: ${first?.s.toFixed(2)} s "${first?.text}"`);
      }
    }
  }
}
