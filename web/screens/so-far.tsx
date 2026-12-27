import { useEffect, useState } from 'preact/hooks';
import type { SoFarSaid } from '../../shared/api.ts';
import { type Book, chapterOf, type Spot, sectionBefore } from '../../shared/book.ts';
import type { Language } from '../../shared/languages.ts';
import { api } from '../api.ts';
import { useVoice, voiceOf } from '../audio/turn.ts';
import { withBook } from '../book/sent.ts';
import { Button, Pair } from '../design/parts/buttons.tsx';
import { PaperSlip } from '../design/parts/slip.tsx';
import { TryAgain } from '../design/parts/trouble.tsx';
import { useLang } from '../session.ts';
import '../design/parts/arrived.css';
import { speak } from '../stage/stage.ts';
import { useWork } from '../wait.ts';
import { words } from '../words.ts';

/** Someone comes back to a book after a day or more. Nothing is made before they ask for it. */
export function BackSlip({ onTell, onRead }: { onTell: () => void; onRead: () => void }) {
  const { read } = words[useLang()];
  return (
    <PaperSlip at="bottom" label={read.welcomeBack}>
      <div class="b-arrived">
        <p>{read.welcomeBack}</p>
        <Pair>
          <Button onClick={onTell}>{read.soFar}</Button>
          <Button onClick={onRead}>{read.goOn}</Button>
        </Pair>
      </div>
    </PaperSlip>
  );
}

type Props = {
  book: Book;
  /** The section they are in, and the paragraph their page begins with. */
  n: number;
  at: Spot;
  lang: Language;
  onRead: () => void;
};

/** What happened until this page, read to them. Call it inside a tap, after unlock(). */
export function SoFarSlip({ book, n, at, lang, onRead }: Props) {
  const { read } = words[useLang()];
  const [said, setSaid] = useState<SoFarSaid>();
  const [voice, setVoice] = useVoice();
  const [isOn, setOn] = useState(false);
  const work = useWork();

  const load = () =>
    void work.run(
      // The chapter before this one may tell most of it.
      async () => {
        const before = sectionBefore(book, n);
        if (before) await withBook(book, chapterOf(before.n), async () => undefined);
        const said = await withBook(book, chapterOf(n), () => api.soFar(book.id, n, { at, lang }));
        return { said, voice: said.sound ? await voiceOf(said.sound) : undefined };
      },
      ({ said, voice }) => {
        setSaid(said);
        setVoice(voice);
        setOn(voice !== undefined);
      },
    );
  useEffect(load, []);

  useEffect(() => {
    if (!voice || !isOn) return;
    let left = false;
    const speech = speak(undefined, voice.url, voice.loud);
    void speech.done.then(() => left || setOn(false));
    return () => {
      left = true;
      speech.stop();
    };
  }, [voice, isOn]);

  return (
    <PaperSlip at="bottom" label={read.soFar}>
      <div class="b-arrived">
        <h2>{read.soFar}</h2>
        {work.why ? (
          <TryAgain why={work.why} onAgain={load} />
        ) : (
          <p class={said && 'so-far'} role="status" lang={said?.lang}>
            {said?.says ?? read.lookingBack}
          </p>
        )}
        {voice ? (
          <Pair>
            <Button onClick={() => setOn(!isOn)}>{isOn ? read.pause : read.hearAgain}</Button>
            <Button onClick={onRead}>{read.goOn}</Button>
          </Pair>
        ) : (
          <Button onClick={onRead}>{read.goOn}</Button>
        )}
      </div>
    </PaperSlip>
  );
}
