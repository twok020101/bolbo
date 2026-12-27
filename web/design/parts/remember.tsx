import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import './remember.css';

/** Letters of a sentence on each side of the word. Some writers go on for half a page. */
const AROUND = 130;

/** The word in its sentence again, as it stood in the book, and what it means once they asked for it. */
export function WithWord({
  word,
  sentence,
  lang,
  meaning,
}: {
  word: string;
  sentence: string;
  /** Of the page. */
  lang: string;
  meaning?: string;
}) {
  const answer = useRef<HTMLParagraphElement>(null);
  // On a small phone it would be below what can be seen.
  useEffect(() => {
    if (meaning) answer.current?.scrollIntoView({ block: 'nearest' });
  }, [meaning]);
  const at = Math.max(0, sentence.indexOf(word));
  const [before, after] = [sentence.slice(0, at), sentence.slice(at + word.length)];
  return (
    <div class="b-with-word">
      <blockquote lang={lang}>
        {before.length > AROUND ? `… ${before.slice(-AROUND).replace(/^\S*\s/, '')}` : before}
        <mark>{word}</mark>
        {after.length > AROUND ? `${after.slice(0, AROUND).replace(/\s\S*$/, '')} …` : after}
      </blockquote>
      <p role="status" ref={answer}>
        {meaning}
      </p>
    </div>
  );
}

/** Where the writer says it. */
export const FromBook = ({ lang, children }: { lang: string; children: ComponentChildren }) => (
  <blockquote class="b-from-book" lang={lang}>
    {children}
  </blockquote>
);
