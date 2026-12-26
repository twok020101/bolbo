/** Plays one telling: brings the puppets on and off, and turns the card. */

import type { Actor, Move, Stage } from '../../shared/story.ts';
import type { Look, Subtitles, Telling } from '../../shared/telling.ts';
import { actor, loaded, make, stand } from './actor.ts';
import { captions } from './captions.ts';
import { card } from './card.ts';
import type { Puppets } from './cast.ts';
import type { Cutout } from './cutout.ts';
import { move, moves } from './motion.ts';
import { swayOf } from './sway.ts';
import { CARD, type Cue, timeline } from './timeline.ts';

/** What the player plays: a telling, or one answer in a family video. Times are in seconds. */
export type View = {
  /** Shows the moment `t`, `dt` after the last one. */
  step(t: number, dt: number): void;
  /** Jumps to a moment, whatever was there before. */
  seek(t: number): void;
};

/** Where a video is built: the puppets' place, and the plate for the words. */
export type Boards = { set: HTMLElement; plate: HTMLElement };

export type Show = View & {
  /** The first scene's pictures can be shown. */
  ready: Promise<unknown>;
  /** Puts the drawing on the back of the card. */
  draw(drawing: Cutout): void;
  /** Puts these on the plate instead of the teller's own words, or those again. */
  write(subtitles: Subtitles | undefined): void;
  /** Everyone goes. */
  clear(): void;
};

/** The word is read before the card turns over. */
const READ = 1.1;
/** Long enough ago that the move is over. */
const DONE = -10;

/** How much taller or shorter someone gets. When one towers, the other shrinks: there is no room above. */
const SIZE = { towering: { self: 1.06, other: 0.74 }, small: { self: 0.7, other: 1.08 } } as const;

/** People grow and shrink with what the teller thinks of them. Things stay as they are. */
function sized(a: Actor, look: Look | undefined): Actor {
  if (!look || !a.rod) return a;
  let { h } = a;
  for (const [id, size] of Object.entries(look.size))
    if (size) h *= SIZE[size][id === a.id ? 'self' : 'other'];
  return { ...a, h };
}

/** `posed`: whoever opens the video without waiting for a word is already standing there. */
export function show(
  { set, plate }: Boards,
  telling: Telling,
  stage: Stage,
  posed: boolean,
  owned?: Puppets,
): Show {
  const { scenes, cues: planned, captions: chunks } = timeline(telling, stage);
  const opens = ({ scene, actor, move: name }: Cue) =>
    scene === 0 && moves[name].kind === 'in' && !scenes[0]?.actors[actor]?.on;
  const cues = posed ? planned.map((cue) => (opens(cue) ? { ...cue, t: DONE } : cue)) : planned;
  let text = captions(plate, telling.words, chunks);
  plate.lang = telling.lang;
  const sway = swayOf(telling);

  const own = telling.thing && card(telling.thing.said);
  const cardAt = cues.find(({ scene, actor }) => scenes[scene]?.actors[actor] === CARD)?.t;
  const turnAt = (cardAt ?? Number.POSITIVE_INFINITY) + READ;
  let drawn = false;

  const casts: HTMLElement[][] = [];
  /** The puppets of a scene. Built when it is nearly time, so nothing is fetched for a scene nobody reaches. */
  const cast = (i: number): HTMLElement[] => {
    const scene = scenes[i];
    if (!scene) return [];
    const built = casts[i];
    if (built) return built;
    const puppets = scene.actors.map((a) =>
      a === CARD && own ? stand(a, own.el) : actor(telling.story, sized(a, telling.look), owned),
    );
    for (const puppet of puppets) puppet.hidden = true;
    const place = make('div', 'scene', ...puppets);
    place.toggleAttribute('data-mirror', scene.mirror);
    set.append(place);
    casts[i] = puppets;
    return puppets;
  };

  const go = (puppet: HTMLElement, name: Move): Animation => {
    const animation = move(puppet, name);
    if (moves[name].kind === 'out') {
      animation.onfinish = () => {
        puppet.hidden = true;
      };
    }
    return animation;
  };

  const run = ({ t, scene, actor, move: name }: Cue, at: number) => {
    const puppet = cast(scene)[actor];
    if (!puppet) return;
    const { kind, ms } = moves[name];
    const age = (at - t) * 1000;
    if (kind === 'in') puppet.hidden = false;
    if (kind === 'out' && age >= ms) {
      puppet.hidden = true;
      return;
    }
    const animation = go(puppet, name);
    if (age >= ms) animation.finish();
    // A frame or two late is not worth a jump.
    else if (age > 30) animation.currentTime = age;
  };

  let now = 0;
  let next = 0;

  /** The voice moves one puppet: whoever is being talked about, or the first on stage. */
  const listen = () => {
    const actors = scenes[now]?.actors ?? [];
    const on = cast(now).filter((puppet) => !puppet.hidden);
    const talked = cast(now).find((puppet, i) => actors[i]?.voice && !puppet.hidden);
    sway.move((talked ?? on[0])?.querySelector<HTMLElement>('.body') ?? undefined);
  };

  const step = (t: number, dt: number) => {
    const was = [now, next];
    while ((scenes[now + 1]?.t ?? Number.POSITIVE_INFINITY) <= t) now++;
    for (let cue = cues[next]; cue && cue.t <= t; cue = cues[++next]) run(cue, t);
    if (now !== was[0] || next !== was[1]) listen();
    // While a scene plays, the next one's pictures are fetched and unpacked.
    if (dt && scenes[now + 1] && !casts[now + 1]) void loaded(cast(now + 1));
    sway.step(t, dt, text.at(t, dt) % 2 ? -1 : 1);
    if (drawn && t >= turnAt) own?.turn();
  };

  return {
    ready: loaded(cast(0)),
    step,
    seek(t) {
      for (const animation of set.getAnimations({ subtree: true })) animation.cancel();
      for (const puppet of casts.flat()) puppet.hidden = true;
      own?.close();
      text.reset();
      now = Math.max(
        0,
        scenes.findLastIndex((scene) => scene.t <= t),
      );
      next = cues.findIndex((cue) => cue.t > t);
      if (next < 0) next = cues.length;
      for (const cue of cues.slice(0, next)) if (cue.scene === now) run(cue, t);
      listen();
      step(t, 0);
    },
    draw(drawing) {
      own?.draw(drawing);
      drawn = true;
    },
    write(subtitles) {
      const { words, lang } = subtitles ?? telling;
      text = captions(plate, words, subtitles ? timeline(telling, stage, subtitles).captions : chunks);
      plate.lang = lang;
      plate.toggleAttribute('data-translated', subtitles !== undefined);
    },
    clear() {
      for (const puppet of casts.flat()) if (!puppet.hidden) go(puppet, 'lift');
    },
  };
}
