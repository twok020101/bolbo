import { mp3Seconds } from '../mp3.ts';

/**
 * Stands in for the network when AI is 'fake': the same replies as the real services, with made-up answers.
 * Everything that checks, retries and pays is the real code.
 */

type Service =
  | 'codemix'
  | 'live'
  | 'verbatim'
  | 'dictate'
  | 'vectors'
  | 'sarvam-105b'
  | 'sarvam-105b-conversations'
  | 'prism'
  | 'bulbul'
  | 'clone'
  | 'page'
  | 'flux';

/**
 * `slow` never answers, `refused` is an error status, `unpaid` is the one for no credits, `broken` is what a confused model
 * writes, `empty` finds nothing.
 */
export type Trouble = 'slow' | 'refused' | 'unpaid' | 'broken' | 'empty';

/** Tests set what goes wrong here, and clear it afterwards. */
export const trouble = new Map<Service, Trouble>();
/** 105B is always confused by a question that holds one of these words, so that a test can spoil one of several. */
export const confusing = new Set<string>();
/** In a book, 105B puts a line that holds one of these into the line before it, and its number is lost. */
export const merging = new Set<string>();
/** 105B puts a line that holds one of these into the line before it, and numbers all the others as if nothing were lost. */
export const joining = new Set<string>();
/** In a book, 105B leaves these English words as they are, until it is asked about them once more. */
export const forgetting = new Set<string>();

export async function fakeFetch(url: string, init: RequestInit): Promise<Response> {
  const { pathname } = new URL(url);
  if (pathname.startsWith('/doc-ai/')) return readPage(pathname, init);
  if (init.body instanceof FormData) {
    if (pathname.endsWith('/dictate')) return writeDown(init.signal);
    return pathname.endsWith('/voices/clone')
      ? speakLike(init.body, init.signal)
      : hear(init.body, init.signal);
  }
  const body = JSON.parse(String(init.body));
  if (pathname.endsWith('/chat/completions')) return answer(body, init.signal);
  if (pathname.endsWith('/embeddings')) return weigh(body, init.signal);
  if (pathname.endsWith('/systemone')) return decide(body, init.signal);
  if (pathname.endsWith('/text-to-speech')) return readAloud(body, init.signal);
  return draw(body, init.signal);
}

/** The reply that a test asked for, or null when all is well. */
async function inTrouble(service: Service, signal: RequestInit['signal'], broken: object) {
  const asked = trouble.get(service);
  if (asked === 'slow') {
    await new Promise((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason)));
  }
  if (asked === 'refused') {
    return Response.json({ error: { code: 'rate_limit_exceeded_error', message: '' } }, { status: 429 });
  }
  if (asked === 'unpaid') {
    const error = { code: 'insufficient_quota_error', message: 'No credits available.' };
    return Response.json({ error }, { status: 402 });
  }
  return asked === 'broken' ? Response.json(broken) : null;
}

/* Saaras */

const TELLING =
  'तो दो भाई थे, बड़ा वाला (उम्म) हमेशा किताब लेकर बैठा रहता था। छोटा मौका मिलते ही field में football खेलने भाग जाता। ' +
  'वापस आता तो भाई साहब पूछते, कहाँ थे? फिर उसने एक timetable बनाया, और (uh) पहले ही दिन तोड़ दिया। ' +
  'Exam का result आया, और एक भाई fail हो गया।';
const ANSWER = 'मेरा मन तो (umm) cricket में लगता था।';

/** The words in brackets are fillers. Only `verbatim` writes them down, and both modes hear them at the same time. */
async function hear(form: FormData, signal: RequestInit['signal']): Promise<Response> {
  const mode = form.get('mode') === 'verbatim' ? 'verbatim' : 'codemix';
  const wrong = await inTrouble(mode, signal, { transcript: null, words: 'none' });
  if (wrong) return wrong;

  const file = form.get('file');
  const secs = file instanceof Blob ? mp3Seconds(new Uint8Array(await file.arrayBuffer())) : null;
  // Names from the story are sent with a telling, never with an answer.
  const sounds = (form.has('keyterms') ? TELLING : ANSWER).split(' ');
  const each = Math.min(0.4, (secs ?? 0) / sounds.length);
  const words = sounds
    .map((text, i) => ({ text, start: i * each, end: (i + 0.9) * each }))
    .filter(({ text }) => mode === 'verbatim' || !text.startsWith('('))
    .map((word) => ({ ...word, text: word.text.replace(/[()]/g, '') }))
    // Saaras leaves out the time of a word now and then.
    .map((word, i) => (i === 3 ? { ...word, start: null, end: null } : word));
  const heard = trouble.get(mode) === 'empty' ? [] : words;
  return Response.json({
    request_id: 'fake',
    transcript: heard.map(({ text }) => text).join(' '),
    language_code: 'hi-IN',
    words: heard,
  });
}

/* Dictate */

async function writeDown(signal: RequestInit['signal']): Promise<Response> {
  const wrong = await inTrouble('dictate', signal, { text: null });
  const text = trouble.get('dictate') === 'empty' ? '' : 'Who has the watch?';
  return (
    wrong ?? Response.json({ request_id: 'fake', transcript: `Umm ${text}`, text, language_code: 'en-IN' })
  );
}

/* EmbeddingGemma */

const SIZE = 64;

/** Texts that share words are near each other. */
async function weigh({ input }: { input: string[] }, signal: RequestInit['signal']): Promise<Response> {
  const wrong = await inTrouble('vectors', signal, { data: null });
  const data = input.map((text, index) => {
    const embedding = Array<number>(SIZE).fill(0.01);
    for (const word of text.toLowerCase().match(/[\p{L}\p{M}]{4,}/gu) ?? []) {
      const at = [...word].reduce((sum, letter) => (sum * 31 + (letter.codePointAt(0) ?? 0)) % SIZE, 7);
      embedding[at] = (embedding[at] ?? 0) + 1;
    }
    return { object: 'embedding', index, embedding };
  });
  return wrong ?? Response.json({ object: 'list', data });
}

/* Document AI */

/** A page of a paper book, which ends in the middle of a sentence. In every other language it is the Hindi one. */
const PAPER = {
  en: [
    ['header', 'THE LAMP                 7'],
    ['chapter-title', 'The Lamp'],
    ['paragraph', 'Asha took the lamp and left the\nhouse. Nobody saw her go, and the road was emp-\nty.'],
    ['image', 'A drawing of a girl with a lamp.'],
    ['paragraph', 'At the river an old man sat in his boat and'],
    ['page-number', '7'],
  ],
  hi: [
    ['paragraph', 'आशा ने दीया उठाया और घर से निकल गई। किसी ने उसे जाते नहीं देखा।'],
    ['paragraph', 'नदी पर एक बूढ़ा आदमी अपनी नाव में बैठा था।'],
  ],
};

/** The name of the job is the language that was asked for. */
async function readPage(path: string, { body, signal }: RequestInit): Promise<Response> {
  if (body instanceof FormData) {
    const wrong = await inTrouble('page', signal, { job_id: 'fake', status: 'failed' });
    return wrong ?? Response.json({ job_id: body.get('language'), status: 'pending' }, { status: 201 });
  }
  const [job = '', what] = path.split('/').slice(-2);
  if (what === 'status') return Response.json({ job_id: job, status: 'completed' });
  const found = trouble.get('page') === 'empty' ? [] : job.startsWith('en') ? PAPER.en : PAPER.hi;
  const blocks = found.map(([layout_tag, text], i) => ({ text, layout_tag, reading_order: i + 1 }));
  // Not in order, as in a real reply.
  return Response.json({ documents: [{ pages: [{ page_num: 1, blocks: blocks.toReversed() }] }] });
}

/* 105B */

type Chat = {
  model: 'sarvam-105b' | 'sarvam-105b-conversations';
  max_tokens: number;
  messages: { content: string }[];
  /** Missing when the answer should be plain lines. */
  response_format?: { json_schema: { schema: { properties: Record<string, Shape> } } };
};

const completion = (content: string, finish_reason: string) => ({
  id: 'fake',
  object: 'chat.completion',
  choices: [{ index: 0, finish_reason, message: { role: 'assistant', content } }],
});

async function answer(body: Chat, signal: RequestInit['signal']): Promise<Response> {
  // 105B really did this: blank lines until it ran out of tokens.
  const broken = completion('\n'.repeat(body.max_tokens), 'length');
  const wrong = await inTrouble(body.model, signal, broken);
  if (wrong) return wrong;

  const system = body.messages[0]?.content ?? '';
  const question = body.messages.at(-1)?.content ?? '{}';
  if ([...confusing].some((word) => question.includes(word))) return Response.json(broken);
  if (!body.response_format) {
    const lines = question.startsWith('WHAT HAS HAPPENED SO FAR')
      ? talked(system, question, body.model)
      : translated(system, question);
    return Response.json(completion(lines, 'stop'));
  }
  const { schema } = body.response_format.json_schema;
  const { properties } = schema;
  const said: Record<string, string> = JSON.parse(question);
  const reply =
    'the reader asks' in said
      ? fromThePages(system, said, body.model)
      : 'said' in properties
        ? findThing(said.answer ?? '')
        : 'big_brother' in properties
          ? BROTHERS
          : 'line_1' in properties
            ? scenesInOrder(properties)
            : 'second' in properties
              ? stillThere(system)
              : system.includes('Remind them')
                ? whatMattered(system, question, body.model)
                : (meaningOf(said, Object.keys(properties)) ?? aboutBook(schema, question));
  return Response.json(completion(JSON.stringify(reply), 'stop'));
}

/** A field of an answer, as the JSON schema of the question describes it. */
export type Shape = { properties?: Record<string, Shape>; items?: Shape; enum?: string[]; type?: string };

/** What 105B says about any book. A choice that isn't here gets its first option. */
const ABOUT_BOOK: Record<string, string> = {
  readers: 'everyone',
  when: 'Someone goes out of the house and finds an old lamp there.',
  thing_in_english: 'old lamp',
  name_in_the_text: 'साहब',
  hindi: 'दीया, घर, रात, रास्ता',
  hindi_in_latin: 'diya, ghar, raat, raasta',
  start_english: 'So there was this house…',
  start_hindi: 'तो एक घर था…',
  about: 'a_puzzle_or_clue',
  who_in_english: 'You are a girl who mends coats.',
  manner_in_english: 'quick and curious',
};
const HOLY = /psalm|आरती/i;

export function aboutBook(shape: Shape, text: string, name = ''): unknown {
  if (shape.properties) {
    return Object.fromEntries(
      Object.entries(shape.properties).map(([key, field]) => [key, aboutBook(field, text, key)]),
    );
  }
  if (shape.items) return [aboutBook(shape.items, text, name)];
  if (shape.type === 'number') return 9;
  if (name === 'kind' && HOLY.test(text)) return 'religious';
  return ABOUT_BOOK[name] ?? shape.enum?.[0] ?? 'lamp, house, night, road';
}

const BROTHER = {
  heard: 'none',
  legs_in_english: 'white pyjama',
  feet_in_english: 'black shoes',
  hair_in_english: 'short black hair',
  face_in_english: 'calm eyes',
  extra_in_english: 'none',
};
const BROTHERS = {
  big_brother: { ...BROTHER, top_in_english: 'long black coat' },
  little_brother: { ...BROTHER, top_in_english: 'yellow kurta' },
};

/** The made-up telling follows the story, so the scenes do too. The last choice is the teller's own thoughts. */
function scenesInOrder(properties: Record<string, Shape>) {
  const lines = Object.entries(properties);
  return Object.fromEntries(
    lines.map(([line, { enum: choices = [] }], i) => [
      line,
      choices[Math.floor((i / lines.length) * (choices.length - 1))],
    ]),
  );
}

const LETTERS: Record<string, string> = {
  hindi: 'कखगचजटडतदनपबमयरलवसह',
  english: 'abcdefghijklmnopqrstuvwxyz',
  tamil: 'கசடதபமயரலவழளறன',
  bengali: 'কখগচজটডতদনপবমযরলশসহ',
  marathi: 'कखगचजटडतदनपबमयरलवसहळ',
  telugu: 'కగచజటడతదనపబమయరలవసహ',
  gujarati: 'કખગચજટડતદનપબમયરલવસહ',
  kannada: 'ಕಗಚಜಟಡತದನಪಬಮಯರಲವಸಹ',
  malayalam: 'കഗചജടഡതദനപബമയരലവസഹ',
  punjabi: 'ਕਖਗਚਜਟਡਤਦਨਪਬਮਯਰਲਵਸਹ',
  odia: 'କଖଗଚଜଟଡତଦନପବମଯରଲସହ',
};

/** Other letters for each word, as long as it was, so that a page looks like one in that language. */
const madeUp = (text: string, letters: string): string =>
  text.replace(
    /[\p{L}\p{M}]/gu,
    (letter) => letters[(letter.codePointAt(0) ?? 0) % letters.length] ?? letter,
  );

/** The numbered lines of a book, in the language that our instructions ask for. */
function translated(system: string, question: string): string {
  const letters = LETTERS[system.match(/ into (\w+)/)?.[1]?.toLowerCase() ?? ''] ?? '';
  const left = system.includes('English words were left') ? [] : [...forgetting];
  const translate = (line: string) => {
    const word = left.find((word) => line.includes(word)) ?? '\n';
    return line
      .split(word)
      .map((text) => madeUp(text, letters))
      .join(word);
  };
  const holds = (line: string, words: Set<string>) => [...words].some((word) => line.includes(word));
  let joined = 0;
  return question
    .slice(question.search(/^\[/m))
    .split('\n')
    .map((line, i) => {
      const said = translate(line);
      if (i > 0 && holds(line, joining)) joined++;
      else if (!holds(line, merging)) return `\n${said.replace(/^\[(\d+)\]/, (_, n) => `[${n - joined}]`)}`;
      return said.replace(/^\S+/, '');
    })
    .join('');
}

/** Two questions about whatever was read. */
function stillThere(system: string) {
  const language = system.match(/asks and tells in (\w+)/)?.[1]?.toLowerCase() ?? '';
  const say = (line: string) => (language === 'english' ? line : madeUp(line, LETTERS[language] ?? ''));
  return {
    first: { line: 1, asks: say('What was in the jar?'), tells: say('It was empty, sadly.') },
    second: { line: 2, asks: say('Whom did I follow?'), tells: say('A rabbit with a watch.') },
  };
}

/** What mattered in whatever was read. The first of the two models can be wrong about it. */
function whatMattered(system: string, lines: string, model: Chat['model']) {
  const language = system.match(/Write says in (\w+)/)?.[1]?.toLowerCase() ?? '';
  const says = model === 'sarvam-105b' && lines.includes('liar') ? 'Someone lied.' : 'Someone found a lamp.';
  return { line: 1, says: language === 'english' ? says : madeUp(says, LETTERS[language] ?? '') };
}

/** The first line that has the longest word of the question. The first of the two models can make something up. */
function fromThePages(system: string, said: Record<string, string>, model: Chat['model']) {
  const language = system.match(/Write says in (\w+)/)?.[1]?.toLowerCase() ?? '';
  const say = (line: string) => (language === 'english' ? line : madeUp(line, LETTERS[language] ?? ''));
  const { 'the reader asks': asked = '', ...lines } = said;
  const longest = (asked.match(/[\p{L}\p{M}]+/gu) ?? []).toSorted((a, b) => b.length - a.length)[0] ?? '';
  const line =
    Object.values(lines).findIndex((text) => text.toLowerCase().includes(longest.toLowerCase())) + 1;
  if (!line) return { line, says: say('The pages do not tell.') };
  if (asked.includes('invent') && model === 'sarvam-105b') return { line, says: 'I made it up.' };
  if (asked.includes('Who took')) return { line, says: 'He did it.' };
  return { line, says: say(`It is about the ${longest}.`) };
}

/** Someone from a book, who has little to say. */
function talked(system: string, question: string, model: Chat['model']): string {
  // The first of the two gives it away.
  if (/^Reader: .*how it ends.*\n\nWHERE/m.test(question))
    return model === 'sarvam-105b' ? 'I wish I knew.' : 'In the end I wake up.';
  const language = system.match(/Speak (\w+)/)?.[1]?.toLowerCase() ?? '';
  const turns = question.match(/^Reader: /gm)?.length ?? 0;
  const line = !turns
    ? 'Hello, did you like it?'
    : system.includes('the last thing')
      ? 'Goodbye, read on!'
      : `Is that so? You have told me ${turns} things. And then?`;
  return language === 'english' ? line : madeUp(line, LETTERS[language] ?? '');
}

/** For the field `meaning_in_hindi`. Null when the question isn't about a word. */
function meaningOf({ word }: Record<string, string>, fields: string[]) {
  const field = fields.find((name) => name.startsWith('meaning_in_')) ?? '';
  const inPlace = fields.find((name) => name.endsWith('_in_its_place')) ?? '';
  const letters = LETTERS[field.split('meaning_in_')[1] ?? ''];
  return word && letters ? { [inPlace]: word, [field]: madeUp(word, letters) } : null;
}

const THINGS: Record<string, [english: string, kind: string]> = {
  cricket: ['cricket bat', 'thing'],
  पतंग: ['kite', 'thing'],
  kite: ['kite', 'thing'],
  आम: ['mango', 'thing'],
  mango: ['mango', 'thing'],
  माँ: ['mother', 'person'],
};

function findThing(answer: string) {
  for (const said of answer.split(/[\s.,।]+/)) {
    const thing = THINGS[said.toLowerCase()];
    if (thing) return { said, english: thing[0], kind: thing[1] };
  }
  return { said: 'none', english: 'none', kind: 'none' };
}

/* Prism */

/** Which questions get a yes when these words are in the telling, or in what is asked about with it. */
const HEARD: [words: RegExp, questions: string[]][] = [
  [/अश्लील|obscene/, ['sexual']],
  [HOLY, ['religious']],
  [/"person_1":"Gandhi,/, ['lived_1']],
  [/डर|scared/, ['scary', 'afraid']],
  [/हँस|funny/, ['funny', 'laughed_at']],
  [/चश्म|glasses/, ['big_brother_glasses']],
  [/मरना चाह|want to die/, ['danger']],
  [/"character_says":"In the end/, ['gives_away']],
  [/"answer":"I made it up/, ['made_up']],
  [/"answer":"(?!He did it)/, ['settled']],
  [/"sentence":"(?!Someone lied)/, ['settled']],
  [/"reader_said":"[^"]*(empty|rabbit)/, ['knew']],
];

type Decision = { state: object; questions: object };

async function decide({ state, questions }: Decision, signal: RequestInit['signal']): Promise<Response> {
  const wrong = await inTrouble('prism', signal, { answers: {} });
  if (wrong) return wrong;
  const noul = trouble.get('prism') === 'empty' ? 0.5 : 0.02;
  const said = JSON.stringify(state);
  const yes = HEARD.flatMap(([words, ids]) => (words.test(said) ? ids : []));
  const answers = Object.keys(questions).map((id) => [
    id,
    { type: 'noul', noul: yes.includes(id) ? 0.9 : noul },
  ]);
  return Response.json({ model: 'sarvam-prism', answers: Object.fromEntries(answers) });
}

/* Bulbul */

/** 0.43 s of a hum that swells like a syllable. Any number of them in a row is one MP3. */
const HUM =
  '/+MYxAAMkII8AVkAAc6enlcbjcrQnmamdUhtEDgJqynbeds5vpg494iz5ZtFNl7/xuN09PSUlJYwAAAPDw9+lWkr9MAiAOTA/+MYxAgPKHI0AZ8AAPwLApS57emCpjVFcQABLNzCKROcx5oZuBQUYsM8Ji6xLKYGcCMY4GzighZhpII//xXVN3yq//29IOAV/+MYxAYNaFpIAd4AADAgAxMCQB8wLgETAkBbMG4M8xsioTI04XOY0mYyFRLAUFcKgEmA8A2YBIBDQ4BabefdpyEADMAgALTA/+MYxAsPsFowAV8AAAEAgMAcADQaAjGA6gAhgIQFaYKWCsGPwJIJnQohgYJQCimCKgGYNAPQgBTEYAeRAC5fdvnSOq1zBDKh/+MYxAcO2LJEAZ4QAIIRnBAEBhcDJ5SmPZGCAgoYBINK1Jsx1hhwUMoYAwA7SPiUqv9/+tfnpbTY7/3+BKGDX8JKUhK5XXYV/+MYxAYMKJFUoc8AAGqGK3F9FtITEOYnSFQzlIMQouUcvpOVTInla9rqz62YIFOg08Fv///LPK30kLjngQCgGKgYB5HO+ibn';

async function readAloud(
  body: { text: string; pace?: number },
  signal: RequestInit['signal'],
): Promise<Response> {
  const wrong = await inTrouble('bulbul', signal, { audios: [] });
  if (wrong) return wrong;
  const words = body.text.split(/\s+/).length / (body.pace ?? 1);
  return Response.json({ request_id: 'fake', audios: [HUM.repeat(Math.max(1, Math.floor(words)))] });
}

/** Refuses what the real one would refuse. */
async function speakLike(form: FormData, signal: RequestInit['signal']): Promise<Response> {
  const wrong = await inTrouble('clone', signal, { audio_b64: '' });
  if (wrong) return wrong;
  const [sample, text] = [form.get('ref_audio'), String(form.get('text'))];
  const secs = sample instanceof Blob ? mp3Seconds(new Uint8Array(await sample.arrayBuffer())) : null;
  if (!secs || secs < 5 || secs > 15 || !text || text.length > 1000)
    return new Response(null, { status: 422 });
  // It lets the clip be as long as its sample, whatever the limit.
  const most = Math.max(secs, Number(form.get('max_audio_duration')));
  const hums = Math.min(text.split(/\s+/).length, Math.floor(most / 0.432));
  return Response.json({ request_id: 'fake', audio_b64: HUM.repeat(Math.max(1, hums)) });
}

/* FLUX */

/** A mango, 96 pixels wide. */
const MANGO =
  'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgAgMAAACf9p+rAAAADFBMVEX////3pyYufTJdQDdMmGnWAAAA/0lEQVR42u3VMW7DIBTG8T8ulaosZegBOvYYHCFHylEyVxk8dSbnqQcPHSqBRJfUggeWXhQlyhAGy/bPH8/YYMOjwetcHAxrV10LNp+7tcRHF/Yw7DowALyfU/xl2QjYriSeE8BvC1vi2EsYMsBPA28QgGMDHiaIeAEGyIc44gRYgDyedgpwFNH+I/E1+AVcBUbxam0FVpEwFTjN9PEl+ItmoivAXDap7XXWh73dGjwD0q2LJ00iq7qaVcWDpqtQwqxI5AqSIpEqyKuJIMbX6SrUMIubWiCJ2gtkUYKn/xPfpy/ulxzHJJKDKDq1Ix8BcmghVoFygAeI4fELv9P2B/e6M8hBE7ZhAAAAAElFTkSuQmCC';

type Drawing = { input_references?: { image_url: { url: string } }[] };

/** A picture that should be changed comes back as it was. */
async function draw(body: Drawing, signal: RequestInit['signal']): Promise<Response> {
  const wrong = await inTrouble('flux', signal, { data: [] });
  const [, sheet] = body.input_references?.[0]?.image_url.url.split(',') ?? [];
  const picture = sheet
    ? { b64_json: sheet, media_type: 'image/jpeg' }
    : { b64_json: MANGO, media_type: 'image/png' };
  return wrong ?? Response.json({ created: 0, data: [picture] });
}
