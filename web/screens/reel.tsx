import { useEffect, useRef, useState } from 'preact/hooks';
import type { Refusal, TellingView } from '../../shared/api.ts';
import { type Book, goesOn, storyStart } from '../../shared/book.ts';
import { keptIn } from '../book/kept.ts';
import { Flap } from '../design/parts/buttons.tsx';
import { Byline } from '../design/parts/byline.tsx';
import { Follow } from '../design/parts/follow.tsx';
import { Heart } from '../design/parts/heart.tsx';
import { Reel } from '../design/parts/reel.tsx';
import type { Place } from '../design/parts/reels.tsx';
import { Sure } from '../design/parts/sure.tsx';
import { Trouble } from '../design/parts/trouble.tsx';
import { useWide } from '../design/parts/wide.ts';
import { tellerName } from '../names.ts';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { still, time } from '../stage/motion.ts';
import type { Lamp } from '../stage/stage.ts';
import { titleOf } from '../stories.ts';
import { AS_TOLD, readIn, useSubtitles } from '../subtitles.ts';
import { allowLikeness, askNext, follow, heart, reasonOf, remove, report, watched } from '../tellings.ts';
import { useVoice } from '../voices.ts';
import { words } from '../words.ts';
import { useReelVideo } from './reel-video.ts';
import { Languages, Links, NextPage } from './sheet.tsx';

/** What the page under the video shows. */
type Sheet = 'edge' | 'links' | 'language' | 'report' | 'remove' | 'next' | { why: Refusal | 'offline' };

type Props = {
  view: TellingView;
  book: Book;
  lamp: Lamp;
  place: Place;
  /** It played to its end, or it plays again. */
  onHeard: (all: boolean) => void;
  /** What the next reel is, once we know. */
  after?: string;
  /** Brings the next reel. */
  onNext: () => void;
};

/** One telling in the feed. */
export function TellingReel({ view, book, lamp, place, onHeard, after, onNext }: Props) {
  const lang = useLang();
  const say = words[lang];
  const { teller, mine } = view;
  const { id, part } = view.telling;
  const name = mine ? say.me.you : tellerName(teller, lang);
  const what = titleOf(book.id, part, lang);

  const [sheet, setSheet] = useState<Sheet>('edge');
  const cloth = useRef<HTMLDivElement>(null);
  const wide = useWide();
  /** They followed the teller because of this one. */
  const won = useRef(false);
  const { now, subtitles, state } = useSubtitles(view);
  const voice = useVoice(view, place === 'near');
  /**
   * They opened the page under the video. Set by the tap itself: a voice that arrives before the page is drawn would
   * start the video, and that puts the page down.
   */
  const held = useRef(false);
  const player = useReelVideo(cloth, {
    telling: voice.telling,
    subtitles,
    place,
    quiet: voice.waits,
    held,
    lamp,
    label: `${name}, ${what}`,
    onPlay: () => {
      held.current = false;
      setSheet('edge');
      onHeard(false);
    },
    onEnd: () => {
      // On a laptop the next one and the page already stand beside it.
      if (!wide) setSheet('links');
      onHeard(true);
    },
    onLeft: (secs) => watched(view, secs, won.current),
  });

  // Going back to it starts it again.
  useEffect(() => {
    if (place !== 'near') return;
    held.current = false;
    setSheet('edge');
  }, [place]);

  /** Where they are in this book, if they read it. */
  const page = keptIn(book.id).n;
  const next = goesOn(book, part);
  /** A tale that ends here can be read from its beginning. */
  const leadsTo = next ?? (book.tales && storyStart(book, part));
  // The page rises with its words already on it, and then the next screen has them in the same place.
  useEffect(() => {
    if (sheet !== 'next' || !leadsTo) return;
    const risen = setTimeout(
      () => go({ at: 'read', story: book.id, part: leadsTo.n, from: id }),
      still() ? 0 : time.settle,
    );
    return () => clearTimeout(risen);
  }, [sheet]);

  const hold = (what: Sheet) => {
    held.current = true;
    player.current?.pause();
    setSheet(what);
  };
  /** The page goes down once it plays. */
  const goOn = () => {
    held.current = false;
    player.current?.play();
  };
  const onFold = () => {
    if (!leadsTo) return onNext();
    if (next) askNext(view);
    hold('next');
  };
  /** Brings this up on the page. The same button again puts it down. */
  const open = (what: 'links' | 'language') => () => {
    // What they chose before starts as soon as it arrives.
    if (what === 'links') voice.hear(voice.now);
    if (sheet === what) goOn();
    else hold(what);
  };
  // Escape puts it down again.
  const isUp = place === 'on' || place === 'opening' ? sheet === 'links' || sheet === 'language' : false;
  useEffect(() => {
    if (!isUp) return;
    const onKey = ({ key }: KeyboardEvent) => key === 'Escape' && goOn();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [isUp]);

  /** What went wrong is said on the page. */
  const attempt = (act: Promise<void>) => {
    act.catch((error) => hold({ why: reasonOf(error) }));
  };

  const onFollow = (on: boolean) => {
    won.current = on;
    attempt(follow(view, on));
  };

  return (
    <Reel
      page={sheet === 'edge' ? 'edge' : sheet === 'next' ? 'open' : 'up'}
      video={
        <>
          <div ref={cloth} />
          <Byline
            name={name}
            what={what}
            notes={[
              // First, because the smallest screens have room for one.
              ...(teller.ai ? [say.watch.ai] : []),
              ...(voice.now === AS_TOLD || teller.ai ? [] : [say.watch.likeness(name, mine)]),
              ...(view.telling.audio.voice === 'bolbo' && !teller.ai ? [say.watch.typed] : []),
              ...(!mine && page !== undefined && part > page ? [say.watch.past] : []),
              ...(subtitles ? [say.watch.translated] : state ? [say.watch[state]] : []),
            ]}
          >
            {!mine && (
              <Follow
                labels={{ off: say.watch.follow, on: say.watch.following }}
                on={view.followed}
                onTap={onFollow}
              />
            )}
          </Byline>
          <div class="tools">
            <button type="button" class="tool" aria-expanded={sheet === 'links'} onClick={open('links')}>
              {say.watch.more}
            </button>
            {view.readable && (
              <button
                type="button"
                class="tool"
                aria-expanded={sheet === 'language'}
                onClick={open('language')}
              >
                {say.watch.language}
              </button>
            )}
            {!mine && (
              <Heart
                label={say.watch.heart}
                on={view.hearted}
                liked={view.hearts ? say.watch.liked(view.hearts - 1) : undefined}
                onTap={(on) => attempt(heart(view, on))}
              />
            )}
          </div>
        </>
      }
      fold={
        <Flap down onClick={onFold}>
          {next ? say.watch.next : leadsTo ? say.watch.readStory : say.watch.nextVideo}
        </Flap>
      }
    >
      {sheet === 'next' && leadsTo ? (
        <NextPage book={book} n={leadsTo.n} />
      ) : sheet === 'report' || sheet === 'remove' ? (
        <Sure
          what={say.watch.sure[sheet]}
          yes={say.watch.yes[sheet]}
          no={say.watch.no}
          onYes={() => attempt(sheet === 'report' ? report(view) : remove(view))}
          onNo={() => setSheet('links')}
        />
      ) : sheet === 'language' ? (
        <Languages
          view={view}
          now={now}
          voice={voice}
          onRead={(choice) => {
            readIn(choice);
            goOn();
          }}
          onHear={(choice) => {
            voice.hear(choice);
            // Another voice starts by itself, once it is there.
            if (choice === voice.now) goOn();
            else held.current = false;
          }}
          onAllow={(on) => {
            held.current = false;
            attempt(allowLikeness(view, on));
          }}
        />
      ) : typeof sheet === 'object' ? (
        <Trouble why={sheet.why} />
      ) : (
        <Links
          view={view}
          book={book}
          after={after}
          onNext={leadsTo && onNext}
          onLanguage={view.readable ? open('language') : undefined}
          onFollow={mine ? undefined : onFollow}
          onAsk={setSheet}
        />
      )}
    </Reel>
  );
}
