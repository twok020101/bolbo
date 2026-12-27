/** The puppet stage: plays a film inside any element. This file is all the screens use. */

import type { Film, Mood, Subtitles, Telling, Thing } from '../../shared/telling.ts';
import { actor, loaded, make } from './actor.ts';
import { drawingOf } from './card.ts';
import { forget, puppetsOf } from './cast.ts';
import type { Cutout } from './cutout.ts';
import { type Family, family } from './family.ts';
import { loadCast, loadStage } from './files.ts';
import { move } from './motion.ts';
import { startMusic, stopMusic, wakeMusic } from './music.ts';
import { type Clock, clockOf, type Moment, sharedAudio, unlock as unlockVoice } from './player.ts';
import { type Show, show, type View } from './show.ts';
import './stage.css';
import './mood.css';

export { actor } from './actor.ts';
export { card, drawingOf } from './card.ts';
export { move } from './motion.ts';
export { musicOn, setMusic } from './music.ts';
export { type Speech, speak } from './speak.ts';

export type Lamp = 'haldi' | 'guava' | 'parrot' | 'monsoon';

export type Options = {
  lamp?: Lamp;
  /** For screen readers: whose telling this is. */
  label?: string;
  /** Whoever opens the first scene is on stage before the voice starts. */
  posed?: boolean;
  /** The play sign comes back at the end, when nothing else on the screen offers what is next. */
  replay?: boolean;
  /** It starts, goes on after a pause, or starts over after its end. */
  onPlay?(): void;
  onEnd?(): void;
  /** The phone wants a tap before it plays any sound. The play sign is up. */
  onRefused?(): void;
};

export type Player = {
  /** The first scene can be shown. `play` waits for it by itself. */
  ready: Promise<void>;
  play(): void;
  pause(): void;
  /** Seconds from the start of the film. */
  seek(seconds: number): void;
  /** News about the drawing of telling `i`: it takes the place of ours on its card, even after the end. */
  setThing(i: number, thing: Thing): void;
  /** The first telling's words in another language, or its own again. */
  setSubtitles(subtitles: Subtitles | undefined): void;
  destroy(): void;
  readonly t: number;
  readonly playing: boolean;
  readonly ended: boolean;
};

/** A slow connection doesn't hold the voice back for longer than this, in milliseconds. */
const PATIENCE = 4000;

const SIGN =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 5L27 16L9 27Z" stroke-linejoin="round"/></svg>';

/** Call inside a tap, such as the one on Done or Skip. After it, a video can start its sound by itself. */
export function unlock(): void {
  wakeMusic();
  unlockVoice();
}

/** The lamp-lit cloth and the floor. */
function light(el: HTMLElement, lamp: Lamp = 'haldi', mood: Mood = 'plain'): void {
  el.classList.add('b-stage');
  el.dataset.lamp = lamp;
  el.dataset.mood = mood;
  const weather = mood === 'plain' ? [] : [make('div', 'far'), make('div', 'air')];
  el.replaceChildren(make('div', 'cloth'), ...weather, make('div', 'floor'));
}

export function mount(el: HTMLElement, film: Film, o: Options = {}): Player {
  const [first] = film;
  if (!first) throw new Error('A film has at least one telling');
  light(el, o.lamp, first.look?.mood);
  const set = make('div', 'set');
  const fam = make('div', 'b-fam');
  const plate = make('p', 'b-cap');
  const sign = make('span', 'b-play');
  sign.innerHTML = SIGN;
  sign.hidden = fam.hidden = true;
  el.append(set, fam, plate, sign);
  el.role = 'button';
  el.tabIndex = 0;
  el.ariaLabel = o.label ?? 'Puppet video';

  const gone = new AbortController();
  const things: Thing[] = [];
  const drawings: (Cutout | undefined)[] = [];
  let telling: Show | undefined;
  let subtitles: Subtitles | undefined;
  let answers: Family | undefined;
  let now: Moment = { clip: 0, t: 0 };
  let view: View | undefined;
  let built = false;
  let wanted = false;

  const animations = (state: AnimationPlayState) =>
    el.getAnimations({ subtree: true }).filter(({ playState }) => playState === state);
  const freeze = () => {
    for (const animation of animations('running')) animation.pause();
  };

  /** Shows a moment: one that follows the last, or one that was jumped to. */
  const see = (moment: Moment, dt: number, jumped: boolean) => {
    const { clip, t } = moment;
    const changed = clip !== now.clip;
    const string = clip > 0;
    if (string && !answers) {
      answers = family({ set: fam, plate }, film);
      for (const [i, drawing] of drawings.entries()) if (drawing) answers.draw(i, drawing);
    }
    if (string && now.clip === 0 && !jumped) {
      telling?.clear();
      move(fam, 'hang');
    }
    now = moment;
    fam.hidden = !string;
    if (jumped) set.hidden = string;
    if (jumped || changed) {
      view = string ? answers?.view(clip) : telling;
      view?.seek(jumped ? t : 0);
    }
    if (!jumped) view?.step(t, dt);
  };

  const clock: Clock = clockOf(film, sharedAudio(), {
    frame: (moment, dt) => see(moment, dt, false),
    jump: (moment) => see(moment, 0, true),
    end() {
      stopMusic();
      if (now.clip > 0) answers?.wave();
      sign.hidden = !o.replay;
      o.onEnd?.();
    },
    blocked() {
      stop();
      if (now.t === 0) o.onRefused?.();
    },
  });

  const start = () => {
    if (gone.signal.aborted || !wanted || clock.playing) return;
    // It was made while the phone was locked, and must not talk in someone's pocket.
    if (document.hidden) return stop();
    sign.hidden = true;
    for (const animation of animations('paused')) animation.play();
    clock.play();
    startMusic(first.story, first.audio.voice === 'none', first.look?.mood);
    o.onPlay?.();
  };
  const pause = () => {
    wanted = false;
    if (!clock.playing) return;
    clock.pause();
    stopMusic();
    freeze();
  };
  /** A pause the person can see, with a sign that a tap goes on. */
  const stop = () => {
    pause();
    sign.hidden = false;
  };

  const cast = first.look?.cast;
  const own = cast && loadCast(first.story).then((characters) => puppetsOf(cast, characters));
  const inTime = <T>(wanted: Promise<T>) =>
    Promise.race([wanted, new Promise<undefined>((done) => setTimeout(done, PATIENCE))]);

  const player: Player = {
    ready: Promise.all([loadStage(first.story, first.part), own && inTime(own)]).then(
      async ([stage, puppets]) => {
        if (gone.signal.aborted) return;
        telling = show({ set, plate }, first, stage, o.posed ?? false, puppets);
        const [drawing] = drawings;
        if (drawing) telling.draw(drawing);
        telling.write(subtitles);
        clock.seek(clock.t);
        await inTime(telling.ready);
        built = true;
      },
    ),
    play() {
      wanted = true;
      // Straight away if it can: a phone gives sound to the tap itself, not to what comes after it.
      if (built) start();
      else void player.ready.then(start);
    },
    pause,
    seek(seconds) {
      clock.seek(seconds);
      if (!clock.playing) freeze();
    },
    setThing(i, thing) {
      things[i] = thing;
      void drawingOf(thing).then((drawing) => {
        // Ours can be slower to load than the one that was made for them.
        if (!drawing || gone.signal.aborted || things[i] !== thing) return;
        drawings[i] = drawing;
        if (i === 0) telling?.draw(drawing);
        answers?.draw(i, drawing);
        // Nothing steps a video that has stopped, but its card still turns.
        if (!clock.playing) view?.step(now.t, 0);
      });
    },
    setSubtitles(next) {
      subtitles = next;
      telling?.write(next);
      if (!clock.playing) view?.step(now.t, 0);
    },
    destroy() {
      if (clock.playing) stopMusic();
      gone.abort();
      clock.destroy();
      void own?.then(forget);
      for (const animation of el.getAnimations({ subtree: true })) animation.cancel();
      el.replaceChildren();
    },
    get t() {
      return clock.t;
    },
    get playing() {
      return clock.playing;
    },
    get ended() {
      return clock.ended;
    },
  };

  const toggle = () => (clock.playing ? stop() : player.play());
  const { signal } = gone;
  el.addEventListener('click', toggle, { signal });
  el.addEventListener(
    'keydown',
    (event) => {
      if (event.target !== el || (event.key !== ' ' && event.key !== 'Enter')) return;
      event.preventDefault();
      toggle();
    },
    { signal },
  );
  document.addEventListener('visibilitychange', () => document.hidden && clock.playing && stop(), { signal });
  film.forEach(({ thing }, i) => {
    if (thing) player.setThing(i, thing);
  });
  return player;
}

/** Fetches the pictures that a telling opens with, before there is a stage for it. */
export async function fetchOpening(telling: Telling | undefined): Promise<void> {
  // The teller's own puppets are cut out for each stage, so there is nothing to keep.
  if (!telling || telling.look?.cast) return;
  const stage = await loadStage(telling.story, telling.part);
  await show({ set: make('div'), plate: make('div') }, telling, stage, true).ready;
}

/** One still scene of a part, for tiles. */
export function poster(el: HTMLElement, story: string, part: number, lamp?: Lamp): void {
  light(el, lamp);
  el.ariaHidden = 'true';
  void loadStage(story, part).then(async ({ scenes }) => {
    const cast = Object.values(scenes).find((actors) => actors.length > 0) ?? [];
    const opening = cast.filter(({ id }, i) => cast.findIndex((other) => other.id === id) === i);
    const puppets = opening.map((a) => actor(story, a));
    await loaded(puppets);
    el.append(...puppets);
  });
}
