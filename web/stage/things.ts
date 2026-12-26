/**
 * The things that any book can use, such as a door: each drawn once by us, plain and bold. scripts/draw-shadows.ts makes
 * their shadows. files.ts fetches this list with the first stage that needs it, so that the app starts without it.
 */

const drawn = import.meta.glob<string>('./puppets/thing-*.{svg,webp}', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
});

/** Other words for something that is here. */
const SAME: Record<string, string> = {
  armchair: 'chair',
  bonfire: 'fire',
  boot: 'shoe',
  cane: 'stick',
  carpet: 'rug',
  'chess-set': 'chessboard',
  chest: 'box',
  cloak: 'coat',
  coach: 'carriage',
  envelope: 'letter',
  feather: 'pen',
  flask: 'bottle',
  greatcoat: 'coat',
  jacket: 'coat',
  lantern: 'lamp',
  lock: 'locked-door',
  loaf: 'bread',
  'looking-glass': 'mirror',
  medicine: 'bottle',
  money: 'coin',
  photo: 'photograph',
  'picture-frame': 'picture-frames',
  potion: 'bottle',
  quill: 'pen',
  ship: 'boat',
  spectacles: 'glasses',
  staff: 'stick',
  stairs: 'staircase',
  stool: 'chair',
  teacup: 'cup',
  trunk: 'box',
  waistcoat: 'coat',
};

/** In English the last word says what it is: "old-chess-board" is also "chess-board", "chessboard" and "board". */
function shorter(name: string): string[] {
  const words = name.split('-');
  return words.flatMap((_, i) => [words.slice(i).join('-'), words.slice(i).join('')]);
}

/** Every name it could have here, the nearest first. "heap-of-leaves" is a "leaves-heap", or else "leaves". */
function namesOf(name: string): string[] {
  const [what = '', ...of] = name.replace(/-(with|in|on|for|from)-.*/, '').split('-of-');
  const names = [name, ...shorter([...of, what].join('-')), ...shorter(of.join('-'))];
  return names.flatMap((one) => [one, one.replace(/(?<=x|ch|sh)es$|s$/, '')]).map((one) => SAME[one] ?? one);
}

/** Its address, or the address of its shadow for "thing-old-door.shadow". '' when nothing like it is drawn. */
export function thingOf(picture: string): string {
  const [, name, shadow] = picture.match(/^thing-([a-z-]+)(\.shadow)?$/) ?? [];
  if (!name) return '';
  const file = shadow ? '.shadow.webp' : '.svg';
  const [nearest = ''] = namesOf(name).flatMap((one) => drawn[`./puppets/thing-${one}${file}`] ?? []);
  return nearest;
}
