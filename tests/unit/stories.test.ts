import { describe, expect, it } from 'vitest';
import type { Both, Lang, Part, Stage, Story } from '../../shared/story.ts';
import { ANSWER, TELLER } from '../../shared/telling.ts';

const stories = import.meta.glob<Story>('../../stories/*/story.json', { eager: true, import: 'default' });
const parts = import.meta.glob<Part>('../../stories/*/part-*.json', { eager: true, import: 'default' });
const stages = import.meta.glob<Stage>('../../stories/*/stage-*.json', { eager: true, import: 'default' });
/** Only the names are used, so no picture is loaded. */
const pictures = import.meta.glob('../../stories/*/pictures/*');

const langs: Lang[] = ['hi', 'en'];
const at = (id: string, file: string) => `../../stories/${id}/${file}`;

function mustHave<T>(files: Record<string, T>, path: string): T {
  const file = files[path];
  if (!file) throw new Error(`${path} is missing`);
  return file;
}

const allFiles = Object.keys({ ...stories, ...parts, ...stages, ...pictures });
const ids = [...new Set(allFiles.map((path) => path.split('/')[3] ?? ''))];

const everyPart = ids.flatMap((id) => {
  const story = mustHave(stories, at(id, 'story.json'));
  return Array.from({ length: story.parts }, (_, i) => {
    const n = i + 1;
    return { id, n, tellable: story.tellable.includes(n), part: mustHave(parts, at(id, `part-${n}.json`)) };
  });
});

const MARKED = /\{([^{}|]+)\|([^{}|]+)\}/g;
const plain = (paragraph: string) => paragraph.replace(MARKED, '$1');

/** Everything a person reads in a part, in one language. */
const wordsOf = ({ credit, text, last, start, question }: Part, lang: Lang) =>
  [credit[lang], ...text[lang], last[lang], start[lang], question[lang]].join('\n');

const filled = (both: Both) => langs.every((lang) => both[lang].trim() !== '');

describe.each(ids)('%s', (id) => {
  const story = mustHave(stories, at(id, 'story.json'));

  it('says what it is, and has exactly the parts it promises', () => {
    expect(story.id).toBe(id);
    expect([story.title, story.author, story.original.label].every(filled)).toBe(true);
    expect(story.original.url).toMatch(/^https:\/\//);
    const promised = everyPart.filter((each) => each.id === id).map(({ n }) => n);
    expect(allFiles.filter((path) => path.startsWith(at(id, 'part-')))).toHaveLength(promised.length);
    expect(promised).toEqual(expect.arrayContaining(story.tellable));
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
    expect(named.filter((name) => !(at(id, `pictures/${name}.webp`) in pictures))).toEqual([]);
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
};

/** The scene with the most key words. When none fits, the scene before it goes on. */
function sceneByKeywords(said: string, scenes: Part['scenes'], before = ''): string {
  let best = { id: before, hits: 0 };
  for (const { id, keywords } of scenes) {
    const hits = keywords.filter((k) => new RegExp(`(?<![\\p{L}\\p{M}])${k}`, 'iu').test(said)).length;
    if (hits > best.hits) best = { id, hits };
  }
  return best.id;
}

describe.each(everyPart)('key words of $id part $n', ({ id, n, part }) => {
  it.each(langs)('find the scene of every paragraph (%s)', (lang) => {
    let scene = '';
    const found = [...part.text[lang].map(plain), part.last[lang]].map((paragraph) => {
      scene = sceneByKeywords(paragraph, part.scenes, scene);
      return scene;
    });
    expect(found.join(' ')).toBe(paragraphScenes[`${id} ${n}`]);
  });

  it.for(saidLoosely[`${id} ${n}`] ?? [])('understand “%s”', ([said, scene]) => {
    expect(sceneByKeywords(said, part.scenes)).toBe(scene);
  });
});
