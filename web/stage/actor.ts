/** A puppet or a thing, cut out whole, with its own shadow. */

import type { Actor } from '../../shared/story.ts';
import type { Puppets } from './cast.ts';
import { findPeople, pictureOf } from './files.ts';

export function make(
  tag: 'div' | 'p' | 'b' | 'i' | 'span',
  name = '',
  ...inside: (Node | string)[]
): HTMLElement {
  const element = document.createElement(tag);
  if (name) element.className = name;
  element.append(...inside);
  return element;
}

/** Puts anything where an actor stands. `.b-actor` has its place on the stage, `.body` bends and sways. */
export function stand(a: Actor, ...inside: Node[]): HTMLElement {
  const body = make('div', 'body', ...inside);
  if (a.flip) body.style.scale = '-1 1';
  const puppet = make('div', 'b-actor', body);
  puppet.toggleAttribute('data-hang', a.hang);
  puppet.style.setProperty('--h', String(a.h));
  puppet.style.setProperty('--at', String(a.x));
  // Square, until a picture says otherwise.
  puppet.style.aspectRatio = '1';
  if (a.top === undefined) puppet.style.bottom = `calc(var(--fl, 20cqh) + ${(a.y ?? 18) - 20}cqh)`;
  else puppet.style.top = `max(${a.top}%, var(--hang, var(--tl, 0px)))`;
  return puppet;
}

const image = (src: string, name = ''): HTMLImageElement => {
  const img = new Image();
  img.alt = '';
  img.className = name;
  img.src = src;
  return img;
};

/** `own` are the teller's puppets. Whoever isn't among them looks as in every other video. */
export function actor(story: string, a: Actor, own?: Puppets): HTMLElement {
  const drawn = own?.get(a.picture);
  const address = drawn?.picture ?? pictureOf(story, a.picture);
  const picture = image(address);
  const shadow = image(drawn?.shadow ?? pictureOf(story, `${a.picture}.shadow`), 'sh');
  // Someone who talks with the reader before any stage of a book was shown.
  if (!address)
    void findPeople().then(() => {
      picture.src = pictureOf(story, a.picture);
      shadow.src = pictureOf(story, `${a.picture}.shadow`);
    });
  const puppet = stand(a, ...(a.rod ? [make('i', 'rod')] : []), shadow, picture);
  // Until there is a picture, neither its rod nor its shadow may show.
  puppet.style.visibility = 'hidden';
  picture.onload = () => {
    puppet.style.visibility = '';
    puppet.style.aspectRatio = `${picture.naturalWidth} / ${picture.naturalHeight}`;
  };
  return puppet;
}

/** When the pictures of these actors can be shown. One that cannot be fetched stays away, with its rod. */
export const loaded = (puppets: HTMLElement[]): Promise<unknown> =>
  Promise.allSettled(puppets.flatMap((p) => [...p.querySelectorAll('img')]).map((img) => img.decode()));
