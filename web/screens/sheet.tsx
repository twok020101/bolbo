import { useState } from 'preact/hooks';
import type { TellingView } from '../../shared/api.ts';
import { type Book, chapterOf } from '../../shared/book.ts';
import type { Telling } from '../../shared/telling.ts';
import { TextButton } from '../design/parts/buttons.tsx';
import { Page } from '../design/parts/page.tsx';
import { Choices } from '../design/parts/slip.tsx';
import { sendLink } from '../link.ts';
import { toPath } from '../route.ts';
import { useLang } from '../session.ts';
import { musicOf } from '../stage/files.ts';
import { musicOn, setMusic } from '../stage/stage.ts';
import { titleOf, useCue, useText } from '../stories.ts';
import { AS_TOLD, type Choice, choicesFor } from '../subtitles.ts';
import { languageName, words } from '../words.ts';

/** What can be on the page under a video, below its fold. */

type LinksProps = {
  view: TellingView;
  book: Book;
  /** What the next reel is, once we know. */
  after?: string;
  /** Missing when the fold does the same. */
  onNext?: () => void;
  /** These two are here only where there is no room for them on the video. */
  onLanguage?: () => void;
  onFollow?: (on: boolean) => void;
  /** They want to report it, or to delete their own. Both ask once more. */
  onAsk: (to: 'report' | 'remove') => void;
};

/** The line this part stops on, and the smaller choices. */
export function Links({
  view: { telling, teller, mine, followed, audience },
  book,
  after,
  onNext,
  onLanguage,
  onFollow,
  onAsk,
}: LinksProps) {
  const lang = useLang();
  const say = words[lang];
  const { id, part } = telling;
  const last = useCue(book.id, part)?.last?.[lang];
  return (
    <>
      {last && (
        <p class="peek" lang={lang}>
          {last}
        </p>
      )}
      <div class="links">
        {onNext && <TextButton onClick={onNext}>{after ?? say.watch.nextVideo}</TextButton>}
        {audience === 'everyone' && (
          <Send id={id} title={`${titleOf(book.id, part, lang)}: ${teller.name}`} />
        )}
        {onLanguage && (
          <span class="narrow">
            <TextButton onClick={onLanguage}>{say.watch.language}</TextButton>
          </span>
        )}
        {onFollow && (
          <span class="tiny">
            <TextButton onClick={() => onFollow(!followed)}>
              {followed ? say.watch.following : say.watch.follow}
            </TextButton>
          </span>
        )}
        {musicOf(book.id) && <Music />}
        <TextButton onClick={() => onAsk(mine ? 'remove' : 'report')}>
          {mine ? say.watch.remove : say.watch.report}
        </TextButton>
      </div>
    </>
  );
}

type LanguagesProps = { telling: Telling; now: Choice; onChoose: (choice: Choice) => void };

/** What language the words on the video are in. The voice stays the teller's own. */
export function Languages({ telling, now, onChoose }: LanguagesProps) {
  const { readIn, asTold } = words[useLang()].watch;
  return (
    <div class="languages">
      <Choices
        label={readIn}
        now={now}
        onChoose={onChoose}
        options={choicesFor(telling).map((is) =>
          is === AS_TOLD ? { is, name: asTold } : { is, name: languageName(is), lang: is },
        )}
      />
    </div>
  );
}

/** The page that comes up over the video, before the screen it belongs to. */
export function NextPage({ book, n }: { book: Book; n: number }) {
  const lang = useLang();
  const text = useText(book, chapterOf(n), lang);
  return typeof text === 'object' ? <Page book={book} n={n} lang={lang} text={text} /> : null;
}

function Send({ id, title }: { id: string; title: string }) {
  const { send, copied } = words[useLang()].watch;
  const [done, setDone] = useState(false);
  const onSend = async () => {
    // It may be refused. The same link is in the browser's address bar.
    const how = await sendLink(toPath({ at: 'watch', id }), title);
    setDone(how === 'copied');
  };
  return <TextButton onClick={onSend}>{done ? copied : send}</TextButton>;
}

function Music() {
  const { musicOff, musicOn: turnOn } = words[useLang()].watch;
  const [on, setOn] = useState(musicOn);
  const onTap = () => {
    setMusic(!on);
    setOn(!on);
  };
  return <TextButton onClick={onTap}>{on ? musicOff : turnOn}</TextButton>;
}
