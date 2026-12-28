import { useEffect, useRef, useState } from 'preact/hooks';
import type { TellingView } from '../../shared/api.ts';
import { type Book, nextSection } from '../../shared/book.ts';
import { api } from '../api.ts';
import { keepScreenOn } from '../awake.ts';
import { Flap, TextButton } from '../design/parts/buttons.tsx';
import { Byline } from '../design/parts/byline.tsx';
import { lampOf } from '../design/parts/cover.tsx';
import '../design/parts/film.css';
import { Finished } from '../design/parts/finished.tsx';
import { Title } from '../design/parts/heading.tsx';
import { Choices } from '../design/parts/slip.tsx';
import { Closer } from '../design/parts/top.tsx';
import { NotYet, Trouble } from '../design/parts/trouble.tsx';
import { useWide } from '../design/parts/wide.ts';
import { go, leave } from '../route.ts';
import { useLang } from '../session.ts';
import { curtain, type Lamp, unlock } from '../stage/stage.ts';
import { bookOf, partName } from '../stories.ts';
import { AS_TOLD, type Choice, choicesFor, readIn, useSubtitles } from '../subtitles.ts';
import { addTellings, follow, isHere, reasonOf, useSlots, watched } from '../tellings.ts';
import { speakIn, useFirstVoice, useVoice } from '../voices.ts';
import { useLoad } from '../wait.ts';
import { languageName, words } from '../words.ts';
import { useReelVideo } from './reel-video.ts';
import { Send } from './sheet.tsx';

type Which = { teller: string; story: string };

async function openFilm({ teller, story }: Which): Promise<string[]> {
  const { tellings } = await api.film(teller, story);
  addTellings(tellings);
  return tellings.map(({ telling }) => telling.id);
}

/** What someone told of a book, one part after the other. Everywhere else a video never leads into the next one. */
export function Film(which: Which) {
  const { value: ids, why, again } = useLoad(() => openFilm(which));
  const slots = useSlots();
  const book = bookOf(which.story);
  const views = (ids ?? []).map((id) => slots[id]).filter(isHere);
  const onClose = () => leave({ at: 'watch' });
  return (
    <section class="b-screen b-film">
      {book && views[0] ? (
        <Parts book={book} views={views} first={views[0]} onClose={onClose} />
      ) : (
        <>
          <Closer onClose={onClose} />
          {ids ? <Trouble why="gone" /> : <NotYet why={why} onAgain={again} />}
        </>
      )}
    </section>
  );
}

type Step = 'poster' | 'plays' | 'over';

type PartsProps = { book: Book; views: TellingView[]; first: TellingView; onClose: () => void };

function Parts({ book, views, first, onClose }: PartsProps) {
  const lang = useLang();
  const { film: say, watch, me } = words[lang];
  const wide = useWide();
  const [step, setStep] = useState<Step>('poster');
  const [at, setAt] = useState(0);
  /** Changes when a part has to begin again. */
  const [take, setTake] = useState(0);
  const [isStopped, setStopped] = useState(false);
  const [isChoosing, setChoosing] = useState(false);
  const spoken = useFirstVoice(first);
  const lamp = lampOf(book);

  const { teller, mine, followed, readable } = first;
  const story = book.id;
  const name = mine ? me.you : teller.name;
  const title = book.title[lang];
  const author = book.author[lang];
  const parts = views.map(({ telling }) => telling.part);
  const [part = 1] = parts.slice(at);
  const next = nextSection(book, parts.at(-1) ?? 0);
  const minutes = Math.round(views.reduce((secs, { telling }) => secs + telling.audio.secs, 0) / 60);
  const plays = step === 'plays';

  const start = (i: number) => {
    // A phone lets the voices start by themselves only after a tap.
    unlock();
    setChoosing(false);
    if (plays) setTake(take + 1);
    setAt(i);
    setStep('plays');
  };
  const onEnd = () => {
    if (at + 1 < views.length) setAt(at + 1);
    else setStep('over');
  };

  // Nobody touches the screen for minutes.
  const isOn = plays && !isStopped;
  useEffect(() => {
    if (!isOn) return;
    const screen = keepScreenOn();
    return () => void screen.then((it) => it?.release());
  }, [isOn]);

  const read = (n: number | undefined) => go({ at: 'read', story, part: n ?? 1 });
  const [fold, onFold] =
    step === 'poster'
      ? [say.play, () => start(0)]
      : plays
        ? [say.readPart, () => read(part)]
        : next
          ? [watch.next, () => read(next.n)]
          : [say.read, () => read(book.sections[0]?.n)];

  /** While it plays, a phone has room only for the parts. */
  const isQuiet = isOn && !wide;
  return (
    <Finished
      onClose={onClose}
      video={
        <div class="b-parts">
          {views.map(
            (view, i) =>
              // The next one gets ready behind the one that plays.
              (i === at || i === at + 1) && (
                <Part
                  key={`${view.telling.id}/${spoken}/${take}`}
                  view={view}
                  name={name}
                  what={partName(story, view.telling.part, lang)}
                  lamp={lamp}
                  isHere={i === at}
                  isOn={i === at && plays}
                  onPlay={() => setStopped(false)}
                  onStop={() => setStopped(true)}
                  onEnd={onEnd}
                />
              ),
          )}
          {step === 'over' && <Curtain views={views} lamp={lamp} />}
          {!plays && (
            <button
              type="button"
              class="bill"
              aria-label={step === 'over' ? say.again : say.play}
              onClick={() => start(0)}
            >
              <span class="plate">
                {step === 'over' ? (
                  <>
                    <b>{next ? say.soFar : say.end}</b>
                    <span>{say.writer(author)}</span>
                    <span>{say.teller(name)}</span>
                  </>
                ) : (
                  <>
                    <b>{title}</b>
                    <span>{say.by(name)}</span>
                  </>
                )}
                {teller.ai && <span>{watch.ai}</span>}
              </span>
              {step === 'poster' && (
                <span class="b-play">
                  <svg viewBox="0 0 32 32" aria-hidden="true">
                    <path d="M9 5L27 16L9 27Z" stroke-linejoin="round" />
                  </svg>
                </span>
              )}
            </button>
          )}
        </div>
      }
    >
      <div class="about">
        <Title>{title}</Title>
        <p>{[author, say.length(views.length, Math.max(1, minutes))].filter(Boolean).join(' · ')}</p>
      </div>
      {(plays || wide) && (
        <nav class="parts" aria-label={say.parts}>
          {parts.map((n, i) => (
            <button
              key={n}
              type="button"
              aria-current={plays && i === at ? 'true' : undefined}
              onClick={() => start(i)}
            >
              {partName(story, n, lang)}
            </button>
          ))}
        </nav>
      )}
      {!isQuiet && (
        <div class="links">
          {step === 'over' && <TextButton onClick={() => start(0)}>{say.again}</TextButton>}
          {readable && <TextButton onClick={() => setChoosing(!isChoosing)}>{watch.language}</TextButton>}
          <Send to={{ at: 'film', teller: teller.id, story }} title={`${title}: ${say.by(teller.name)}`} />
          {!mine && (
            <TextButton onClick={() => void follow(first, !followed).catch(reasonOf)}>
              {followed ? watch.following : watch.follow}
            </TextButton>
          )}
        </div>
      )}
      {isChoosing && !isQuiet && (
        <Language view={first} spoken={spoken} onChosen={() => setChoosing(false)} />
      )}
      <Flap onClick={onFold}>{fold}</Flap>
    </Finished>
  );
}

/** Long enough to read which part comes now. In milliseconds. */
const CARD = 1600;
/** Nobody waits longer than this for a voice in another language. */
const PATIENCE = 25_000;

type PartProps = {
  view: TellingView;
  name: string;
  what: string;
  lamp: Lamp;
  /** It is this one that they see. */
  isHere: boolean;
  /** Its turn has come. */
  isOn: boolean;
  onPlay: () => void;
  onStop: () => void;
  onEnd: () => void;
};

/** One part: its name on a card, and then the video. */
function Part({ view, name, what, lamp, isHere, isOn, onPlay, onStop, onEnd }: PartProps) {
  const { watch: say } = words[useLang()];
  const cloth = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const [isRead, setRead] = useState(false);
  const voice = useVoice(view, false, PATIENCE);
  const { subtitles, state } = useSubtitles(view);
  const starts = isOn && isRead && !voice.waits;

  useEffect(() => {
    if (!isOn) return setRead(false);
    const read = setTimeout(() => setRead(true), CARD);
    return () => clearTimeout(read);
  }, [isOn]);

  useReelVideo(cloth, {
    telling: voice.telling,
    subtitles,
    place: starts ? 'on' : 'near',
    quiet: false,
    held,
    lamp,
    label: `${name}, ${what}`,
    onPlay,
    onStop,
    onEnd,
    onLeft: (secs) => watched(view, secs, false),
  });

  return (
    <div class="part" inert={!isHere}>
      <div ref={cloth} />
      {isOn && (
        <Byline
          name={name}
          what={what}
          notes={[
            ...(view.teller.ai ? [say.ai] : []),
            ...(view.telling.audio.voice === 'bolbo' && !view.teller.ai ? [say.typed] : []),
            ...(subtitles ? [say.translated] : state ? [say[state]] : []),
          ]}
        />
      )}
      {isOn && !starts && (
        <p class="card" role="status">
          <b>{what}</b>
          {isRead && <span>{say.speaking}</span>}
        </p>
      )}
    </div>
  );
}

function Curtain({ views, lamp }: { views: TellingView[]; lamp: Lamp }) {
  const cloth = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!cloth.current) return;
    return curtain(
      cloth.current,
      views.map(({ telling }) => telling),
      lamp,
    );
  }, []);
  return (
    <div class="part">
      <div ref={cloth} />
    </div>
  );
}

type LanguageProps = { view: TellingView; spoken: Choice; onChosen: () => void };

/** For all of its parts. An AI storyteller also speaks it. */
function Language({ view, spoken, onChosen }: LanguageProps) {
  const { watch: say } = words[useLang()];
  const { telling, teller, likeness } = view;
  const { now } = useSubtitles(view);
  const speaks = teller.ai && likeness;
  const [told = ''] = telling.lang.split('-');
  const choose = (choice: Choice) => {
    readIn(choice);
    if (speaks) speakIn(choice);
    onChosen();
  };
  return (
    <Choices
      label={speaks ? say.watchIn : say.readIn}
      now={speaks ? spoken : now}
      onChoose={choose}
      options={choicesFor(telling).map((is) =>
        is === AS_TOLD
          ? { is, name: speaks ? languageName(told) : say.asTold, lang: speaks ? told : undefined }
          : { is, name: languageName(is), lang: is },
      )}
    />
  );
}
