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
  aircraft: 'aeroplane',
  airplane: 'aeroplane',
  almirah: 'cupboard',
  armchair: 'chair',
  backpack: 'school-bag',
  bonfire: 'fire',
  boot: 'shoe',
  candy: 'toffee',
  cane: 'stick',
  canister: 'tin',
  carpet: 'rug',
  'ceiling-fan': 'electric-fan',
  cellphone: 'phone',
  chapati: 'roti',
  'chess-set': 'chessboard',
  chest: 'box',
  cloak: 'coat',
  closet: 'cupboard',
  coach: 'carriage',
  coffee: 'cup',
  comic: 'book',
  'comic-book': 'book',
  controller: 'gamepad',
  cookie: 'biscuit',
  crayon: 'pencil',
  cushion: 'pillow',
  dhol: 'drum',
  diary: 'book',
  document: 'paper',
  envelope: 'letter',
  feather: 'pen',
  flashlight: 'torch',
  flask: 'bottle',
  flatbread: 'roti',
  'flip-flop': 'slipper',
  food: 'plate',
  greatcoat: 'coat',
  jacket: 'coat',
  joystick: 'gamepad',
  lantern: 'lamp',
  laptop: 'computer',
  loaf: 'bread',
  lock: 'locked-door',
  lollipop: 'toffee',
  'looking-glass': 'mirror',
  meal: 'plate',
  medicine: 'bottle',
  mithai: 'laddu',
  mobile: 'phone',
  money: 'coin',
  mug: 'cup',
  notebook: 'book',
  nut: 'almond',
  'pedestal-fan': 'electric-fan',
  photo: 'photograph',
  'picture-frame': 'picture-frames',
  plane: 'aeroplane',
  popsicle: 'kulfi',
  potion: 'bottle',
  present: 'gift',
  quill: 'pen',
  quilt: 'blanket',
  raisin: 'almond',
  rice: 'plate',
  sandal: 'slipper',
  satchel: 'school-bag',
  schoolbag: 'school-bag',
  ship: 'boat',
  smartphone: 'phone',
  'soccer-ball': 'football',
  spectacles: 'glasses',
  staff: 'stick',
  stairs: 'staircase',
  stool: 'chair',
  sweet: 'laddu',
  'table-fan': 'electric-fan',
  tablet: 'phone',
  tea: 'cup',
  teacup: 'cup',
  teddy: 'teddy-bear',
  textbook: 'book',
  thali: 'plate',
  top: 'spinning-top',
  'toy-boat': 'paper-boat',
  trunk: 'box',
  tv: 'television',
  'video-game': 'gamepad',
  waistcoat: 'coat',
  wardrobe: 'cupboard',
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

/** What a teller named, such as "cricket bat". */
export const thingNamed = (name: string): string =>
  thingOf(`thing-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`);
