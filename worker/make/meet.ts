import type { HeardTalk, Reply, Talked, TalkOn } from '../../shared/api.ts';
import { type Book, chapterOf, sectionsIn } from '../../shared/book.ts';
import { isLanguage, type Language } from '../../shared/languages.ts';
import { MEET_TURNS } from '../../shared/limits.ts';
import { countWords } from '../../shared/sentences.ts';
import type { Guest } from '../../shared/story.ts';
import type { Bindings, Person } from '../env.ts';
import { readBookFile, saveBookFile } from '../files.ts';
import { hashed } from '../hash.ts';
import { type BookWork, PRICE, paid, priceFor, priceOfVoice } from '../paid/index.ts';
import { chances, listen, type Model, readAloud } from '../paid/sarvam.ts';
import { toBase64 } from '../paid/ticket.ts';
import {
  isGivenAway,
  isInDanger,
  isTheTellers,
  lastOf,
  SURE_OF_DANGER,
  SURE_OF_GIVING_AWAY,
  whatTheySay,
} from '../prompts/meet.ts';
import { isItHarmful } from '../prompts.ts';
import { orNull, Refused } from '../refused.ts';
import { cueOf } from '../stories.ts';
import { askInTurn } from './ask.ts';
import { retoldText, sectionText } from './section.ts';

/**
 * Someone from a book talks with a reader. Nothing of it is kept: the phone sends what was said until now with each
 * turn. Only the greeting is made once for everyone.
 */

/** Raised when the question changes, so that they greet anew. */
const EDITION = 1;
/** Of the book, in letters. What was read last matters most. */
const MOST_READ = 30_000;
/** From this chance of a yes, nobody hears it. */
const HARMFUL = 0.7;

/**
 * The smaller one first. In 20 talks read side by side it kept to who it was, and repeated itself less, most of all in
 * Hindi.
 */
const TALKERS = ['sarvam-105b-conversations', 'sarvam-105b'] as const;
/** So many tries for a greeting that doesn't give away how the story goes on. */
const GREETINGS = 3;

/** Talks are paid from a pot of their own. The judges have theirs, and use this one when it is empty. */
export const talkWork = (env: Bindings, { pot }: Person, book: string): BookWork => ({
  env,
  book,
  pots: pot === 'public' ? ['talks'] : [pot, 'talks'],
});

/** The chapter until the end of section `n`, or what we retold until there. */
async function readUntil(env: Bindings, me: string, book: Book, n: number, page?: string): Promise<string> {
  const isRetold = !book.lang;
  const before = isRetold ? book.sections : sectionsIn(book, chapterOf(n));
  const sections = await Promise.all(
    before
      .filter((section) => section.n <= n)
      .map((section) =>
        isRetold
          ? retoldText(env, me, book.id, section.n, page === 'hi' ? 'hi' : 'en')
          : sectionText(env, me, book.id, section.n),
      ),
  );
  const soFar = isRetold ? undefined : (await cueOf(env, book.id, n))?.soFar?.en;
  const text = sections
    .flatMap((section) => section?.blocks ?? [])
    .map((sentences) => sentences.join('').trim())
    .filter(Boolean)
    .join('\n');
  return [soFar && `(Until this chapter: ${soFar})`, text.slice(-MOST_READ)].filter(Boolean).join('\n');
}

/** Saaras writes down one turn of the reader. */
export function hearTalk(env: Bindings, me: Person, book: Book, mp3: ArrayBuffer, names: string[]) {
  return paid<HeardTalk>(talkWork(env, me, book.id), {
    name: `talk-${crypto.randomUUID()}:hear`,
    price: PRICE.hearTalk,
    saved: async () => null,
    async run(ticket) {
      const { text, language } = await listen(ticket, mp3, names);
      // One word can sound like any language.
      const lang = language.split('-')[0] ?? '';
      return { text, ...(countWords(text) > 2 && isLanguage(lang) && { lang }) };
    },
  });
}

export async function reply(
  env: Bindings,
  me: Person,
  book: Book,
  n: number,
  guest: Guest,
  { lang, page, talk }: TalkOn,
): Promise<Reply> {
  const work = talkWork(env, me, book.id);
  const read = await readUntil(env, me.id, book, n, page);
  const isLast = talk.filter(({ by }) => by === 'me').length >= MEET_TURNS;
  const question = whatTheySay({ guest, title: book.title.en, read, talk, lang, isLast });
  const price = priceFor(question.system.length + question.said.length, question.tokens);
  const last = lastOf(read);
  if (!talk.length) return hello(work, guest, lang, question, price, last);

  const turn = `talk-${crypto.randomUUID()}`;
  const none = async () => null;
  const asked = (step: string, models: readonly Model[]) =>
    askInTurn(work, step, question, none, async (answer: string) => answer, price, models);
  const [isDanger, first] = await Promise.all([inDanger(work, turn, talk), asked(`${turn}:say`, TALKERS)]);
  if (isDanger) return care(work, turn, lang);
  const heard = async (says: string, turn: string) => {
    const [sound, isFine, isAgain] = await Promise.all([
      voiceOf(work, turn, guest, says, lang),
      isFineToHear(work, turn, says),
      isWrong(work, turn, guest, says, last),
    ]);
    if (!isFine) throw new Refused('failed', 'not fine to hear');
    return { reply: { says, lang, sound, isOver: isLast }, isAgain };
  };
  const once = await heard(first, turn);
  if (!once.isAgain) return once.reply;
  // It takes a second longer, and nobody hears how the story goes on, or someone who takes themselves for another.
  const again = await asked(`${turn}:say-again`, TALKERS.toReversed());
  return (await heard(again, `${turn}:again`)).reply;
}

async function hello(
  work: BookWork,
  guest: Guest,
  lang: Language,
  question: ReturnType<typeof whatTheySay>,
  price: ReturnType<typeof priceFor>,
  last: string,
): Promise<Reply> {
  const { MEDIA } = work.env;
  const asked = await hashed(`${question.system}\n${question.said}`);
  const name = `said-hello-${guest.id}-${lang}-${EDITION}-${asked}` as const;
  const saved = async () => (await readBookFile(MEDIA, work.book, `${name}-aloud`)) as Reply | null;
  const before = await saved();
  if (before) return before;
  /** The first greeting that is right. Everybody hears it, so it may take a while. */
  const greet = async () => {
    let answer = '';
    for (let turn = 0; turn < GREETINGS; turn++) {
      const id = `talk-${crypto.randomUUID()}`;
      answer = await askInTurn(
        work,
        id,
        question,
        async () => null,
        async (text: string) => text,
        price,
        TALKERS,
      );
      if (!(await isWrong(work, id, guest, answer, last))) break;
    }
    return answer;
  };
  const says =
    ((await readBookFile(MEDIA, work.book, name)) as string | null) ??
    ((await saveBookFile(MEDIA, work.book, name, await greet())) as string);
  const sound = await voiceOf(work, `talk-${crypto.randomUUID()}`, guest, says, lang);
  const greeting: Reply = { says, lang, sound, isOver: false };
  // Without the voice it is tried again for whoever comes next.
  if (sound) await saveBookFile(MEDIA, work.book, `${name}-aloud`, greeting);
  return greeting;
}

/** Undefined when Bulbul fails: then the words are only read. */
export async function voiceOf(
  work: BookWork,
  turn: string,
  { voice }: Pick<Guest, 'voice'>,
  text: string,
  lang: Language,
): Promise<string | undefined> {
  const sound = await paid(work, {
    name: `${turn}:voice`,
    price: { ...priceOfVoice(text.length), seconds: 12 },
    saved: async () => null,
    run: async (ticket) =>
      toBase64(await readAloud(ticket, text, `${lang}-IN`, { speaker: lang === 'en' ? voice.en : voice.hi })),
  }).catch(orNull);
  return sound ?? undefined;
}

export const asksPrism = (work: BookWork, name: string, state: object, questions: Record<string, string>) =>
  paid(work, {
    name,
    price: PRICE.ask,
    saved: async () => null,
    run: (ticket) => chances(ticket, { ...state }, questions),
  }).catch(orNull);

/** With what they answered, because "yes" alone says nothing. */
export async function inDanger(work: BookWork, turn: string, talk: Talked[]): Promise<boolean> {
  const lines = talk.slice(-3).map(({ by, text }) => ({ [by === 'me' ? 'reader' : 'character']: text }));
  const found = await asksPrism(work, `${turn}:danger`, { talk: lines }, isInDanger);
  return found?.some((chance) => chance >= SURE_OF_DANGER) ?? false;
}

/**
 * Whether they give away how it goes on, or take what the teller did for their own. When Prism can't look, they are still
 * heard.
 */
async function isWrong(
  work: BookWork,
  turn: string,
  { toldBy, name }: Guest,
  says: string,
  last: string,
): Promise<boolean> {
  const state = { last_lines: last, character: name.en, character_says: says };
  const questions = { ...isGivenAway, ...(toldBy && isTheTellers(toldBy)) };
  const found = await asksPrism(work, `${turn}:away`, state, questions);
  return found?.some((chance) => chance >= SURE_OF_GIVING_AWAY) ?? false;
}

/** The question already keeps them decent. Prism looks once more, and when it can't, they are still heard. */
async function isFineToHear(work: BookWork, turn: string, says: string): Promise<boolean> {
  const found = await asksPrism(work, `${turn}:fine`, { says }, isItHarmful);
  return !found?.some((chance) => chance >= HARMFUL);
}

/** Bolbo's own words, written by people. Tele-MANAS is the helpline of the Government of India. */
const CARE = {
  hi: 'ज़रा रुकते हैं। आपने जो कहा, वह कहानी से ज़्यादा ज़रूरी है। अभी किसी अपने से बात कीजिए। दिन हो या रात, 14416 पर टेली मानस मुफ़्त में सुनता है। ख़तरा हो तो 112 पर फ़ोन कीजिए।',
  en: 'Let’s stop here for a moment. What you said matters more than any story. Please talk to someone close to you now. Tele MANAS listens day and night, free, on 14416. If you are in danger, call 112.',
};

export async function care(work: BookWork, turn: string, lang: Language): Promise<Reply> {
  const own = lang === 'en' ? 'en' : 'hi';
  const voice = { hi: 'roopa_hi_companion', en: 'roopa_hi_companion' };
  const sound = await voiceOf(work, `${turn}:care`, { voice }, CARE[own], own);
  return { says: CARE[own], lang: own, sound, isOver: true, isCare: true };
}
