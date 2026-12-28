import type { Mood } from '../../shared/telling.ts';
import { make } from './actor.ts';

/** The colour of the cloth. */
export type Lamp = 'haldi' | 'guava' | 'parrot' | 'monsoon';

/** The lamp-lit cloth and the floor. */
export function light(el: HTMLElement, lamp: Lamp = 'haldi', mood: Mood = 'plain'): void {
  el.classList.add('b-stage');
  el.dataset.lamp = lamp;
  el.dataset.mood = mood;
  const weather = mood === 'plain' ? [] : [make('div', 'far'), make('div', 'air')];
  el.replaceChildren(make('div', 'cloth'), ...weather, make('div', 'floor'));
}
