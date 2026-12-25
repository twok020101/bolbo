/** A family video after its teller: everyone's answer comes in large, says its line, and takes its place on one string. */

import type { Film } from '../../shared/telling.ts';
import { make } from './actor.ts';
import { captions } from './captions.ts';
import { card } from './card.ts';
import type { Cutout } from './cutout.ts';
import { ease, still, time } from './motion.ts';
import type { Boards, View } from './show.ts';
import { swayOf } from './sway.ts';
import { CARD, timeline } from './timeline.ts';

const { flick, swing } = ease;

/** In seconds after an answer starts, and before it ends. */
const ARRIVE = 0.3;
const SETTLE = 0.9;
/** The word is read before its card turns over. */
const READ = 1.6;
/** From this many on, every other card hangs lower. */
const MANY = 4;

/** The string, as a curve in percent of the stage: both ends, and the point that pulls it down. */
const STRING = { left: -2, right: 102, end: 12, sag: 34 } as const;

/** Where card `i` of `count` hangs, in percent of the stage. */
function spotOf(i: number, count: number): { x: number; y: number; low: boolean } {
  const x = count === 1 ? 50 : 18 + (64 * i) / (count - 1);
  const along = (x - STRING.left) / (STRING.right - STRING.left);
  const y = STRING.end * ((1 - along) ** 2 + along ** 2) + 2 * STRING.sag * along * (1 - along);
  const low = count >= MANY && i % 2 === 1;
  return { x, y: low ? y + 30 : y, low };
}

const string = `<svg class="line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M${STRING.left} ${STRING.end}Q50 ${STRING.sag} ${STRING.right} ${STRING.end}"/></svg>`;

export type Family = {
  /** The answer that is telling `clip` of the film. */
  view(clip: number): View;
  draw(clip: number, drawing: Cutout): void;
  /** Every card swings once: the video is over. */
  wave(): void;
};

export function family({ set, plate }: Boards, film: Film): Family {
  set.innerHTML = string;
  const pegs = film.map(({ thing, by }) => {
    const side = card(thing?.said ?? by);
    const paper = make('div', 'p', side.el, make('b', '', thing ? by : ''));
    const peg = make('div', 'b-peg', paper);
    peg.hidden = true;
    set.append(peg);
    return { peg, paper, side, drawn: false };
  });
  /** A teller who skipped the question has no card on the string. */
  const first = film[0]?.thing ? 0 : 1;

  /** Hangs the cards up to and including `last`. The ones already there make room. */
  const hang = (last: number, moving: boolean) => {
    const count = last - first + 1;
    set.toggleAttribute('data-many', count >= MANY);
    pegs.forEach(({ peg }, i) => {
      peg.hidden = i < first || i > last;
      if (peg.hidden) return;
      const { x, y, low } = spotOf(i - first, count);
      peg.toggleAttribute('data-low', low);
      peg.style.left = `${x}%`;
      peg.style.top = `${y}%`;
      if (!moving || i === last || still()) return;
      const was = spotOf(i - first, count - 1);
      peg.animate([{ transform: `translate(${was.x - x}cqw,${was.y - y}cqh)` }, { transform: 'none' }], {
        duration: time.enter,
        easing: flick,
      });
    });
  };

  /** The answer being told now. */
  let telling = 0;

  const view = (clip: number): View => {
    const answer = film[clip];
    const mine = pegs[clip];
    if (!answer || !mine) return { step() {}, seek() {} };
    const { peg, paper, side } = mine;
    // Their card is on the stage, so the words stay below it.
    const plan = timeline(answer, { scenes: {}, answer: [CARD], hint: '', art: {} });
    const text = captions(plate, answer.words, plan.captions);
    const sway = swayOf(answer);
    const { x, y } = spotOf(clip - first, clip - first + 1);
    const settleAt = Math.max(ARRIVE + READ, plan.end - SETTLE);
    let arrived = false;
    let settled = false;
    /** In the middle, as large as it fits. */
    let large = '';

    const arrive = () => {
      arrived = true;
      hang(clip, true);
      if (still()) return;
      const size = Math.max(1.1, Math.min(2, (set.clientHeight * 0.6) / peg.offsetHeight));
      large = `translate(${50 - x}cqw,${13 - y}cqh) scale(${size.toFixed(2)})`;
      peg.animate(
        [
          { transform: `translateX(110cqw) ${large} rotate(9deg)`, easing: flick },
          { transform: `${large} rotate(-6deg)`, offset: 0.55, easing: swing },
          { transform: `${large} rotate(2deg)`, offset: 0.8, easing: swing },
          { transform: large },
        ],
        { duration: time.settle, fill: 'both' },
      );
      sway.move(paper);
    };

    const settle = () => {
      settled = true;
      sway.move(undefined);
      if (still()) return;
      peg.animate(
        [
          { transform: large, easing: swing },
          { transform: 'rotate(-7deg)', offset: 0.7, easing: swing },
          { transform: 'rotate(3deg)', offset: 0.86, easing: swing },
          { transform: 'none' },
        ],
        { duration: 700, fill: 'both' },
      );
    };

    const step = (t: number, dt: number) => {
      if (!arrived && t >= ARRIVE) arrive();
      if (!settled && t >= settleAt) settle();
      if (mine.drawn && t >= ARRIVE + READ) side.turn();
      sway.step(t, dt, text.at(t, dt) % 2 ? -1 : 1);
    };

    return {
      step,
      seek(t) {
        for (const animation of set.getAnimations({ subtree: true })) animation.cancel();
        arrived = settled = false;
        text.reset();
        telling = clip;
        hang(clip - 1, false);
        for (const one of pegs) one.side.close();
        for (const one of pegs.slice(0, clip)) if (one.drawn) one.side.turn();
        step(t, 0);
        for (const animation of set.getAnimations({ subtree: true })) animation.finish();
      },
    };
  };

  return {
    view,
    draw(clip, drawing) {
      const peg = pegs[clip];
      if (!peg) return;
      peg.side.draw(drawing);
      peg.drawn = true;
      // The card of the one who is talking turns in its own time.
      if (clip < telling) peg.side.turn();
    },
    wave() {
      if (still()) return;
      pegs.forEach(({ peg }, i) => {
        peg.animate(
          [
            { transform: 'none' },
            { transform: 'rotate(5deg)' },
            { transform: 'rotate(-4deg)' },
            { transform: 'rotate(2deg)' },
            { transform: 'none' },
          ],
          { duration: 1600, delay: i * 90, easing: swing },
        );
      });
    },
  };
}
