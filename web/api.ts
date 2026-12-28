/** The only place that talks to our server. What travels is described in shared/api.ts. */

import type {
  AskAloud,
  AskBook,
  AskSoFar,
  AskWord,
  Audience,
  BookSaid,
  Family,
  FamilyVideo,
  Feed,
  Heard,
  HeardTalk,
  MakeTelling,
  Me,
  Met,
  MyBook,
  NewBook,
  PersonPage,
  Prepared,
  ReadPhoto,
  Recall,
  Recalled,
  Refusal,
  Reply,
  SentBook,
  SoFarSaid,
  StartAnswer,
  StartTelling,
  StoryFilm,
  TalkOn,
  TellingView,
  Told,
  TranslatedSection,
  Watched,
  WordMeaning,
} from '../shared/api.ts';
import type { Chapter } from '../shared/book.ts';
import type { Language } from '../shared/languages.ts';
import type { Cast, Subtitles, Telling, Thing } from '../shared/telling.ts';

export class ApiError extends Error {
  constructor(readonly why: Refusal | 'offline') {
    super(why);
  }
}

type Options = {
  query?: Record<string, string>;
  json?: unknown;
  body?: Blob;
  signal?: AbortSignal;
  /** Finish sending it when the person closes the page right after a tap. */
  keepalive?: boolean;
  /** Only the owner's page has one. */
  adminKey?: string;
};

/** For screens/admin.tsx. Every other screen uses `api`. */
export async function send(
  method: string,
  path: string,
  { query, json, body, signal, keepalive, adminKey }: Options = {},
): Promise<Response> {
  const address = query ? `/api${path}?${new URLSearchParams(query)}` : `/api${path}`;
  const headers = new Headers();
  if (json !== undefined) headers.set('content-type', 'application/json');
  if (adminKey) headers.set('x-admin-key', adminKey);
  let reply: Response;
  try {
    reply = await fetch(address, {
      method,
      headers,
      signal,
      keepalive,
      body: json === undefined ? body : JSON.stringify(json),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('offline');
  }
  if (reply.ok) return reply;
  const refusal: { error?: Refusal } = await reply.json().catch(() => ({}));
  throw new ApiError(refusal.error ?? 'failed');
}

/** What is in a reply. The connection can be lost while it comes, too. */
const read = <T>(content: Promise<T>, signal?: AbortSignal): Promise<T> =>
  content.catch((error: unknown) => {
    if (signal?.aborted) throw error;
    throw new ApiError('offline');
  });

const ask = async <T>(method: string, path: string, options?: Options): Promise<T> =>
  read((await send(method, path, options)).json());
const tell = async (method: string, path: string, options?: Options): Promise<void> => {
  await send(method, path, options);
};

export const api = {
  /** Makes this browser a person, if it isn't one yet. Reading and watching work without it. */
  join: (judge?: string) => ask<Me>('POST', '/me', { json: { judge } }),
  /** Fails with 'gone' for someone who has no cookie yet. */
  me: async (): Promise<Me> => {
    const me = await ask<Me | null>('GET', '/me');
    if (!me) throw new ApiError('gone');
    return me;
  },
  rename: (name: string) => ask<Me>('PATCH', '/me', { json: { name } }),
  /** Every telling of theirs with its answers, and every book they sent. */
  removeAll: () => tell('DELETE', '/me'),

  start: (telling: StartTelling) => tell('POST', '/tellings', { json: telling }),
  /** `at` is where the piece starts in the recording, in seconds. */
  piece: (id: string, n: number, at: number, mp3: Blob) =>
    ask<Heard>('PUT', `/tellings/${id}/pieces/${n}`, { body: mp3, query: { at: at.toFixed(3) } }),
  speak: async (id: string, text: string) =>
    read((await send('POST', `/tellings/${id}/speak`, { json: { text } })).blob()),
  scenes: (id: string, body: Told) => tell('POST', `/tellings/${id}/scenes`, { json: body }),
  cast: (id: string, body: Told) => ask<Cast>('POST', `/tellings/${id}/cast`, { json: body }),
  make: (id: string, body: MakeTelling) => ask<Telling>('POST', `/tellings/${id}/make`, { json: body }),
  voice: (id: string, mp3: Blob) => tell('PUT', `/tellings/${id}/voice`, { body: mp3 }),
  draw: (id: string) => ask<Thing>('POST', `/tellings/${id}/draw`),

  telling: (id: string) => ask<TellingView>('GET', `/tellings/${id}`),
  /** The whole file at this address of ours, to have a voice on this phone before it plays. */
  voiceFile: async (address: string, signal: AbortSignal) =>
    read((await send('GET', address.replace('/api', ''), { signal })).blob(), signal),
  /** Lets it speak other languages in a voice like theirs, or takes that back. */
  allowLikeness: (id: string, version: number) =>
    tell('PUT', `/tellings/${id}/likeness`, { json: { version } }),
  /** Makes that voice, if nobody has asked for it before. Then it is at `voiceAddress`. */
  makeVoice: (id: string, lang: Language) => tell('POST', `/tellings/${id}/voices/${lang}`),
  voiceAddress: (id: string, lang: Language) => `/api/media/${id}/voice-${lang}`,
  /** What it says in another language. 'gone' when nobody has asked for that yet. */
  subtitles: (id: string, lang: Language) => ask<Subtitles>('GET', `/tellings/${id}/subtitles/${lang}`),
  makeSubtitles: (id: string, lang: Language) => ask<Subtitles>('POST', `/tellings/${id}/subtitles/${lang}`),
  share: (id: string, audience: Exclude<Audience, 'me'>) =>
    ask<TellingView>('PATCH', `/tellings/${id}`, { json: { audience } }),
  remove: (id: string) => tell('DELETE', `/tellings/${id}`),
  heart: (id: string, on: boolean) =>
    ask<{ hearts?: number }>(on ? 'PUT' : 'DELETE', `/tellings/${id}/heart`, { keepalive: true }),
  /** "Phir kya hua?": lets the teller know someone is waiting for the next part. */
  askNext: (id: string) => tell('PUT', `/tellings/${id}/ask`, { keepalive: true }),
  watched: (id: string, how: Watched) =>
    tell('PUT', `/tellings/${id}/watched`, { json: how, keepalive: true }),
  report: (id: string) => tell('PUT', `/tellings/${id}/report`, { keepalive: true }),

  translate: (book: string, section: number, lang: Language) =>
    ask<TranslatedSection>('POST', `/books/${book}/sections/${section}/${lang}`),
  meaning: (book: string, section: number, word: AskWord) =>
    ask<WordMeaning>('POST', `/books/${book}/sections/${section}/word`, { json: word }),
  aloud: async (book: string, section: number, what: AskAloud) =>
    read((await send('POST', `/books/${book}/sections/${section}/aloud`, { json: what })).blob()),

  /** A line for someone who reads a page aloud: see web/audio/line.ts. */
  line: (book: string, section: number, lang: Language) =>
    new WebSocket(`/api/books/${book}/sections/${section}/follow/${lang}`),

  /** What happened in the book until the place where they stopped. */
  soFar: (book: string, section: number, stopped: AskSoFar) =>
    ask<SoFarSaid>('POST', `/books/${book}/sections/${section}/so-far`, { json: stopped }),

  /** A question for the book, written down. */
  hearQuestion: (book: string, section: number, page: string, mp3: Blob) =>
    ask<HeardTalk>('PUT', `/books/${book}/sections/${section}/hear?page=${page}`, { body: mp3 }),
  /** What the pages they have read say to that. */
  askBook: (book: string, section: number, asked: AskBook) =>
    ask<BookSaid>('POST', `/books/${book}/sections/${section}/ask`, { json: asked }),
  /** Who can be talked with after this section of a book of their own. */
  guests: (book: string, section: number) => ask<Met>('POST', `/meet/${book}/${section}`),
  /** One turn of a talk with someone from the book, written down. */
  hearTalk: (book: string, section: number, mp3: Blob) =>
    ask<HeardTalk>('PUT', `/meet/${book}/${section}/hear`, { body: mp3 }),
  /** What they answer, or how they greet when nothing was said yet. */
  talk: (book: string, section: number, guest: string, talk: TalkOn) =>
    ask<Reply>('POST', `/meet/${book}/${section}/${guest}`, { json: talk }),

  /** One of the two questions about a section they read, and what is told once it is answered. */
  recall: (book: string, section: number, lang: Language, which: number) =>
    ask<Recall>('POST', `/meet/${book}/${section}/recall/${lang}/${which}`),
  /** Whether what they said shows that they still knew it. */
  recalled: (book: string, section: number, lang: Language, which: number, said: string) =>
    ask<Recalled>('POST', `/meet/${book}/${section}/recall/${lang}/${which}/check`, { json: { said } }),

  /** The words on a photo of a page. */
  readPhoto: (lang: Language, photo: Blob) => ask<ReadPhoto>('POST', `/paper/${lang}`, { body: photo }),
  /** A book of their own. The same one again says which chapters are there already. */
  sendBook: (book: NewBook) => ask<SentBook>('POST', '/books', { json: book }),
  sendChapter: (book: string, n: number, chapter: Chapter) =>
    tell('PUT', `/books/${book}/chapters/${n}`, { json: chapter }),
  /** What a telling of this section needs. The first time it is made. */
  prepare: (book: string, section: number) => ask<Prepared>('POST', `/books/${book}/sections/${section}`),
  /** The books of theirs that our server has. */
  myBooks: () => ask<MyBook[]>('GET', '/books'),
  removeBook: (book: string) => tell('DELETE', `/books/${book}`),

  feed: () => ask<Feed>('GET', '/feed'),
  /** Next parts, not yet heard, from people this person follows. */
  following: () => ask<Feed>('GET', '/feed/following'),
  films: () => ask<StoryFilm[]>('GET', '/feed/films'),
  film: (teller: string, story: string) => ask<PersonPage>('GET', `/people/${teller}/films/${story}`),
  follow: (id: string, on: boolean) =>
    tell(on ? 'PUT' : 'DELETE', `/people/${id}/follow`, { keepalive: true }),

  openFamily: (token: string) => ask<Family>('POST', '/family/open', { json: { token } }),
  /** The link to send. A new one shuts out everyone who used the old one. */
  familyLink: (fresh = false) => ask<{ token: string }>('POST', '/family/link', { json: { fresh } }),
  answer: (telling: string, body: StartAnswer) =>
    tell('POST', `/tellings/${telling}/answers`, { json: body }),
  familyVideo: (telling: string) => ask<FamilyVideo>('GET', `/tellings/${telling}/answers`),
};
