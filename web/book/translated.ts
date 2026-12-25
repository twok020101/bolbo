import { useEffect, useMemo, useState } from 'preact/hooks';
import type { TranslatedSection } from '../../shared/api.ts';
import { type Block, type Book, chapterOf, nextSection, sentencesOf } from '../../shared/book.ts';
import { isLanguage, LANGUAGES, type Language } from '../../shared/languages.ts';
import type { Lang } from '../../shared/story.ts';
import { isUpload } from '../../shared/upload.ts';
import { api } from '../api.ts';

/** A book in another language. The server translates one section at a time, once for everyone. */

/** The languages a book can be read in, its own first. */
export function languagesOf(book: Book): string[] {
  if (!book.lang) return ['hi', 'en'];
  // The server doesn't have the books that people open on their phone.
  if (isUpload(book.id)) return [book.lang];
  return [book.lang, ...Object.keys(LANGUAGES).filter((lang) => lang !== book.lang)];
}

/** What someone who asks for a translation wants: their own language, or else the other one of the two. */
export const otherThan = (lang: string, own: Lang): Lang => (lang !== own ? own : own === 'hi' ? 'en' : 'hi');

const asked = new Map<string, Promise<TranslatedSection>>();

/** Asks once. What failed, or came back incomplete, is asked again the next time. */
export function translate(book: string, n: number, lang: Language): Promise<TranslatedSection> {
  const name = `${book}/${n}/${lang}`;
  const known = asked.get(name);
  if (known) return known;
  const asking = api.translate(book, n, lang);
  asked.set(name, asking);
  asking.then(
    ({ left }) => left.length > 0 && asked.delete(name),
    () => asked.delete(name),
  );
  return asking;
}

/** The same blocks, with every sentence that has been translated in its place. */
export function translatedBlocks(blocks: Block[], sections: TranslatedSection[]): Block[] {
  const lines = new Map<number, string[]>();
  for (const { from, blocks: translated, left } of sections) {
    for (const [i, sentences] of translated.entries()) {
      const at = from[0] + i;
      const block = blocks[at];
      if (!block || left.includes(at)) continue;
      const whole = lines.get(at) ?? sentencesOf(block);
      whole.splice(i === 0 ? from[1] : 0, sentences.length, ...sentences);
      lines.set(at, whole);
    }
  }
  return blocks.map((block, at) => {
    const sentences = lines.get(at);
    if (!sentences) return block;
    let length = 0;
    const s = sentences.map((sentence) => {
      length += sentence.length;
      return length - sentence.length;
    });
    const { k, art, notes } = block;
    return { k, t: sentences.join(''), s, ...(art && { art }), ...(notes && { notes }) };
  });
}

export type Translating = 'busy' | 'failed' | undefined;

/** The blocks in `lang`, as far as they are translated: the section `n` that is being read, and the next one. */
export function useTranslated(
  book: Book,
  blocks: Block[] | undefined,
  lang: string,
  n: number,
): { blocks?: Block[]; state: Translating } {
  /** By language, and then by section. */
  const [sections, setSections] = useState<Record<string, Record<number, TranslatedSection>>>({});
  const [state, setState] = useState<Translating>();
  const wanted = book.lang && lang !== book.lang && isLanguage(lang) ? lang : undefined;

  useEffect(() => {
    if (!wanted) return setState(undefined);
    let left = false;
    const get = async (section: number) => {
      const found = await translate(book.id, section, wanted);
      if (left || chapterOf(section) !== chapterOf(n)) return;
      setSections((all) => ({ ...all, [wanted]: { ...all[wanted], [section]: found } }));
    };
    setState('busy');
    get(n).then(
      () => {
        if (left) return;
        setState(undefined);
        const next = nextSection(book, n);
        // Ready before they get there. If it fails, they are told when they do.
        if (next) get(next.n).catch(() => undefined);
      },
      () => left || setState('failed'),
    );
    return () => {
      left = true;
    };
  }, [book, wanted, n]);

  const here = wanted && sections[wanted];
  const shown = useMemo(
    () => (blocks && here ? translatedBlocks(blocks, Object.values(here)) : blocks),
    [blocks, here],
  );
  return { blocks: shown, state };
}
