// How the artist should draw the people of the books, and one plain puppet for every shape, for scripts/draw-people.ts.
// A book's people are those on the stage of a section that can be told. Their looks follow the book and its people.json.
// Nobody has light blue on: the sheets are light blue behind the figures, and it would be cut away with the rest.
import type { Shape } from '../shared/story.ts';
import type { OnePerPose } from '../worker/prompts.ts';

/** Someone who can take the brothers' poses. Every line says what takes the place of something the brothers have. */
export type OnTwoLegs = {
  who: string;
  /** A child or a creature is drawn over the little brother, a man or a woman over the big one. */
  body: 'child' | 'man' | 'woman' | 'creature';
  top: string;
  legs: string;
  feet: string;
  hair: string;
  face: string;
  extra?: string;
  glasses?: boolean;
  /** In place of the big brother's red book. */
  holds?: string;
};
export type Look = OnTwoLegs | OnePerPose;

/** By book, and then by the person's id in people.json. Kabuliwala has no people.json, so those two have a name. */
export const BOOKS: Record<string, Record<string, Look>> = {
  alice: {
    // Alice
    p1: {
      who: 'an English girl of seven, small and slim',
      body: 'child',
      top: 'a dark blue frock with short puffed sleeves under a white apron',
      legs: 'white stockings',
      feet: 'black strap shoes',
      hair: 'long straight fair hair down her back',
      face: 'a round face with large curious eyes',
    },
    // The White Rabbit
    p2: {
      who: 'a white rabbit that stands on its back legs like a person',
      body: 'creature',
      top: 'white fur and a red and yellow checked waistcoat with a small pocket',
      legs: 'white furry back legs',
      feet: 'long white paws',
      hair: 'two long white rabbit ears that stand straight up',
      face: 'a rabbit’s face with white fur, pink eyes and whiskers',
    },
    // Her sister
    p3: {
      who: 'an English girl of seventeen, slim',
      body: 'woman',
      top: 'a long plain plum-coloured dress with a white collar',
      legs: 'a skirt down to the ankles',
      feet: 'brown laced boots',
      hair: 'brown hair tied back with a ribbon',
      face: 'a calm face with quiet eyes',
      holds: 'a small green book',
    },
    // Dinah
    p4: {
      who: 'house cat',
      looks: 'plump, with soft dark grey fur, a white chest and green eyes',
      stand: 'stands on all four legs with its tail up',
      act: 'leaps forward with both front legs stretched out',
      low: 'lies on its belly with its head on its front paws',
    },
  },
  'shatranj-ke-khiladi': {
    // Mirza Sajjad Ali
    p1: {
      who: 'a nobleman of old Lucknow, about forty, slim',
      body: 'man',
      top: 'a long cream angarkha with fine white embroidery',
      legs: 'white pyjama, tight at the ankles',
      feet: 'golden brown pointed shoes',
      hair: 'black hair and a short black beard',
      face: 'dreamy eyes and raised eyebrows',
      extra: 'a small round cream cap',
    },
    // Meer Raushan Ali
    p2: {
      who: 'a nobleman of old Lucknow, about fifty, tall and thin',
      body: 'man',
      top: 'a long dark green angarkha with a golden belt',
      legs: 'cream pyjama, tight at the ankles',
      feet: 'black pointed shoes',
      hair: 'greying black hair and a thin moustache',
      face: 'narrow sly eyes and a thin smile',
      extra: 'a tall pointed dark green cap',
    },
    // Begum Sahiba, Mirza's wife
    p3: {
      who: 'a rich lady of old Lucknow, about thirty, slim',
      body: 'woman',
      top: 'a short deep red blouse with gold embroidery',
      legs: 'a wide deep red gharara with a gold border',
      feet: 'golden slippers',
      hair: 'long black hair in a plait',
      face: 'angry dark eyes and arched eyebrows',
      extra: 'a long solid deep red veil over the head, many glass bangles',
    },
    // Hiriya, the maid
    p4: {
      who: 'a young maid of old Lucknow, about twenty, thin',
      body: 'woman',
      top: 'a plain brown cotton blouse',
      legs: 'a plain rust-coloured cotton skirt down to the ankles',
      feet: 'bare feet',
      hair: 'black hair in a simple bun',
      face: 'tired eyes and a shy look',
      extra: 'a solid faded yellow veil over the head',
    },
    // Meer's Begum
    p5: {
      who: 'a rich lady of old Lucknow, about thirty-five, round',
      body: 'woman',
      top: 'a short indigo blouse with silver embroidery',
      legs: 'a wide indigo gharara with a silver border',
      feet: 'silver slippers',
      hair: 'black hair parted in the middle',
      face: 'clever eyes and a small smile',
      extra: 'a solid cream veil over the head, silver earrings',
    },
    // The horseman
    p6: {
      who: 'a rider of the royal army of old Lucknow, about thirty, strong',
      body: 'man',
      top: 'a red army coat with brass buttons and a black belt',
      legs: 'white riding trousers',
      feet: 'tall black boots',
      hair: 'black hair and a thick moustache',
      face: 'stern eyes and thick eyebrows',
      extra: 'a dark blue turban',
    },
  },
  'sherlock-holmes': {
    // Sherlock Holmes
    p1: {
      who: 'an English gentleman of 1890, a grown man of about forty, very tall and thin',
      body: 'man',
      top: 'a long dark plum dressing gown over a white shirt',
      legs: 'dark grey trousers',
      feet: 'black slippers',
      hair: 'black hair combed straight back from a very high forehead',
      face: 'a long bony grown-up face with hollow cheeks, a big hooked nose and sharp grey eyes',
    },
    // Dr. Watson
    p2: {
      who: 'an English doctor of 1890, about forty, broad and sturdy',
      body: 'man',
      top: 'a brown tweed jacket and waistcoat with a white collar',
      legs: 'brown tweed trousers',
      feet: 'brown laced shoes',
      hair: 'short brown hair and a brown moustache',
      face: 'a friendly round face with kind eyes',
      extra: 'a black top hat',
      holds: 'a brown doctor’s bag, held by its handle',
    },
    // Irene Adler
    p3: {
      who: 'an opera singer of 1890, about thirty, graceful',
      body: 'woman',
      top: 'a long emerald green dress with lace at the collar',
      legs: 'a wide emerald green skirt down to the floor',
      feet: 'black shoes',
      hair: 'dark curls pinned up',
      face: 'lively dark eyes and a proud look',
    },
    // The King of Bohemia
    p4: {
      who: 'a giant of a man of 1890, about thirty, very tall and very broad',
      body: 'man',
      top: 'a long dark blue cloak with a flame orange lining over a black suit',
      legs: 'black trousers',
      feet: 'tall black boots with brown fur at the top',
      hair: 'thick black hair',
      face: 'a long straight chin and a heavy mouth',
      extra: 'a black mask over the eyes',
    },
  },
  'time-machine': {
    // The Time Traveller
    p1: {
      who: 'an English inventor of 1895, a grown man of about forty-five, slim',
      body: 'man',
      top: 'a long black evening coat, a white shirt and a white bow tie',
      legs: 'black trousers',
      feet: 'black shoes',
      hair: 'untidy light brown hair and a short light brown beard',
      face: 'a pale grown-up face with lines on the forehead and bright grey eyes',
    },
    // Filby
    p2: {
      who: 'an English gentleman of 1895, about forty-five, stocky',
      body: 'man',
      top: 'a brown evening coat with a yellow waistcoat',
      legs: 'brown trousers',
      feet: 'brown shoes',
      hair: 'short red hair',
      face: 'raised red eyebrows and a doubting look',
    },
    // The Medical Man
    p3: {
      who: 'an English doctor of 1895, about sixty',
      body: 'man',
      top: 'a long black coat over a dark red waistcoat with a gold watch chain',
      legs: 'grey trousers',
      feet: 'black shoes',
      hair: 'grey hair and a full grey beard',
      face: 'wise eyes and bushy grey eyebrows',
    },
    // The Psychologist
    p4: {
      who: 'an English scholar of 1895, about fifty, thin',
      body: 'man',
      top: 'a dark grey jacket with a purple tie',
      legs: 'dark grey trousers',
      feet: 'black shoes',
      hair: 'thin brown hair, nearly bald',
      face: 'a narrow face with quiet eyes',
      glasses: true,
    },
    // The Provincial Mayor
    p5: {
      who: 'an English country gentleman of 1895, about fifty-five, stout',
      body: 'man',
      top: 'a tight mustard waistcoat under an open dark green coat',
      legs: 'checked brown trousers',
      feet: 'brown boots',
      hair: 'grey hair and thick grey side whiskers',
      face: 'round red cheeks and puzzled eyes',
    },
  },
  kabuliwala: {
    mini: {
      who: 'a Bengali girl of five, very small',
      body: 'child',
      top: 'a small yellow sari with a red border',
      legs: 'the sari down to the ankles',
      feet: 'bare feet',
      hair: 'short curly black hair',
      face: 'a laughing face with bright wide eyes',
    },
    rahmat: {
      who: 'a fruit seller from Kabul, about forty, very tall and broad',
      body: 'man',
      top: 'a loose dusty beige shirt down to the knees and a brown waistcoat',
      legs: 'wide beige trousers',
      feet: 'worn brown sandals',
      hair: 'black hair and a short black beard',
      face: 'kind tired eyes and a warm smile',
      extra: 'a loose white turban, a big brown cloth bag on the back',
    },
  },
};

/** They play in every uploaded book, so nothing about them says where or when they live. */
export const PLAIN: Record<Shape, Look> = {
  boy: {
    who: 'a boy of nine',
    body: 'child',
    top: 'a plain green shirt',
    legs: 'grey shorts',
    feet: 'brown sandals',
    hair: 'short combed dark brown hair',
    face: 'a friendly open face',
  },
  girl: {
    who: 'a girl of nine',
    body: 'child',
    top: 'a plain orange frock down to the knees',
    legs: 'dark red leggings',
    feet: 'brown sandals',
    hair: 'two black plaits',
    face: 'a friendly open face',
  },
  man: {
    who: 'a man of thirty-five',
    body: 'man',
    top: 'a plain maroon shirt with long sleeves',
    legs: 'dark grey trousers',
    feet: 'brown shoes',
    hair: 'short black hair',
    face: 'a calm open face',
  },
  woman: {
    who: 'a woman of thirty',
    body: 'woman',
    top: 'a plain violet dress with long sleeves',
    legs: 'a violet skirt down to the ankles',
    feet: 'brown shoes',
    hair: 'black hair in a low bun',
    face: 'a calm open face',
  },
  old_man: {
    who: 'a man of seventy-five with a bent back',
    body: 'man',
    top: 'a plain brown jacket over a cream shirt',
    legs: 'grey trousers',
    feet: 'black shoes',
    // Not with a white beard as well: that came out like someone real.
    hair: 'a bald head with a little white hair above the ears, and a thick white moustache',
    face: 'a kind face full of wrinkles, with a clean-shaven chin',
  },
  old_woman: {
    who: 'a woman of seventy-five with a bent back',
    body: 'woman',
    top: 'a plain dark green dress and a cream shawl',
    legs: 'a dark green skirt down to the ankles',
    feet: 'black shoes',
    hair: 'white hair in a bun',
    face: 'a kind face full of wrinkles',
  },
  animal: {
    who: 'furry animal on four legs, something between a dog and a fox',
    looks: 'brown fur with a cream belly, pointed ears and a bushy tail',
    stand: 'stands on all four legs with its head up',
    act: 'runs with all four legs stretched out',
    low: 'lies on its belly with its head on its front paws',
  },
  bird: {
    who: 'small round bird',
    looks: 'brown back and wings, a cream belly, a yellow beak and yellow feet',
    stand: 'stands on both feet with its wings closed',
    act: 'stands on its toes with both wings spread high',
    low: 'sits with its head bent down and its feathers puffed up',
  },
  being: {
    who: 'a small round friendly creature from a fairy tale',
    body: 'creature',
    top: 'thick moss green fur all over a round body',
    legs: 'short legs with moss green fur',
    feet: 'big brown bare feet',
    hair: 'a tuft of long dark green fur',
    face: 'a furry green face with big round eyes and a wide smile',
  },
};

export type Puppet = {
  /** Of the result, and what to type to draw only this one. */
  name: string;
  look: Look;
  /** Where the pictures go: this, and then -stand, -act or -low. */
  to: string;
};

export const EVERYONE: Puppet[] = [
  ...Object.entries(BOOKS).flatMap(([book, people]) =>
    Object.entries(people).map(([id, look]) => ({
      name: `${book}-${id}`,
      look,
      to: `stories/${book}/pictures/${id}`,
    })),
  ),
  ...Object.entries(PLAIN).map(([shape, look]) => ({
    name: `plain-${shape}`,
    look,
    to: `web/stage/puppets/${shape}`,
  })),
];
