/** Turns a telling's words and a part's stage file into who moves when. Pure, so it can be tested alone. Times are in seconds. */

import type { Actor, Move, Stage } from '../../shared/story.ts';
import { ANSWER, type Line, TELLER, type Telling, type Word } from '../../shared/telling.ts';
import { moves } from './motion.ts';

export type Scene = {
  id: string;
  t: number;
  until: number;
  actors: Actor[];
  /** The same place seen from the other side, so that a scene that comes back looks new. */
  mirror: boolean;
};
/** `scene` and `actor` are places in `scenes` and in that scene's `actors`. */
export type Cue = { t: number; scene: number; actor: number; move: Move };
/** Words on the plate. 'big' is the teller's own thought over the puppets, 'alone' has the stage to itself. */
export type Caption = { from: number; to: number; size: 'plain' | 'big' | 'alone' };
export type Timeline = { scenes: Scene[]; cues: Cue[]; captions: Caption[]; end: number };

/** Where the teller's answer goes: a card that starts as their word. */
export const CARD: Actor = {
  id: 'card',
  picture: '',
  x: 47,
  top: 12,
  h: 27,
  voice: true,
  enter: 'press',
  by: 0.7,
  acts: [{ move: 'wag', by: 3 }],
  idle: ['nod', 'wag'],
};

/** A thought shorter than this is said over the scene before it. A longer one clears the stage. */
const ASIDE = 3;
/** A place that goes on for longer than this is seen from the other side from its next sentence. */
const TAKE = 12;
/** Puppets move a little before the word is out, or they look late. */
const EARLY = 0.08;
/** The old scene lifts off before the new one walks in. */
const CLEAR = 0.24;
/** The shortest time a puppet keeps one pose. */
const POSE = 1.8;
/** Nobody arrives this close to the end of a scene. */
const LAST_IN = 1;
/** A reaction that has to wait longer than this for its turn has lost its word. */
const PATIENCE = 0.6;
/** With nothing for this long, someone makes a small move. */
const STILL = 2.4;

const seconds = (move: Move): number => moves[move].ms / 1000;
const leaves = (move: Move): boolean => moves[move].kind === 'out';
const arrives = (move: Move): boolean => moves[move].kind === 'in';

/** Spelling that speech to text gets either way: case, signs, the dot under a letter, ँ or ं. */
const plain = (text: string): string =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]|\u093c/gu, '')
    .replaceAll('\u0901', '\u0902');

/** When any of these was said. A stem is enough: "खेल" hears "खेलता". */
function said(stems: string[] | undefined, words: Word[]): number[] {
  const wanted = (stems ?? []).map(plain);
  return words.filter(({ w }) => wanted.some((stem) => plain(w).startsWith(stem))).map(({ s }) => s - EARLY);
}

type Take = { id: string; from: number; to: number };

/** Sentences next to each other in the same place become one take. */
function takesOf({ words, lines }: Telling, stage: Stage): Take[] {
  const lasts = (from: number, to: number) => (words[to]?.e ?? 0) - (words[from]?.s ?? 0);
  const takes: Take[] = [];
  for (const { from, to, scene } of lines) {
    const before = takes.at(-1);
    const aside = scene === TELLER && lasts(from, to) < ASIDE;
    const known = scene === TELLER || scene === ANSWER || scene in stage.scenes;
    const id = known && !(aside && before) ? scene : (before?.id ?? TELLER);
    if (before?.id === id && lasts(before.from, to) <= TAKE) before.to = to;
    else takes.push({ id, from, to });
  }
  // Nobody stays for an empty stage, so whoever comes first is there from the start.
  const [opening, next] = takes;
  if (opening?.id === TELLER && next && next.id !== ANSWER) {
    opening.id = next.id;
    if (lasts(opening.from, next.to) <= TAKE) takes.splice(0, 2, { ...opening, to: next.to });
  }
  return takes;
}

/** More people don't fit on a phone. */
const CROWD = 2;
/** Where someone stands who comes from the left. */
const LEFT = 2;

/**
 * Everyone tells it in their own way: someone they name comes on, also where the story has them elsewhere. When it gets
 * too full, whoever was not named makes room.
 */
function withNamed(actors: Actor[], cast: Actor[], words: Word[]): Actor[] {
  const isNamed = (who: string) => cast.some(({ id, on }) => id === who && said(on, words).length > 0);
  let there = actors;
  for (const right of cast) {
    if (there.some(({ id }) => id === right.id) || !isNamed(right.id)) continue;
    const people = [...new Set(there.filter(({ rod }) => rod).map(({ id }) => id))];
    if (people.length >= CROWD) {
      const quiet = people.findLast((id) => !isNamed(id));
      if (quiet === undefined) continue;
      there = there.filter(({ id }) => id !== quiet);
    }
    const others = there.filter(({ rod }) => rod).map(({ x }) => x);
    const isTaken = others.length > 0 && Math.min(...others) > right.x - Math.max(...others);
    there = [...there, isTaken ? { ...right, x: LEFT, enter: 'left', flip: !right.flip } : right];
  }
  return there;
}

function scenesOf(takes: Take[], telling: Telling, stage: Stage, end: number): Scene[] {
  const starts = takes.map(({ from }, i) => (i ? (telling.words[from]?.s ?? 0) : 0));
  const answer = telling.thing ? [...stage.answer, CARD] : stage.answer;
  const scenes: Scene[] = [];
  takes.forEach(({ id, from, to }, i) => {
    const before = scenes.findLast((scene) => scene.id === id);
    const actors = stage.scenes[id];
    const words = telling.words.slice(from, to + 1);
    scenes.push({
      id,
      t: starts[i] ?? 0,
      until: starts[i + 1] ?? end,
      actors: id === ANSWER ? answer : actors ? withNamed(actors, stage.cast ?? [], words) : [],
      mirror: before ? !before.mirror : false,
    });
  });
  return scenes;
}

/** An actor's time on stage, and how it goes. */
type Turn = { actor: Actor; index: number; in: number; out: number; exit: Move };
type Wish = { t: number; index: number; move: Move };

/** When a word brings this about, or else the time it happens by itself. */
function due({ on, by }: { on?: string[]; by?: number }, scene: Scene, words: Word[]): number[] {
  const heard = said(on, words);
  return heard.length || by === undefined ? heard : [scene.t + by];
}

/** Who comes on, and when. A new pose of someone waits until the last one has been seen. */
function turnsOf(scene: Scene, words: Word[]): Turn[] {
  const opens = scene.t + (scene.t ? CLEAR : 0);
  const latest = scene.until - LAST_IN;
  const turns: Turn[] = [];
  scene.actors.forEach((actor, index) => {
    const before = turns.findLast((turn) => turn.actor.id === actor.id);
    const named = said(actor.on, words)[0];
    const wanted = named ?? scene.t + (actor.by ?? 0);
    const at = Math.max(before ? before.in + POSE : opens, Math.min(wanted, latest));
    // What nobody named comes only if there is time for it, and so does a new pose.
    if ((actor.on && named === undefined && wanted > latest) || (before && at > latest)) return;
    if (before && before.out > at - CLEAR) Object.assign(before, { out: at - CLEAR, exit: 'lift' });

    const exit = actor.acts?.find(({ move }) => leaves(move));
    const goes = exit && due(exit, scene, words).find((t) => t > at);
    const out = goes === undefined ? Number.POSITIVE_INFINITY : Math.max(goes, at + POSE);
    turns.push({ actor, index, in: at, out, exit: exit?.move ?? 'lift' });
  });
  return turns;
}

/** What one actor would like to do: come on, react to words, and go. */
function wishesOf({ actor, index, in: from, out, exit }: Turn, scene: Scene, words: Word[]): Wish[] {
  const enter = actor.enter ?? 'press';
  const ready = from + seconds(enter);
  const last = Math.min(out, scene.until) - 0.3;
  const acts = (actor.acts ?? [])
    .filter(({ move }) => !leaves(move))
    .flatMap((act) => {
      const times = due(act, scene, words).map((t) => Math.max(t, ready));
      return (moves[act.move].once ? times.slice(0, 1) : times).map((t) => ({ t, index, move: act.move }));
    })
    .filter(({ t }) => t < last);
  return [
    { t: from, index, move: enter },
    ...acts,
    ...(out < scene.until ? [{ t: out, index, move: exit }] : []),
  ];
}

/** Lets at most two move at once, three as a scene opens, and each puppet do one thing at a time. */
function pace(wishes: Wish[], scene: Scene): Wish[] {
  const kept: Wish[] = [];
  const done = ({ t, move }: Wish) => t + seconds(move);
  for (const wish of wishes.sort((a, b) => a.t - b.t)) {
    let { t } = wish;
    while (!leaves(wish.move)) {
      const moving = kept.filter((k) => !leaves(k.move) && k.t <= t && done(k) > t);
      const own = moving.find(({ index }) => index === wish.index);
      if (own) t = done(own);
      else if (moving.length >= (t < scene.t + 1 ? 3 : 2)) t = Math.min(...moving.map(done));
      else break;
    }
    const must = arrives(wish.move) || leaves(wish.move);
    if (must) t = Math.max(scene.t, Math.min(t, scene.until - 0.3));
    if (must || t - wish.t < PATIENCE) kept.push({ ...wish, t });
  }
  return kept.sort((a, b) => a.t - b.t);
}

/** Keeps a long scene alive: when nothing has happened for a while, someone moves a little on a strong word. */
function fill(wishes: Wish[], turns: Turn[], scene: Scene, words: Word[], loud: string): Wish[] {
  const strongest = (after: number, before: number): number | undefined =>
    words
      .filter(({ s }) => s >= after && s <= before)
      .sort((a, b) => level(loud, b.s + 0.1) - level(loud, a.s + 0.1))[0]?.s;
  const beats: Wish[] = [];
  let last = scene.t;
  for (const next of [...wishes, { t: scene.until, index: -1 }]) {
    while (next.t - last > STILL) {
      const t = strongest(last + 1.3, last + 2) ?? last + 1.7;
      const free = turns.filter(({ actor, index, in: from, out }) => {
        const busyUntil = Math.max(
          ...wishes.filter((w) => w.index === index && w.t < t).map((w) => w.t + seconds(w.move)),
        );
        return actor.idle?.length && from < t && busyUntil <= t && t + 1.2 < out && next.index !== index;
      });
      const who = free[beats.length % free.length];
      const move = who?.actor.idle?.[Math.floor(beats.length / free.length) % who.actor.idle.length];
      if (who && move) beats.push({ t, index: who.index, move });
      last = t;
    }
    last = Math.max(last, next.t);
  }
  return [...wishes, ...beats];
}

/** At most this fits on the plate without covering the puppets. */
const ROOM = {
  plain: { words: 9, letters: 44 },
  big: { words: 7, letters: 30 },
  alone: { words: 5, letters: 24 },
} as const;

/** Breaks a sentence at its commas and breaths, and what is still too long into about equal pieces. */
function captionsOf(words: Word[], line: Line, size: Caption['size']): Caption[] {
  const room = ROOM[size];
  const letters = (from: number, to: number) =>
    words.slice(from, to + 1).reduce((sum, { w }) => sum + w.length + 1, -1);
  const pieces = (from: number, to: number) =>
    Math.ceil(Math.max((to - from + 1) / room.words, letters(from, to) / room.letters));
  const captions: Caption[] = [];
  let from = line.from;
  const close = (to: number) => {
    if (letters(from, to) > to - from) captions.push({ from, to, size });
    from = to + 1;
  };
  const phrase = (to: number) => {
    const [first, count] = [from, pieces(from, to)];
    const each = letters(first, to) / count;
    for (let i = first; i < to; i++) {
      const done = Math.floor((letters(first, i) + 1) / each);
      if (done > Math.floor((letters(first, i - 1) + 1) / each) && done < count) close(i);
    }
    close(to);
  };
  for (let i = line.from; i < line.to && pieces(from, line.to) > 1; i++) {
    const [word, next] = [words[i], words[i + 1]];
    const breath = /[,;:।?!.]$/.test(word?.w ?? '') || (next?.s ?? 0) - (word?.e ?? 0) > 0.35;
    if (breath && i - from >= 2 && line.to - i >= 2) phrase(i);
  }
  phrase(line.to);
  return captions;
}

/** How loud the voice is, 0 to 1. `loud` has one digit for every 0.1 s. */
export const level = (loud: string, t: number): number => Number(loud[Math.floor(t * 10)] ?? 0) / 9;

/** `read` is what stands on the plate: the same lines in another language, or as they were told. */
export function timeline(
  told: Telling,
  stage: Stage,
  read: Pick<Telling, 'words' | 'lines'> = told,
): Timeline {
  const pairs = told.lines.flatMap((line, i) =>
    told.words[line.from] && told.words[line.to] ? [{ line, shown: read.lines[i] ?? line }] : [],
  );
  const telling = { ...told, lines: pairs.map(({ line }) => line) };
  const { words, audio } = telling;
  const end = Math.max(audio.secs, words.at(-1)?.e ?? 0);
  const takes = takesOf(telling, stage);
  const scenes = scenesOf(takes, telling, stage, end);

  const cues: Cue[] = [];
  const captions: Caption[] = [];
  takes.forEach(({ from, to }, i) => {
    const scene = scenes[i];
    if (!scene) return;
    const spoken = words.slice(from, to + 1);
    const turns = turnsOf(scene, spoken);
    const wishes = turns.flatMap((turn) => wishesOf(turn, scene, spoken));
    const paced = pace(wishes, scene);
    for (const { t, index, move } of fill(paced, turns, scene, spoken, audio.loud ?? '')) {
      cues.push({ t, scene: i, actor: index, move });
    }
    if (i < scenes.length - 1) {
      for (const { index } of turns.filter(({ out }) => out > scene.until)) {
        cues.push({ t: scene.until, scene: i, actor: index, move: 'lift' });
      }
    }
    for (const { line, shown } of pairs.filter(({ line }) => line.from >= from && line.to <= to)) {
      // With nobody to look at, the words have the stage.
      const size = scene.actors.length === 0 ? 'alone' : line.scene === TELLER ? 'big' : 'plain';
      captions.push(...captionsOf(read.words, shown, size));
    }
  });
  return { scenes, cues: cues.sort((a, b) => a.t - b.t), captions, end };
}
