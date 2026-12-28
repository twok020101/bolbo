// Fills the feed with our AI storytellers. Run it on the owner's computer only. Sarvam says what is in tellers/, and
// then each storyteller posts their tellings the way a phone would. The app marks them as AI storytellers.
//   node --env-file=../.env scripts/ai-tellers.ts <folder>                          says everything
//   node --env-file=../.env scripts/ai-tellers.ts <folder> zoya pinky-mausi         only these
//   … --only shatranj-ke-khiladi/101                                                only this section
//   … --post https://the-address-of-the-app                                         posts them too
//   … --post https://the-address-of-the-app --draw                                  and draws their things
//   … --post https://the-address-of-the-app --correct                               only puts the words of the script
//                                                                                   into what was posted before
//   … --post https://the-address-of-the-app --captions better.json                  only puts better translations into
//                                                                                   the captions: a list of
//                                                                                   {teller, story, part, lang, now, better}
//
// First listen to <folder>/<name>.mp3. To hear a line again in another way, delete its files in <folder>/takes.
// It can be started again at any time: nothing is said, posted or paid for twice. <folder>/posted.json remembers
// which telling is which. A telling costs about Rs 2 to 4 in all, and --draw 1 cent, or 3 for the first of a
// storyteller in a story whose characters are redrawn.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { Heard, MakeTelling, TellingView } from '../shared/api.ts';
import { CONSENT, LIKENESS } from '../shared/consent.ts';
import { ANSWER_PIECE } from '../shared/limits.ts';
import type { Subtitles, Telling, Thing, Word } from '../shared/telling.ts';
import { textOf } from '../worker/make/sentences.ts';
import { keyOf } from './looks.ts';
import { type Script, type Teller, tellers } from './tellers.ts';
import { trueWords } from './true-words.ts';
import { newVoice, type Recording } from './voice.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    post: { type: 'string' },
    draw: { type: 'boolean' },
    correct: { type: 'boolean' },
    captions: { type: 'string' },
    only: { type: 'string' },
  },
});
const [folder = '', ...names] = positionals;
if (!folder) throw new Error('Name a folder for the results.');
const unknown = names.filter((name) => !tellers.some(({ ai }) => ai === name));
if (unknown.length) {
  throw new Error(
    `Nobody is called ${unknown.join(' or ')}. There are: ${tellers.map(({ ai }) => ai).join(' ')}`,
  );
}

const tell = newVoice(folder);
const app = values.post && new URL(values.post).origin;

/** By the address of the app and the name of the telling. Written before anything is sent, so a retry is the same telling. */
const POSTED = join(folder, 'posted.json');
const posted: Record<string, string> = existsSync(POSTED) ? JSON.parse(readFileSync(POSTED, 'utf8')) : {};
function idOf(name: string): string {
  const key = `${app} ${name}`;
  posted[key] ??= crypto.randomUUID();
  writeFileSync(POSTED, JSON.stringify(posted, null, 2));
  return posted[key];
}

const TRIES = 3;
const PAUSE = 5000;

type Sent = { json?: unknown; mp3?: Blob; headers?: Record<string, string> };

/** Sends a request, and again when the app was busy or a service failed. */
async function send(cookie: string, method: string, path: string, { json, mp3, headers }: Sent = {}) {
  for (let i = 1; ; i++) {
    const reply = await fetch(`${app}/api${path}`, {
      method,
      headers: {
        origin: String(app),
        cookie,
        ...(json === undefined ? {} : { 'content-type': 'application/json' }),
        ...headers,
      },
      body: json === undefined ? mp3 : JSON.stringify(json),
    });
    if (reply.ok) return reply;
    const said = await reply.text();
    // 429 is also an empty pot, and waiting doesn't fill that.
    const isWorthAnother = reply.status >= 500 || said.includes('busy');
    if (i === TRIES || !isWorthAnother)
      throw new Error(`${method} ${path}: ${reply.status} ${said.slice(0, 200)}`);
    await new Promise((resolve) => setTimeout(resolve, i * PAUSE));
  }
}

/** The cookie with which the app knows this storyteller. */
async function become({ ai, name, voice }: Teller): Promise<string> {
  const headers = { 'x-admin-key': keyOf('ADMIN_KEY') };
  const reply = await send('', 'PUT', `/admin/tellers/${ai}`, { json: { name, voice }, headers });
  return reply.headers.getSetCookie()[0]?.split(';', 1)[0] ?? '';
}

/** The same requests as web/audio/send.ts, in the same order. */
async function post(
  cookie: string,
  id: string,
  { story, part }: Script,
  sound: Recording,
): Promise<TellingView> {
  const { pieces, answer, lines, voice, secs, loud } = sound;
  const to = `/tellings/${id}`;
  await send(cookie, 'POST', '/tellings', { json: { id, story, part, consent: CONSENT } });
  const all = [...pieces.map((piece, n) => ({ n, ...piece })), { n: ANSWER_PIECE, ...answer }];
  const heard: Word[] = [];
  for (const { n, at, mp3 } of all) {
    const reply = await send(cookie, 'PUT', `${to}/pieces/${n}?at=${at.toFixed(3)}`, { mp3 });
    heard.push(...((await reply.json()) as Heard).words);
  }
  const said = trueWords(lines, heard);
  for (const [i, { n, at }] of all.entries()) {
    const next = all[i + 1]?.at ?? Number.POSITIVE_INFINITY;
    const words = said.filter(({ s, e }) => s + e >= at * 2 && s + e < next * 2);
    if (words.length) await send(cookie, 'PUT', `${to}/pieces/${n}/words`, { json: { words } });
  }
  await send(cookie, 'POST', `${to}/scenes`, { json: { pieces: pieces.length } });
  // Nothing is cut: every pause was meant.
  const made: MakeTelling = { pieces: pieces.length, cuts: [], secs, loud, answerAt: answer.at };
  const telling: Telling = await (await send(cookie, 'POST', `${to}/make`, { json: made })).json();
  if (!telling.thing) console.log('  The answer has no thing to draw');
  await send(cookie, 'PUT', `${to}/voice`, { mp3: voice });
  await send(cookie, 'PUT', `${to}/likeness`, { json: { version: LIKENESS } });
  return (await send(cookie, 'PATCH', to, { json: { audience: 'everyone' } })).json();
}

/** For what was posted before we did that. Its captions in Hindi and English are made again at once. */
async function correct(cookie: string, id: string, { lines }: Recording): Promise<void> {
  const to = `/tellings/${id}`;
  const { telling }: TellingView = await (await send(cookie, 'GET', to)).json();
  const words = trueWords(lines, telling.words);
  const changed = textOf(words) !== textOf(telling.words);
  if (changed) await send(cookie, 'PUT', `${to}/words`, { json: { words } });
  // Also when it stopped halfway before: what is there is not made again.
  for (const lang of ['hi', 'en'])
    if (!telling.lang.startsWith(lang)) await send(cookie, 'POST', `${to}/subtitles/${lang}`);
  console.log(`  ${app}/t/${id} ${changed ? 'has the words of its script now' : 'had them already'}`);
}

/** What someone found when they read a translation. `now` is a whole caption or more, as it stands there. */
type Found = { teller: string; story: string; part: number; lang: string; now: string; better: string };
const found: Found[] = values.captions ? JSON.parse(readFileSync(values.captions, 'utf8')) : [];

/** Leaves out what is there already, so that it can be started again. */
async function correctCaptions(cookie: string, id: string, mine: Found[]): Promise<void> {
  for (const [lang, all = []] of Map.groupBy(mine, ({ lang }) => lang)) {
    const to = `/tellings/${id}/subtitles/${lang}`;
    const { words }: Subtitles = await (await send(cookie, 'GET', to)).json();
    const text = textOf(words);
    const changes = all.filter(({ now }) => text.includes(now)).map(({ now, better }) => ({ now, better }));
    for (const { now, better } of all)
      if (!text.includes(now) && !text.includes(better)) console.log(`  NOT THERE in ${lang}: ${now}`);
    if (changes.length) await send(cookie, 'PUT', to, { json: { changes } });
    console.log(`  ${app}/t/${id} ${lang}: ${changes.length} of ${all.length} are better now`);
  }
}

async function draw(cookie: string, id: string, pieces: number): Promise<void> {
  const to = `/tellings/${id}`;
  await send(cookie, 'POST', `${to}/cast`, { json: { pieces } });
  const thing: Thing | undefined = await (await send(cookie, 'POST', `${to}/draw`)).json();
  if (thing?.state !== 'ready') console.log('  Its thing could not be drawn');
}

let failed = 0;
for (const teller of tellers.filter(({ ai }) => !names.length || names.includes(ai))) {
  const scripts = teller.tellings.filter(
    ({ story, part }) => !values.only || values.only === `${story}/${part}`,
  );
  if (!scripts.length) continue;
  const cookie = app ? await become(teller) : '';
  // One after the other, so that the characters of the first part are there for the second.
  for (const script of scripts) {
    const name = `${teller.ai}-${script.story}-${script.part}`;
    try {
      if (values.captions) {
        const { story, part } = script;
        const mine = found.filter((it) => it.teller === teller.ai && it.story === story && it.part === part);
        if (app && mine.length) await correctCaptions(cookie, idOf(name), mine);
        continue;
      }
      const sound = await tell(teller, script);
      writeFileSync(join(folder, `${name}.mp3`), Buffer.from(await sound.voice.arrayBuffer()));
      console.log(`${name}: ${sound.secs.toFixed(0)} s`);
      if (!app) continue;
      const id = idOf(name);
      if (values.correct) {
        await correct(cookie, id, sound);
        continue;
      }
      const { review } = await post(cookie, id, script, sound);
      if (values.draw) await draw(cookie, id, sound.pieces.length);
      console.log(
        `  ${app}/t/${id} ${review === 'held' ? 'WAITS for you on the admin page' : 'is in the feed'}`,
      );
    } catch (error) {
      failed++;
      console.log(`${name} FAILED. ${error}`);
    }
  }
}
if (failed) process.exitCode = 1;
