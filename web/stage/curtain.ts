/** The curtain call: after the last word everyone who was in the story comes out once more, and bows. */

import type { Actor, Stage } from '../../shared/story.ts';
import type { Film } from '../../shared/telling.ts';
import { actor, loaded, make } from './actor.ts';
import { forget, type Puppets, puppetsOf } from './cast.ts';
import { loadCast, loadStage } from './files.ts';
import { type Lamp, light } from './lamp.ts';
import { ease, move, still, time } from './motion.ts';

/** How tall they are and how far apart when 1, 2, 3, 4 or 5 stand side by side. `apart` is in percent of the stage. */
const ROWS = [
  { tall: 1.1, apart: 0 },
  { tall: 1.05, apart: 36 },
  { tall: 0.95, apart: 29 },
  { tall: 0.82, apart: 24 },
  { tall: 0.72, apart: 19 },
];
/** The floor's height, which is where they stand. */
const FLOOR = 18;

/** Those who were on stage most, up to five, and in the middle whoever was there most of all. */
export function inARow(stages: Stage[]): Actor[] {
  const seen = new Map<string, Actor[]>();
  for (const a of stages.flatMap(({ scenes }) => Object.values(scenes).flat()))
    if (a.rod) seen.set(a.id, [...(seen.get(a.id) ?? []), a]);
  const most = [...seen.values()].sort((a, b) => b.length - a.length).slice(0, ROWS.length);
  // Upright, not as they sit or lie somewhere.
  const upright = most.flatMap((poses) => poses.toSorted((a, b) => b.h - a.h)[0] ?? []);
  const { tall, apart } = ROWS[upright.length - 1] ?? { tall: 1, apart: 0 };
  return upright
    .reduce<Actor[]>((row, a, i) => (i % 2 ? [...row, a] : [a, ...row]), [])
    .map(({ id, picture, h }, i, row) => ({
      id,
      picture,
      rod: true,
      x: 50 + (i - (row.length - 1) / 2) * apart,
      y: FLOOR,
      h: h * tall,
    }));
}

/** One after the other, and they bow once the last one is there. In milliseconds. */
const NEXT = 320;
const BOW: Keyframe[] = [
  { transform: 'none', easing: ease.swing },
  { transform: 'rotate(13deg) scaleY(.94)', offset: 0.35, easing: ease.swing },
  { transform: 'rotate(13deg) scaleY(.94)', offset: 0.6, easing: ease.swing },
  { transform: 'none' },
];

/** All of the same story. Returns what takes them away. */
export function curtain(el: HTMLElement, film: Film, lamp?: Lamp): () => void {
  light(el, lamp);
  el.ariaHidden = 'true';
  const timers: ReturnType<typeof setTimeout>[] = [];
  let own: Puppets | undefined;
  let isGone = false;

  const call = async () => {
    const [first] = film;
    if (!first) return;
    const { story } = first;
    const drawn = film.findLast(({ look }) => look?.cast)?.look?.cast;
    const [stages, puppets] = await Promise.all([
      Promise.all(film.map(({ part }) => loadStage(story, part))),
      drawn && loadCast(story).then((characters) => puppetsOf(drawn, characters)),
    ]);
    own = puppets;
    const row = inARow(stages).map((a) => actor(story, a, own));
    await loaded(row);
    if (isGone) return own && forget(own);
    for (const puppet of row) puppet.hidden = true;
    el.append(make('div', 'set', ...row));
    for (const [i, puppet] of row.entries())
      timers.push(
        setTimeout(() => {
          puppet.hidden = false;
          // From the side they stand on.
          move(puppet, i < row.length / 2 ? 'left' : 'right');
        }, i * NEXT),
      );
    if (still()) return;
    const bow = () => {
      for (const puppet of row)
        puppet.querySelector('.body')?.animate(BOW, { duration: time.show * 2, fill: 'none' });
    };
    timers.push(setTimeout(bow, row.length * NEXT + time.show));
  };
  void call();

  return () => {
    isGone = true;
    for (const timer of timers) clearTimeout(timer);
    if (own) forget(own);
    el.replaceChildren();
  };
}
