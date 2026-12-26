import { useEffect, useState } from 'preact/hooks';
import type { TellingView } from '../shared/api.ts';
import { isLanguage, LANGUAGES, type Language } from '../shared/languages.ts';
import type { Lang } from '../shared/story.ts';
import type { Subtitles, Telling } from '../shared/telling.ts';
import { ApiError, api } from './api.ts';
import { useLang } from './session.ts';
import { newStore } from './store.ts';

/** The words on a reel in another language than its voice: the app's own, until they choose. */

/** The teller's own words, whatever they speak. */
export const AS_TOLD = 'told';
export type Choice = Language | typeof AS_TOLD;

const NAME = 'bolbo-captions';
const saved = localStorage.getItem(NAME) ?? '';
const choice = newStore<Choice | undefined>(isLanguage(saved) || saved === AS_TOLD ? saved : undefined);

/** For this reel and every one after it. */
export function readIn(next: Choice): void {
  localStorage.setItem(NAME, next);
  choice.set(next);
}

const isToldIn = (telling: Telling, lang: string) => telling.lang.startsWith(`${lang}-`);

/** What someone can read this telling in. */
export const choicesFor = (telling: Telling): Choice[] => [
  AS_TOLD,
  ...Object.keys(LANGUAGES)
    .filter(isLanguage)
    .filter((lang) => !isToldIn(telling, lang)),
];

/** A telling isn't translated into its own language. */
export const choiceIn = (telling: Telling, wanted: Choice): Choice =>
  wanted !== AS_TOLD && isToldIn(telling, wanted) ? AS_TOLD : wanted;

export const choiceFor = (telling: Telling, app: Lang, chosen?: Choice): Choice =>
  choiceIn(telling, chosen ?? app);

const asked = new Map<string, Promise<Subtitles>>();

/** `onMaking`: nobody has asked for them before, so it takes a few seconds. */
async function find({ id }: Telling, lang: Language, onMaking: () => void): Promise<Subtitles> {
  try {
    return await api.subtitles(id, lang);
  } catch (error) {
    if (!(error instanceof ApiError) || error.why !== 'gone') throw error;
    onMaking();
    return api.makeSubtitles(id, lang);
  }
}

function subtitlesOf(telling: Telling, lang: Language, onMaking: () => void): Promise<Subtitles> {
  const name = `${telling.id}/${lang}`;
  const known = asked.get(name);
  if (known) return known;
  const asking = find(telling, lang, onMaking);
  asked.set(name, asking);
  asking.catch(() => asked.delete(name));
  return asking;
}

type Shown = {
  now: Choice;
  /** Missing until they are here. Until then the words are the teller's own. */
  subtitles?: Subtitles;
  /** They are being made, or there are none. */
  state?: 'making' | 'missing';
};

export function useSubtitles({ telling, readable }: Pick<TellingView, 'telling' | 'readable'>): Shown {
  const wanted = choiceFor(telling, useLang(), choice.use());
  const now = readable ? wanted : AS_TOLD;
  const [found, setFound] = useState<Omit<Shown, 'now'>>({});

  useEffect(() => {
    setFound({});
    if (now === AS_TOLD) return;
    let left = false;
    const show = (news: Omit<Shown, 'now'>) => left || setFound(news);
    subtitlesOf(telling, now, () => show({ state: 'making' })).then(
      (subtitles) => show({ subtitles }),
      () => show({ state: 'missing' }),
    );
    return () => {
      left = true;
    };
  }, [telling, now]);

  return { now, ...found };
}
