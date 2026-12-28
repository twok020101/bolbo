import { useState } from 'preact/hooks';
import type { TellingView } from '../../shared/api.ts';
import { type Book, chapterOf } from '../../shared/book.ts';
import { hasOwnVoice, likenessWords } from '../../shared/consent.ts';
import { TextButton } from '../design/parts/buttons.tsx';
import { Page } from '../design/parts/page.tsx';
import { Choices } from '../design/parts/slip.tsx';
import { sendLink } from '../link.ts';
import { tellerName } from '../names.ts';
import { go, type Route, toPath } from '../route.ts';
import { useLang } from '../session.ts';
import { musicOf } from '../stage/files.ts';
import { musicOn, setMusic } from '../stage/stage.ts';
import { titleOf, useCue, useText } from '../stories.ts';
import { AS_TOLD, type Choice, choicesFor } from '../subtitles.ts';
import type { useVoice } from '../voices.ts';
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
  view: { telling, teller, mine, followed, audience, film },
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
        {film && (
          <TextButton onClick={() => go({ at: 'film', teller: teller.id, story: book.id })}>
            {say.film.enter(film)}
          </TextButton>
        )}
        {onNext && <TextButton onClick={onNext}>{after ?? say.watch.nextVideo}</TextButton>}
        {audience === 'everyone' && (
          <Send
            to={{ at: 'watch', id }}
            title={`${titleOf(book.id, part, lang)}: ${tellerName(teller, lang)}`}
          />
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

type LanguagesProps = {
  view: TellingView;
  /** What they read. */
  now: Choice;
  /** What they hear. */
  voice: Pick<ReturnType<typeof useVoice>, 'now' | 'making' | 'failed'>;
  onRead: (choice: Choice) => void;
  onHear: (choice: Choice) => void;
  /** Only its teller can allow it, or take it back. */
  onAllow: (on: boolean) => void;
};

/** What language the words on the video are in, and the voice, if its teller allows that. */
export function Languages({ view, now, voice, onRead, onHear, onAllow }: LanguagesProps) {
  const lang = useLang();
  const { watch: say } = words[lang];
  const { telling, teller, mine, likeness } = view;
  const named = choicesFor(telling)
    .filter((is) => is !== AS_TOLD)
    .map((is) => ({ is, name: languageName(is), lang: is }));
  const status =
    voice.making && voice.making !== AS_TOLD ? say.speaking : voice.failed ? say.noVoice : undefined;
  if (teller.ai && likeness) {
    const [told = ''] = telling.lang.split('-');
    return (
      <div class="languages">
        <Choices
          label={say.watchIn}
          now={voice.making ?? voice.now}
          onChoose={(choice) => {
            onRead(choice);
            onHear(choice);
          }}
          options={[{ is: AS_TOLD, name: languageName(told), lang: told }, ...named]}
        />
        <p role="status">{status}</p>
        {voice.now !== AS_TOLD && now !== AS_TOLD && (
          <TextButton onClick={() => onHear(AS_TOLD)}>{say.firstVoice}</TextButton>
        )}
      </div>
    );
  }
  return (
    <div class="languages">
      <Choices
        label={say.readIn}
        now={now}
        onChoose={onRead}
        options={[{ is: AS_TOLD, name: say.asTold }, ...named]}
      />
      {likeness && (
        <>
          <Choices
            label={say.hearIn}
            now={voice.making ?? voice.now}
            onChoose={onHear}
            options={[{ is: AS_TOLD, name: say.realVoice }, ...named]}
          />
          <p role="status">{status ?? say.byAI(tellerName(teller, lang), mine)}</p>
        </>
      )}
      {mine && view.readable && hasOwnVoice(telling) && (
        <>
          {!likeness && <p>{likenessWords[lang]}</p>}
          <TextButton onClick={() => onAllow(!likeness)}>{likeness ? say.forbid : say.allow}</TextButton>
        </>
      )}
    </div>
  );
}

/** The page that comes up over the video, before the screen it belongs to. */
export function NextPage({ book, n }: { book: Book; n: number }) {
  const lang = useLang();
  const text = useText(book, chapterOf(n), lang);
  return typeof text === 'object' ? <Page book={book} n={n} lang={lang} text={text} /> : null;
}

/** `title` goes before the link. */
export function Send({ to, title }: { to: Route; title: string }) {
  const { send, copied } = words[useLang()].watch;
  const [done, setDone] = useState(false);
  const onSend = async () => {
    // It may be refused. The same link is in the browser's address bar.
    const how = await sendLink(toPath(to), title);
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
