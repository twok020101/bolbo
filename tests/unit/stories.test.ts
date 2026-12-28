import { describe, expect, it } from 'vitest';
import type { Book } from '../../shared/book.ts';
import type { Both, Lang, Part, Stage } from '../../shared/story.ts';
import { ANSWER, TELLER } from '../../shared/telling.ts';
import { sceneByKeywords } from '../../worker/make/keywords.ts';

/** What we retold, in Hindi and in English. Whole books are checked in books.test.ts. */
const books = import.meta.glob<Book>('../../stories/*/book.json', { eager: true, import: 'default' });
const parts = import.meta.glob<Part>('../../stories/*/part-*.json', { eager: true, import: 'default' });
const stages = import.meta.glob<Stage>('../../stories/*/stage-*.json', { eager: true, import: 'default' });
/** Only the names are used, so no picture is loaded. */
const pictures = import.meta.glob('../../stories/*/pictures/*');
/** Things that every book can use. */
const things = import.meta.glob('../../web/stage/puppets/thing-*.svg');

const langs: Lang[] = ['hi', 'en'];
const at = (id: string, file: string) => `../../stories/${id}/${file}`;

function mustHave<T>(files: Record<string, T>, path: string): T {
  const file = files[path];
  if (!file) throw new Error(`${path} is missing`);
  return file;
}

const allFiles = Object.keys({ ...parts, ...stages, ...pictures });
const ids = Object.values(books).flatMap(({ id, lang }) => (lang ? [] : id));

const everyPart = ids.flatMap((id) => {
  const { sections } = mustHave(books, at(id, 'book.json'));
  return sections.map(({ n, tellable }) => ({
    id,
    n,
    tellable,
    part: mustHave(parts, at(id, `part-${n}.json`)),
  }));
});

const MARKED = /\{([^{}|]+)\|([^{}|]+)\}/g;
const plain = (paragraph: string) => paragraph.replace(MARKED, '$1');

/** Everything a person reads in a part, in one language. */
const wordsOf = ({ credit, text, last, start, question }: Part, lang: Lang) =>
  [credit[lang], ...text[lang], last[lang], start[lang], question[lang]].join('\n');

const filled = (both: Both) => langs.every((lang) => both[lang].trim() !== '');

describe.each(ids)('%s', (id) => {
  const book = mustHave(books, at(id, 'book.json'));

  it('says what it is, and has exactly the parts it promises', () => {
    const { title, author, original, chapters, sections } = book;
    expect(book.id).toBe(id);
    expect([title, author, original?.label].every((both) => both && filled(both))).toBe(true);
    expect(original?.url).toMatch(/^https:\/\//);
    // Each part is a chapter with one section, so that all three have the same number.
    expect(sections.map(({ n }) => n)).toEqual(chapters.map((_, i) => i + 1));
    expect(allFiles.filter((path) => path.startsWith(at(id, 'part-')))).toHaveLength(sections.length);
  });
});

it('spells a Hindi word the same way everywhere, with or without its nuqta', () => {
  const spellings = new Map<string, Set<string>>();
  for (const { part } of everyPart) {
    for (const word of wordsOf(part, 'hi').match(/[\p{L}\p{M}]+/gu) ?? []) {
      const bare = word.replaceAll('\u093c', '');
      spellings.set(bare, (spellings.get(bare) ?? new Set()).add(word));
    }
  }
  expect([...spellings.values()].filter((ways) => ways.size > 1).map((ways) => [...ways])).toEqual([]);
});

describe.each(everyPart)('$id part $n', ({ id, n, tellable, part }) => {
  it('is complete in both languages', () => {
    expect([part.credit, part.last, part.start, part.question].every(filled)).toBe(true);
    expect(part.text.hi.length).toBeGreaterThan(0);
    expect(part.text.hi.length).toBe(part.text.en.length);
    expect(part.names.length).toBeGreaterThan(0);
    expect(part.names.length).toBeLessThanOrEqual(10);
  });

  it.each(langs)('is cleanly written (%s)', (lang) => {
    const words = wordsOf(part, lang);
    expect(words).toBe(words.normalize('NFC'));
    expect(words).not.toMatch(/["'–—]/);
    expect(words.match(/“/g)?.length).toBe(words.match(/”/g)?.length);
    expect(words.match(MARKED)?.length ?? 0).toBeLessThanOrEqual(4);
    expect(plain(words)).not.toMatch(/[{}|]/);
  });

  it('has scenes that can be told apart', () => {
    const names = part.scenes.map((scene) => scene.id);
    expect(names.length).toBeGreaterThan(0);
    expect(new Set(names).size).toBe(names.length);
    expect(names).not.toContain(TELLER);
    expect(names).not.toContain(ANSWER);
    for (const { when, keywords } of part.scenes) {
      expect(when).not.toBe('');
      expect(keywords.length).toBeGreaterThan(0);
      // A key word that begins with another would count the same word twice.
      const repeats = keywords.filter((k, i) => keywords.some((other, j) => i !== j && k.startsWith(other)));
      expect(repeats).toEqual([]);
    }
  });

  const stage = stages[at(id, `stage-${n}.json`)];
  if (!tellable || !stage) return;

  it('has puppets and pictures for every scene', () => {
    expect(Object.keys(stage.scenes).sort()).toEqual(part.scenes.map((scene) => scene.id).sort());
    const casts = [...Object.values(stage.scenes), stage.answer];
    expect(casts.filter((cast) => cast.length === 0)).toEqual([]);
    const named = [...casts.flat().map((actor) => actor.picture), stage.hint, ...Object.values(stage.art)];
    const isDrawn = (name: string) =>
      at(id, `pictures/${name}.webp`) in pictures || `../../web/stage/puppets/${name}.svg` in things;
    expect(named.filter((name) => !isDrawn(name))).toEqual([]);
  });
});

/** The right scene for each paragraph, the last line included. */
const paragraphScenes: Record<string, string> = {
  'bade-bhai-sahab 1': 'study study field scolding scolding timetable timetable scolding results results',
  'bade-bhai-sahab 2': 'passed passed proud proud again again again kites chase bump',
  'bade-bhai-sahab 3': 'caught caught caught older older soft soft soft cutkite run run run',
  'kabuliwala 1': 'window hiding bench elephant elephant elephant hiding arrest arrest',
  'kabuliwala 2': 'street street years wedding refused refused refused refused refused paper paper',
  'kabuliwala 3': 'handprint carried carried bride bride bride floor home home home',
};

/** How people might really say it, in the mix of Hindi and English that speech to text writes. */
const saidLoosely: Record<string, [said: string, scene: string][]> = {
  'bade-bhai-sahab 1': [
    ['bhaiya toh din bhar padhte rehte hain', 'study'],
    ['chhota bhai bahar bhaag jaata tha, football khelne', 'field'],
    ['wapas aate hi daant padti thi, kahan the tum', 'scolding'],
    ['फिर उसने एक प्लान बनाया, पूरा टाइम टेबल', 'timetable'],
    ['aur pehle hi din time table khatam', 'timetable'],
    ['फिर रिजल्ट आया और एक भाई फेल', 'results'],
  ],
  'bade-bhai-sahab 2': [
    ['toh bhaiya fail ho gaye aur chhota first aa gaya', 'passed'],
    ['bhaiya bole itna ghamand mat karo', 'proud'],
    ['agle saal phir se wahi, bhaiya phir fail', 'again'],
    ['दोनों रोने लगे', 'again'],
    ['phir usko patang ka shauk lag gaya, chhup ke udata tha', 'kites'],
    ['ek din woh kati patang ke peeche bhaga', 'chase'],
    ['और सीधा भैया से टकरा गया', 'bump'],
    ['and he ran straight into his brother', 'bump'],
  ],
  'bade-bhai-sahab 3': [
    ['bhaiya ne haath pakad liya, bola sharm nahi aati', 'caught'],
    ['main tumse paanch saal bada hoon, hamesha rahunga', 'older'],
    ['अम्मा और दादा को दुनिया का ज्यादा पता है', 'older'],
    ['phir dheere se bole, mujhe bhi patang pasand hai', 'soft'],
    ['he hugs him, both have tears', 'soft'],
    ['tabhi upar se ek kati patang guzri', 'cutkite'],
    ['bhaiya uchhle, dor pakdi aur hostel ki taraf bhaage', 'run'],
  ],
  'kabuliwala 1': [
    ['ek chhoti ladki thi mini, woh chup hi nahi hoti thi', 'window'],
    ['उसने खिड़की से आवाज़ लगाई, काबुलीवाला', 'window'],
    ['usko laga jhole mein bachche band hain toh darr ke chhup gayi', 'hiding'],
    ['phir dono dost ban gaye, woh usko badam aur kishmish deta tha', 'bench'],
    ['she asked what is in your bag and he said an elephant', 'elephant'],
    ['वो बोला मैं तो ससुर को मुक्का मारूँगा', 'elephant'],
    ['ek din police rahmat ko pakad ke le gayi', 'arrest'],
  ],
  'kabuliwala 2': [
    ['padosi ne shawl liya aur jhooth bol diya, toh ladai ho gayi', 'street'],
    ['रहमत कई साल जेल में रहा और सब उसे भूल गए', 'years'],
    ['phir mini ki shaadi ka din aaya', 'wedding'],
    ['her father said we are busy, come another day', 'refused'],
    ['woh angoor aur badam lekar wapas aaya', 'refused'],
    ['फिर उसने जेब से एक मैला काग़ज़ निकाला', 'paper'],
  ],
  'kabuliwala 3': [
    ['us kagaz pe ek chhote haath ki chhaap thi', 'handprint'],
    ['बरसों से वो उसे सीने से लगाकर रखता था', 'carried'],
    ['mini laal saree mein dulhan ban ke aayi aur sharma gayi', 'bride'],
    ['रहमत साँस लेकर ज़मीन पर बैठ गया', 'floor'],
    ['mini ke papa ne usko paise diye, ghar jao apni beti ke paas', 'home'],
    ['no lights and no band, but the wedding was brighter', 'home'],
  ],
};

describe.each(everyPart)('key words of $id part $n', ({ id, n, part }) => {
  it.each(langs)('find the scene of every paragraph (%s)', (lang) => {
    let scene = '';
    const found = [...part.text[lang].map(plain), part.last[lang]].map((paragraph) => {
      scene = sceneByKeywords(paragraph, part.scenes) ?? scene;
      return scene;
    });
    expect(found.join(' ')).toBe(paragraphScenes[`${id} ${n}`]);
  });

  it.for(saidLoosely[`${id} ${n}`] ?? [])('understand “%s”', ([said, scene]) => {
    expect(sceneByKeywords(said, part.scenes)).toBe(scene);
  });
});
