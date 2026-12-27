import {
  type Block,
  type Book,
  chapterOf,
  comparePoints,
  nextSection,
  type Point,
  type Spot,
  sectionAt,
  sectionOf,
  sentencesOf,
} from '../../shared/book.ts';
import { type Breath, breathAt, breathsOf } from '../../shared/breaths.ts';
import type { Language } from '../../shared/languages.ts';
import { api } from '../api.ts';
import { sharedAudio } from '../stage/player.ts';
import { type Why, whyOf } from '../wait.ts';
import { withBook } from './sent.ts';
import { endOf, slicesOf } from './slices.ts';
import { type Stretch, spotOf } from './taken.ts';
import { heardIn, timesOf, wordsOf } from './timing.ts';

/**
 * A voice that reads a book aloud, from any word to the end of what they are to tell. It asks for one breath after the
 * other, so it begins at once, and always has the next one ready.
 */

/**
 * A word, and its sentence or as much of it as one voice says, and the second in its clip at which it is said. `who` as
 * in `Block`: nobody for the narrator.
 */
export type Said = { word: Stretch; sentence: Stretch; who?: string | undefined; s: number };
type Clip = { url: string; said: Said[] };

/** Nothing: nobody listens. */
export type AloudState = 'busy' | 'on' | 'paused' | Why | undefined;

export type Listener = {
  state: (state: AloudState) => void;
  word: (said: Said) => void;
  /** The voice has come to the end of a section that has a page of its own after it. */
  end: (last: Spot) => void;
};

/** A breath: the section, and its number there. */
type Place = { n: number; i: number };

/** Between two breaths, in seconds. Longer where a new paragraph begins. */
const [REST, PARAGRAPH] = [0.12, 0.45];
/** An eye wants the word a little before the ear. In seconds. */
const EARLY = 0.06;
/** So many breaths are asked for before they are needed. In a talk each is short. */
const AHEAD = 3;
/** Where a word begins is not known exactly, so a voice that starts there starts a little before it. In seconds. */
const LEAD = 0.1;
/** Of Sarvam's sound, so that it need not be worked out again. */
const RATE = 24_000;

export type Aloud = ReturnType<typeof newAloud>;

/** `blocks` are those of the chapter, as they are on the page now. */
export function newAloud(book: Book, chapter: number, lang: Language, blocks: () => Block[], on: Listener) {
  const audio = sharedAudio();
  const clips = new Map<string, Promise<Clip>>();
  let state: AloudState;
  let place: Place | undefined;
  /** What is in the <audio>. Nothing while it waits for a clip. */
  let clip: Clip | undefined;
  /** The number of the word that was said last. */
  let word = -1;
  /** The number of the word at which they wanted it to begin. */
  let first = 0;
  let pace = 1;
  let frame = 0;
  /** Whoever finds another number here is too late. */
  let run = 0;

  const set = (next: AloudState) => {
    state = next;
    on.state(next);
  };

  const breathsIn = (n: number): Breath[] => {
    const section = sectionOf(book, n);
    if (!section) return [];
    const slices = slicesOf(blocks(), section.from, endOf(book, section, blocks()));
    return breathsOf(
      slices.map(({ block, at, sentences: [first = 0, ...others] }) => ({
        at: [at, first],
        sentences: sentencesOf(block).slice(first, first + others.length + 1),
        who: block.who,
      })),
    );
  };

  const blockOf = ({ n, i }: Place) => breathsIn(n)[i]?.pieces[0]?.at[0];

  /** Undefined where the section ends and it is their turn. */
  const following = ({ n, i }: Place): Place | undefined => {
    if (i + 1 < breathsIn(n).length) return { n, i: i + 1 };
    const next = sectionOf(book, n)?.tellable ? undefined : nextSection(book, n);
    return next && chapterOf(next.n) === chapter ? { n: next.n, i: 0 } : undefined;
  };

  /** Asks once. What failed is asked again the next time. */
  const clipOf = ({ n, i }: Place): Promise<Clip> => {
    const name = `${n} ${i}`;
    const breath = breathsIn(n)[i];
    if (!breath) return Promise.reject(new Error('Nothing to read here'));
    const known = clips.get(name) ?? load(n, breath);
    clips.set(name, known);
    known.catch(() => clips.delete(name));
    return known;
  };
  const load = async (n: number, breath: Breath): Promise<Clip> => {
    const [block, sentence, letter] = breath.pieces[0]?.at ?? [0, 0, 0];
    const mp3 = await withBook(book, chapter, () => api.aloud(book.id, n, { block, sentence, letter, lang }));
    return { url: URL.createObjectURL(mp3), said: await saidIn(mp3, breath) };
  };

  const tick = () => {
    cancelAnimationFrame(frame);
    if (state !== 'on') return;
    frame = requestAnimationFrame(tick);
    // Until the sound is there, and while it jumps, its time means nothing.
    if (audio.readyState >= 2 && !audio.seeking) mark();
  };
  const mark = () => {
    if (!clip) return;
    const now = clip.said.findLastIndex(({ s }) => s <= audio.currentTime + EARLY * pace);
    const said = clip.said[now];
    if (now === word || now < first || !said) return;
    word = now;
    on.word(said);
  };
  /** Nothing is marked while the phone is locked. The voice went on, and may have been stopped there. */
  const onSeen = () => {
    if (!document.hidden && state === 'paused') mark();
  };

  /** Reads on from there, or from the word at `point` in it. */
  const read = async (next: Place, point?: Point) => {
    run++;
    const mine = run;
    place = next;
    clip = undefined;
    word = -1;
    // Only a wait that can be noticed is shown.
    const slow = setTimeout(() => mine === run && set('busy'), state === 'on' ? 300 : 0);
    try {
      const found = await clipOf(next);
      if (mine !== run) return;
      audio.src = found.url;
      audio.defaultPlaybackRate = pace;
      audio.playbackRate = pace;
      first = point
        ? Math.max(
            0,
            found.said.findIndex(({ word }) => comparePoints(word.to, point) > 0),
          )
        : 0;
      const start = found.said[first];
      if (start && first > 0) {
        // An iPhone forgets a place that was set before it knew how long the file is.
        audio.addEventListener(
          'loadedmetadata',
          () => {
            audio.currentTime = Math.max(0, start.s - LEAD);
          },
          { once: true },
        );
      }
      clip = found;
      await audio.play();
      if (mine !== run) return;
      set('on');
      tick();
      for (let i = 0, after = following(next); after && i < AHEAD; i++, after = following(after))
        clipOf(after).catch(() => undefined); // they are told when they get there
    } catch (error) {
      if (mine !== run) return;
      // The phone wants a tap first, or something else has the sound.
      set(error instanceof DOMException && error.name === 'NotAllowedError' ? 'paused' : whyOf(error));
    } finally {
      clearTimeout(slow);
    }
  };

  const onEnded = () => {
    if (!clip || !place) return;
    const next = following(place);
    if (!next) {
      const last = clip.said.at(-1)?.sentence.from;
      stop();
      if (last) on.end([last[0], last[1]]);
      return;
    }
    const isNew = blockOf(place) !== blockOf(next);
    run++;
    const mine = run;
    place = next;
    clip = undefined;
    setTimeout(() => mine === run && read(next), ((isNew ? PARAGRAPH : REST) / pace) * 1000);
  };
  /** Someone else stopped it, such as a call, or headphones that came out. */
  const onPause = () => {
    if (state === 'on' && clip && !audio.ended) set('paused');
  };

  const pause = () => {
    if (state !== 'on' && state !== 'busy') return;
    run++;
    set('paused');
    audio.pause();
  };
  const goOn = () => {
    if (!place) return;
    if (!clip || audio.ended) return void read(place);
    set('on');
    audio.play().catch(() => set('paused'));
    tick();
  };
  const stop = () => {
    run++;
    place = clip = undefined;
    audio.removeEventListener('ended', onEnded);
    audio.removeEventListener('pause', onPause);
    document.removeEventListener('visibilitychange', onSeen);
    // The videos have the same <audio>.
    audio.pause();
    audio.removeAttribute('src');
    audio.defaultPlaybackRate = audio.playbackRate = 1;
    for (const made of clips.values())
      made.then(({ url }) => URL.revokeObjectURL(url)).catch(() => undefined);
    clips.clear();
    set(undefined);
  };

  return {
    /** Call inside a tap, after unlock(). */
    from(point: Point) {
      const spot = spotOf(point);
      const section = sectionAt(book, chapter, spot);
      if (!section) return;
      audio.pause();
      audio.addEventListener('ended', onEnded);
      audio.addEventListener('pause', onPause);
      document.addEventListener('visibilitychange', onSeen);
      const i = breathAt(breathsIn(section.n), point);
      const next = i < 0 ? following({ n: section.n, i: Number.MAX_SAFE_INTEGER - 1 }) : { n: section.n, i };
      if (next) void read(next, point);
      else on.end(spot);
    },
    pause,
    goOn,
    stop,
    setPace(next: number) {
      pace = next;
      audio.defaultPlaybackRate = audio.playbackRate = next;
    },
  };
}

/** Every word of a breath, and when it is said. */
async function saidIn(mp3: Blob, { who, pieces }: Breath): Promise<Said[]> {
  const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await mp3.arrayBuffer());
  const words = pieces.flatMap(({ at: [block, sentence, start], text }) => {
    const stretch = (from: number, to: number): Stretch => ({
      from: [block, sentence, start + from],
      to: [block, sentence, start + to],
    });
    const whole = stretch(text.length - text.trimStart().length, text.trimEnd().length);
    return wordsOf(text).map((word) => ({
      text: word.text,
      word: stretch(word.from, word.from + word.text.length),
      sentence: whole,
    }));
  });
  const times = timesOf(
    words.map(({ text }) => text),
    heardIn(sound.getChannelData(0), RATE),
  );
  return words.map(({ word, sentence }, i) => ({ word, sentence, who, s: times[i] ?? 0 }));
}
