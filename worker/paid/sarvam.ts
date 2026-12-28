import { z } from 'zod';
import { SAMPLE } from '../../shared/limits.ts';
import { secondsOfSound } from '../mp3.ts';
import type { LinesQuestion, Question } from '../prompts.ts';
import { Refused } from '../refused.ts';
import { asJson, fromBase64, readAs, send, type Ticket } from './ticket.ts';

/** Sarvam's requests and replies, as docs.sarvam.ai described them on 25 December 2026. */

const HOST = 'https://api.sarvam.ai';
const headers = ({ key }: Ticket) => ({ 'api-subscription-key': key });

/** With tax and a little more, in paise: Rs 2 for 1,000 letters aloud, and Rs 0.49 for a minute that Saaras listens. */
export const COST = { letter: 0.25, second: 1 };

/* Saaras: speech to text */

/** `start` and `end` are null when Saaras couldn't tell when the word was said. */
const Heard = z.object({
  words: z
    .array(z.object({ text: z.string(), start: z.number().nullable(), end: z.number().nullable() }))
    .default([]),
});
export type SpokenWord = z.infer<typeof Heard>['words'][number];

/** `codemix` writes English words in Latin letters. `verbatim` keeps "umm". Refuses sound over 30 s. */
export async function transcribe(
  ticket: Ticket,
  mp3: ArrayBuffer,
  mode: 'codemix' | 'verbatim',
  names: string[],
): Promise<SpokenWord[]> {
  const form = new FormData();
  form.append('file', new Blob([mp3], { type: 'audio/mpeg' }), 'piece.mp3');
  form.append('model', 'saaras:v4');
  form.append('mode', mode);
  form.append('language_code', 'unknown');
  form.append('timestamp_granularity', 'word');
  if (names.length) form.append('keyterms', JSON.stringify(names));
  ticket.count?.(secondsOfSound(mp3) * COST.second);
  const reply = await send(ticket, `${HOST}/speech-to-text`, { headers: headers(ticket), body: form }, Heard);
  return reply.words;
}

const Said = z.object({ transcript: z.string().nullish(), language_code: z.string().nullish() });

/** What somebody said in a talk, as text, and in which language, such as 'ta-IN'. */
export async function listen(
  ticket: Ticket,
  mp3: ArrayBuffer,
  names: string[],
): Promise<{ text: string; language: string }> {
  const form = new FormData();
  form.append('file', new Blob([mp3], { type: 'audio/mpeg' }), 'turn.mp3');
  form.append('model', 'saaras:v4');
  form.append('mode', 'codemix');
  form.append('language_code', 'unknown');
  if (names.length) form.append('keyterms', JSON.stringify(names));
  const reply = await send(ticket, `${HOST}/speech-to-text`, { headers: headers(ticket), body: form }, Said);
  return {
    text: (reply.transcript ?? '').replace(/\s+/g, ' ').trim(),
    language: reply.language_code ?? '',
  };
}

/* Dictate: what someone meant to say, without “umm” and what they took back */

const Dictated = z.object({ text: z.string(), language_code: z.string().nullish() });

/** Up to 30 s. Names come out as they are written in `pages`, up to 50,000 letters of a book. */
export async function dictate(
  ticket: Ticket,
  mp3: ArrayBuffer,
  pages: string,
): Promise<{ text: string; language: string }> {
  const form = new FormData();
  form.append('file', new Blob([mp3], { type: 'audio/mpeg' }), 'question.mp3');
  form.append('mode', 'codemix');
  if (pages) form.append('context', JSON.stringify({ reference: pages }));
  const reply = await send(ticket, `${HOST}/v2/dictate`, { headers: headers(ticket), body: form }, Dictated);
  return { text: reply.text.replace(/\s+/g, ' ').trim(), language: reply.language_code ?? '' };
}

/* EmbeddingGemma, in Sarvam's Token Factory: what a text is about, as 768 numbers */

const Vectors = z.object({
  data: z.array(z.object({ index: z.number(), embedding: z.array(z.number()).min(1) })),
});
/** In one request. */
const TEXTS = 64;

/** The model wants to know which of the two a text is. */
export const embedPassages = (ticket: Ticket, passages: string[]) =>
  embed(
    ticket,
    passages.map((text) => `title: none | text: ${text}`),
  );
export const embedQuestion = async (ticket: Ticket, asked: string): Promise<number[]> =>
  (await embed(ticket, [`task: question answering | query: ${asked}`]))[0] ?? [];

async function embed(ticket: Ticket, texts: string[]): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let from = 0; from < texts.length; from += TEXTS) {
    const input = texts.slice(from, from + TEXTS);
    const body = asJson(headers(ticket), { model: 'embeddinggemma-2', input });
    const { data } = await send(ticket, `${HOST}/v2/embeddings`, body, Vectors);
    if (data.length !== input.length) throw new Refused('failed', 'a text without a vector');
    vectors.push(...data.toSorted((a, b) => a.index - b.index).map(({ embedding }) => embedding));
  }
  return vectors;
}

/* 105B */

/** The second is the fallback for the first. */
export const MODELS = ['sarvam-105b', 'sarvam-105b-conversations'] as const;
export type Model = (typeof MODELS)[number];

const Reply = z.object({
  choices: z.tuple(
    [z.object({ finish_reason: z.string(), message: z.object({ content: z.string().nullable() }) })],
    z.unknown(),
  ),
});

/** A question with an answer of a fixed shape. */
export async function ask<T>(ticket: Ticket, model: Model, question: Question<T>): Promise<T> {
  const { $schema: _, ...schema } = z.toJSONSchema(question.answer);
  const text = await chat(ticket, model, question, JSON.stringify(question.said), {
    response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } },
  });
  return readAs(question.answer, parsed(text));
}

/** A question with an answer in plain lines. */
export async function askInLines<T>(ticket: Ticket, model: Model, question: LinesQuestion<T>): Promise<T> {
  const answer = question.read(await chat(ticket, model, question, question.said));
  if (answer === null) throw new Refused('failed', 'no line in its place');
  return answer;
}

async function chat(
  ticket: Ticket,
  model: Model,
  { system, tokens }: { system: string; tokens: number },
  said: string,
  shape?: object,
): Promise<string> {
  const body = asJson(headers(ticket), {
    model,
    reasoning_effort: 'none',
    temperature: 0,
    max_tokens: tokens,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: said },
    ],
    ...shape,
  });
  const { choices } = await send(ticket, `${HOST}/v2/chat/completions`, body, Reply);
  const [{ finish_reason, message }] = choices;
  if (finish_reason !== 'stop') throw new Refused('failed', `stopped by ${finish_reason}`);
  return message.content ?? '';
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null; // No question accepts null, so this is refused like any other wrong answer.
  }
}

/* Prism: how likely is a yes? */

const Decisions = z.object({ answers: z.record(z.string(), z.object({ noul: z.number() })) });

/** The chance, 0 to 1, that the answer to each question is yes. */
export async function chances(
  ticket: Ticket,
  state: Record<string, unknown>,
  questions: Record<string, string>,
): Promise<number[]> {
  const asked = Object.entries(questions).map(([id, instructions]) => [id, { type: 'noul', instructions }]);
  const body = asJson(headers(ticket), {
    model: 'sarvam-prism',
    state,
    questions: Object.fromEntries(asked),
  });
  const { answers } = await send(ticket, `${HOST}/v2/systemone`, body, Decisions);
  return Object.keys(questions).map((id) => {
    const answer = answers[id];
    if (!answer) throw new Refused('failed', 'a question without an answer');
    return answer.noul;
  });
}

/* Document AI: the words on a photo */

const Job = z.object({ job_id: z.string().regex(/^[\w-]+$/), status: z.string() });
const Results = z.object({
  documents: z.array(
    z.object({
      pages: z
        .array(
          z.object({
            blocks: z
              .array(z.object({ text: z.string(), layout_tag: z.string(), reading_order: z.number() }))
              .default([]),
          }),
        )
        .default([]),
    }),
  ),
});
export type FoundBlock = z.infer<typeof Results>['documents'][number]['pages'][number]['blocks'][number];

/** In milliseconds, between two questions whether it is done. */
const LOOK_AGAIN = 700;

/** Everything that stands on one page. Sarvam makes a job of it, and keeps the photo for 8 days. */
export async function readPage(ticket: Ticket, jpeg: ArrayBuffer, language: string): Promise<FoundBlock[]> {
  const form = new FormData();
  form.append('file', new Blob([jpeg], { type: 'image/jpeg' }), 'page.jpg');
  form.append('language', language);
  form.append('output_format', 'json');
  const jobs = `${HOST}/doc-ai/v1/job`;
  let job = await send(ticket, `${jobs}/parse`, { headers: headers(ticket), body: form }, Job);
  const get = { method: 'GET', headers: headers(ticket) };
  while (!/completed|failed|rejected/.test(job.status)) {
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN));
    job = await send(ticket, `${jobs}/${job.job_id}/status`, get, Job);
  }
  if (!job.status.includes('completed')) throw new Refused('failed', `the page is ${job.status}`);
  const { documents } = await send(ticket, `${jobs}/${job.job_id}/results`, get, Results);
  return documents.flatMap(({ pages }) => pages.flatMap(({ blocks }) => blocks));
}

/* Bulbul: text to speech */

const Speech = z.object({ audios: z.tuple([z.string().min(1)], z.unknown()) });

/** Bolbo's own voice, for what someone typed. */
const BOLBO = 'roopa_hi_companion';

/** Reads up to 2,500 letters aloud, as an MP3. `pace` is 0.5 to 2. */
export async function readAloud(
  ticket: Ticket,
  text: string,
  language: string,
  { speaker = BOLBO, pace = 1 } = {},
): Promise<ArrayBuffer> {
  const body = asJson(headers(ticket), {
    text,
    language_code: language,
    model: 'bulbul:v4-flash',
    speaker,
    pace,
    output_audio_codec: 'mp3',
    speech_sample_rate: 24_000,
  });
  ticket.count?.(text.length * COST.letter);
  const { audios } = await send(ticket, `${HOST}/text-to-speech`, body, Speech);
  return fromBase64(audios[0]);
}

/* Instant voice cloning: text to speech in someone's own voice */

const Cloned = z.object({ audio_b64: z.string().min(1) });

/** Letters in a second, at an easy pace. */
const PACE = 15;

/**
 * How long a copied voice may speak, in seconds, when `time` is left. With time to spare it said the last words again, or
 * made some up.
 */
export const timeFor = (text: string, time: number): number =>
  Math.max(SAMPLE.least, Math.min(time, text.length / PACE));

/**
 * Says up to 1,000 letters in the voice of `sample`: 5 to 15 s of one person. It speaks faster when that would take
 * longer than `most` seconds, or than the sample if that is longer. The sample goes along each time, so Sarvam keeps no voice of anyone.
 */
export async function speakLike(
  ticket: Ticket,
  sample: ArrayBuffer,
  { text, language, most }: { text: string; language: string; most: number },
): Promise<ArrayBuffer> {
  const form = new FormData();
  form.append('ref_audio', new Blob([sample], { type: 'audio/mpeg' }), 'sample.mp3');
  form.append('text', text);
  form.append('language_code', language);
  form.append('max_audio_duration', most.toFixed(2));
  form.append('output_audio_codec', 'mp3');
  form.append('speech_sample_rate', '24000');
  form.append('enable_qc', 'true');
  ticket.count?.(text.length * COST.letter);
  const reply = await send(ticket, `${HOST}/voices/clone`, { headers: headers(ticket), body: form }, Cloned);
  return fromBase64(reply.audio_b64);
}
