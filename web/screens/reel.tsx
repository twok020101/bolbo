import { useEffect, useRef, useState } from 'preact/hooks';
import type { Refusal, TellingView } from '../../shared/api.ts';
import type { Part, Stage, Story } from '../../shared/story.ts';
import type { Telling } from '../../shared/telling.ts';
import { api } from '../api.ts';
import { Button, Flap, Pair, TextButton } from '../design/parts/buttons.tsx';
import { Byline } from '../design/parts/byline.tsx';
import { Follow } from '../design/parts/follow.tsx';
import { Heart } from '../design/parts/heart.tsx';
import { Notice } from '../design/parts/notice.tsx';
import { Page } from '../design/parts/page.tsx';
import { Reel } from '../design/parts/reel.tsx';
import type { Place } from '../design/parts/reels.tsx';
import { askNext, follow, heart, reasonOf, remove, report } from '../feed.ts';
import { go, toPath } from '../route.ts';
import { useLang } from '../session.ts';
import { loadStage, musicOf } from '../stage/files.ts';
import { still, time } from '../stage/motion.ts';
import { type Lamp, mount, musicOn, type Player, setMusic } from '../stage/stage.ts';
import { loadPart } from '../stories.ts';
import { words } from '../words.ts';

/** The words and pictures of a part. Undefined until they are here. */
export function usePart(story: string, part: number) {
  const [loaded, setLoaded] = useState<{ text: Part; art: Stage['art'] }>();
  useEffect(() => {
    let left = false;
    setLoaded(undefined);
    Promise.all([loadPart(story, part), loadStage(story, part)]).then(
      ([text, { art }]) => text && !left && setLoaded({ text, art }),
      () => undefined, // The video is whole without them.
    );
    return () => {
      left = true;
    };
  }, [story, part]);
  return loaded;
}

/** What the page under the video shows. */
type Sheet = 'edge' | 'links' | 'report' | 'remove' | 'next' | { why: Refusal | 'offline' };

type Props = {
  view: TellingView;
  story: Story;
  lamp: Lamp;
  place: Place;
  /** On a laptop they are reading the next part beside it, so it is quiet. */
  quiet: boolean;
  /** Brings the next reel. */
  onNext: () => void;
};

/** One telling in the feed. */
export function TellingReel({ view, story, lamp, place, quiet, onNext }: Props) {
  const lang = useLang();
  const say = words[lang];
  const { telling, teller, mine } = view;
  const { id, part } = telling;
  const name = mine ? say.me.you : teller.name;
  const what = `${story.title[lang]}, ${say.part(part)}`;

  const [sheet, setSheet] = useState<Sheet>('edge');
  const cloth = useRef<HTMLDivElement>(null);
  const player = useVideo(cloth, {
    telling,
    place,
    quiet,
    lamp,
    label: `${name}, ${what}`,
    onPlay: () => setSheet('edge'),
    onEnd: () => setSheet('links'),
  });

  // Going back to it starts it again.
  useEffect(() => {
    if (place === 'near') setSheet('edge');
  }, [place]);

  const isLast = part === story.parts;
  // The page rises with its words already on it, and then the next screen has them in the same place.
  useEffect(() => {
    if (sheet !== 'next') return;
    const risen = setTimeout(
      () => go({ at: 'read', story: story.id, part: part + 1, from: id }),
      still() ? 0 : time.settle,
    );
    return () => clearTimeout(risen);
  }, [sheet]);

  const onFold = () => {
    if (isLast) return onNext();
    askNext(view);
    player.current?.pause();
    setSheet('next');
  };
  const onMore = () => {
    if (sheet !== 'edge') return player.current?.play(); // which puts the page down again
    player.current?.pause();
    setSheet('links');
  };
  /** What went wrong is said on the page. */
  const attempt = (act: Promise<void>) => {
    act.catch((error) => {
      player.current?.pause();
      setSheet({ why: reasonOf(error) });
    });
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
            voice={telling.audio.voice === 'bolbo' ? say.watch.typed : undefined}
          >
            {!mine && (
              <Follow
                labels={{ off: say.watch.follow, on: say.watch.following }}
                on={view.followed}
                onTap={(on) => attempt(follow(view, on))}
              />
            )}
          </Byline>
          <button type="button" class="more" aria-expanded={sheet !== 'edge'} onClick={onMore}>
            {say.watch.more}
          </button>
          {!mine && (
            <Heart
              label={say.watch.heart}
              on={view.hearted}
              liked={view.hearts ? say.watch.liked(view.hearts - 1) : undefined}
              onTap={(on) => attempt(heart(view, on))}
            />
          )}
        </>
      }
      fold={
        <Flap down onClick={onFold}>
          {isLast ? say.watch.nextVideo : say.watch.next}
        </Flap>
      }
    >
      {sheet === 'next' ? (
        <NextPage story={story} part={part + 1} />
      ) : sheet === 'report' || sheet === 'remove' ? (
        <div class="sure" role="alert">
          <p>{say.watch.sure[sheet]}</p>
          <Pair>
            <Button onClick={() => attempt(sheet === 'report' ? report(view) : remove(view))}>
              {say.watch.yes[sheet]}
            </Button>
            <Button onClick={() => setSheet('links')}>{say.watch.no}</Button>
          </Pair>
        </div>
      ) : typeof sheet === 'object' ? (
        <Notice what={say.trouble[sheet.why][0]} now={say.trouble[sheet.why][1]} />
      ) : (
        <>
          <LastLine story={story} part={part} />
          <div class="links">
            {!isLast && <TextButton onClick={onNext}>{say.watch.nextVideo}</TextButton>}
            {view.audience === 'everyone' && <Send id={id} title={`${what}: ${teller.name}`} />}
            {musicOf(story.id) && <Music />}
            <TextButton onClick={() => setSheet(mine ? 'remove' : 'report')}>
              {mine ? say.watch.remove : say.watch.report}
            </TextButton>
          </div>
        </>
      )}
    </Reel>
  );
}

type Video = {
  telling: Telling;
  place: Place;
  quiet: boolean;
  lamp: Lamp;
  label: string;
  onPlay: () => void;
  onEnd: () => void;
};

/** Puts the puppets on the cloth. They play while the reel is on screen, and wait at the start next to it. */
function useVideo(
  cloth: { current: HTMLElement | null },
  { telling, place, quiet, onPlay, onEnd, ...look }: Video,
) {
  const player = useRef<Player>(undefined);
  /** The puppets walk on in the first reel. In every other one, someone is there before the reel is. */
  const [posed, setPosed] = useState(place !== 'opening');
  const on = useRef({ onPlay, onEnd });
  on.current = { onPlay, onEnd };

  useEffect(() => {
    if (!cloth.current) return;
    const voice = posed && telling.audio.url ? voiceAhead(telling) : undefined;
    const film = [{ ...telling, audio: voice?.audio ?? telling.audio }];
    const playing = mount(cloth.current, film, {
      ...look,
      posed,
      onPlay: () => on.current.onPlay(),
      onEnd: () => on.current.onEnd(),
    });
    player.current = playing;
    return () => {
      playing.destroy();
      voice?.drop();
    };
  }, [telling, posed]);

  const plays = (place === 'opening' || place === 'on') && !quiet;
  useEffect(() => {
    if (plays) player.current?.play();
    else player.current?.pause();
  }, [plays, telling, posed]);

  useEffect(() => {
    if (place !== 'near') return;
    player.current?.seek(0);
    setPosed(true);
  }, [place]);

  return player;
}

/** Fetches a voice before its reel arrives, so that it starts at once. Until it is here, it comes from the server. */
function voiceAhead({ id, audio }: Telling) {
  const left = new AbortController();
  let copy: string | undefined;
  api.voiceFile(id, left.signal).then(
    (file) => {
      copy = URL.createObjectURL(file);
    },
    () => undefined, // They swiped on, or the connection is bad. Then the stage asks the server itself.
  );
  return {
    audio: {
      ...audio,
      // The stage looks here when the voice starts, which may be before or after the copy came.
      get url() {
        return copy ?? audio.url;
      },
    },
    drop() {
      left.abort();
      if (copy) URL.revokeObjectURL(copy);
    },
  };
}

function LastLine({ story, part }: { story: Story; part: number }) {
  const lang = useLang();
  const text = usePart(story.id, part)?.text;
  return text ? (
    <p class="peek" lang={lang}>
      {text.last[lang]}
    </p>
  ) : null;
}

function NextPage({ story, part }: { story: Story; part: number }) {
  const lang = useLang();
  const page = usePart(story.id, part);
  return page ? <Page story={story} part={part} lang={lang} {...page} /> : null;
}

function Send({ id, title }: { id: string; title: string }) {
  const { send, copied } = words[useLang()].watch;
  const [done, setDone] = useState(false);
  const url = location.origin + toPath({ at: 'watch', id });
  const onSend = async () => {
    if (navigator.share) {
      // It rejects when they change their mind.
      await navigator.share({ title, url }).catch(() => undefined);
    } else {
      await navigator.clipboard.writeText(url);
      setDone(true);
    }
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
