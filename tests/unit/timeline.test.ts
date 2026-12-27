import { describe, expect, it } from 'vitest';
import sample from '../../shared/sample-telling.json';
import { SHAPES, type Stage } from '../../shared/story.ts';
import { ANSWER, TELLER, type Telling } from '../../shared/telling.ts';
import { pictureOf, withPictures } from '../../web/stage/files.ts';
import { moves } from '../../web/stage/motion.ts';
import { CARD, type Cue, level, type Timeline, timeline } from '../../web/stage/timeline.ts';

const stages = import.meta.glob<Stage>('../../stories/*/stage-*.json', { eager: true, import: 'default' });
const pictures = Object.keys(import.meta.glob('../../stories/*/pictures/*.webp'));
const files = Object.entries(stages);

const [bhai] = files
  .filter(([file]) => file.endsWith('bade-bhai-sahab/stage-1.json'))
  .map(([, stage]) => stage);
if (!bhai) throw new Error('Part 1 has no stage file');

/** `['study', 'he reads books']`: one sentence for each scene, `pace` seconds a word. */
function telling(lines: [scene: string, text: string][], pace = 0.5, secs = 0): Telling {
  const words: Telling['words'] = [];
  const told = lines.map(([scene, text]) => {
    const from = words.length;
    for (const w of text.split(' ')) {
      const s = 0.4 + words.length * pace;
      words.push({ w, s, e: s + pace * 0.9 });
    }
    return { from, to: words.length - 1, scene };
  });
  return {
    v: 1,
    id: 'test',
    story: 'bade-bhai-sahab',
    part: 1,
    lang: 'hi-IN',
    by: '',
    audio: { url: '', secs: Math.max(secs, words.at(-1)?.e ?? 0), voice: 'none' },
    words,
    lines: told,
  };
}

const nameOf = ({ scenes }: Timeline, { scene, actor }: Cue) => scenes[scene]?.actors[actor]?.picture;
const of = (plan: Timeline, picture: string) => plan.cues.filter((cue) => nameOf(plan, cue) === picture);
const kindOf = ({ move }: Cue) => moves[move].kind;
const endOf = ({ t, move }: Cue) => t + moves[move].ms / 1000;

describe('scenes', () => {
  it('follow the sentences, and none starts before its first word', () => {
    const plan = timeline(sample as Telling, bhai);
    expect(plan.scenes.map(({ id }) => id)).toEqual([
      ...['study', 'field', 'scolding', 'scolding', 'timetable', 'results', ANSWER],
    ]);
    expect(plan.scenes[0]?.t).toBe(0);
    const starts = sample.lines.map(({ from }) => sample.words[from]?.s);
    for (const { t } of plan.scenes.slice(1)) expect(starts).toContain(t);
    const [, field] = plan.scenes;
    expect(field?.t).toBe(starts[sample.lines.findIndex(({ scene }) => scene === 'field')]);
    for (const cue of plan.cues) expect(cue.t).toBeGreaterThanOrEqual(plan.scenes[cue.scene]?.t ?? 0);
    expect(plan.cues.map(({ t }) => t)).toEqual(plan.cues.map(({ t }) => t).sort((a, b) => a - b));
  });

  it('look different when the same place comes back, or goes on for long', () => {
    const back = timeline(
      telling([
        ['field', 'a b c d'],
        ['study', 'e f g h'],
        ['field', 'i j k l'],
      ]),
      bhai,
    );
    expect(back.scenes.map(({ mirror }) => mirror)).toEqual([false, false, true]);
    const long = Array.from(
      { length: 5 },
      () => ['field', 'one two three four five six seven eight'] as [string, string],
    );
    const takes = timeline(telling(long), bhai).scenes;
    expect(takes.map(({ mirror }) => mirror)).toEqual([false, true]);
  });

  it('go on when a name is not in the stage file', () => {
    const plan = timeline(
      telling([
        ['moon', 'a b'],
        ['study', 'c d'],
        ['moon', 'e f'],
        ['field', 'g h'],
      ]),
      bhai,
    );
    expect(plan.scenes.map(({ id }) => id)).toEqual(['study', 'field']);
  });

  it('never open on an empty stage', () => {
    const opening: [string, string] = [TELLER, 'ladies and gentlemen welcome to this big match'];
    const plan = timeline(telling([opening, ['study', 'a b']]), bhai);
    expect(plan.scenes.map(({ id }) => id)).toEqual(['study']);
    expect(plan.captions[0]?.size).toBe('big');
    const long = timeline(telling([opening, opening, opening, ['study', 'a b c d']]), bhai);
    expect(long.scenes.map(({ id, mirror }) => [id, mirror])).toEqual([
      ['study', false],
      ['study', true],
    ]);
    const thoughts = timeline(telling([opening, [ANSWER, 'cricket']]), bhai);
    expect(thoughts.scenes.map(({ id }) => id)).toEqual([Object.keys(bhai.scenes)[0], ANSWER]);
    expect(thoughts.captions.map(({ size }) => size)).toEqual(['big', 'big', 'plain']);
  });

  it('stay through a thought of the teller, also through a long one', () => {
    const short = timeline(
      telling([
        ['study', 'a b c d'],
        [TELLER, 'like my brother'],
        ['study', 'e f g'],
      ]),
      bhai,
    );
    expect(short.scenes.map(({ id }) => id)).toEqual(['study']);
    expect(short.captions.map(({ size }) => size)).toEqual(['plain', 'big', 'plain']);
    const long = timeline(
      telling([
        ['study', 'a b c d'],
        [TELLER, 'my own brother was just like him you know'],
      ]),
      bhai,
    );
    expect(long.scenes.map(({ id }) => id)).toEqual(['study']);
    expect(long.captions.at(-1)?.size).toBe('big');
  });
});

describe('a stage without pictures', () => {
  const drawn = (...names: string[]) => withPictures(bhai, (name) => names.includes(name));
  const told = telling([
    ['field', 'he ran out to play football'],
    ['scolding', 'where were you he asked'],
    [ANSWER, 'cricket of course'],
  ]);

  it('gives the scenes that nobody can be seen in to the words', () => {
    const plan = timeline(told, drawn('boy-run'));
    expect(plan.scenes.map(({ id }) => id)).toEqual(['field', 'scolding', ANSWER]);
    expect(plan.scenes[0]?.actors.map(({ picture }) => picture)).toEqual(['boy-run']);
    const sizeAt = (from: number) => plan.captions.find((caption) => caption.from >= from)?.size;
    expect(told.lines.map(({ from }) => sizeAt(from))).toEqual(['plain', 'alone', 'alone']);
    expect(plan.cues.every((cue) => nameOf(plan, cue) === 'boy-run')).toBe(true);
  });

  it('has no picture that is missing anywhere else', () => {
    expect(drawn()).toMatchObject({ answer: [], hint: '', art: {} });
    expect(drawn('football', 'boy-run')).toMatchObject({ hint: 'football', art: { 6: 'boy-run' } });
    expect(withPictures(bhai, () => true)).toEqual(bhai);
  });
});

it('finds a picture by its name, also in another story', () => {
  const boy = pictureOf('bade-bhai-sahab', 'boy');
  expect(boy).toContain('boy');
  expect(pictureOf('alice', 'bade-bhai-sahab/boy')).toBe(boy);
  expect(pictureOf('alice', 'boy')).toBe('');
  expect(pictureOf('bade-bhai-sahab', '')).toBe('');
});

describe('puppets', () => {
  it('come on when they are named, however it is spelled', () => {
    for (const word of ['फ़ुटबॉल', 'फुटबॉल,', 'Football!', 'गेंद']) {
      const told = telling([['field', `और फिर वो सीधा भाग गया ${word} लेकर`]]);
      const [ball] = of(timeline(told, bhai), 'football');
      const heard = told.words.find(({ w }) => w === word)?.s ?? 0;
      expect(ball?.t).toBeCloseTo(heard - 0.08, 1);
    }
  });

  it('come on by themselves when speech to text failed', () => {
    const scenes = Object.keys(bhai.scenes);
    const plan = timeline(
      telling(
        scenes.map((id) => [id, '']),
        10,
      ),
      bhai,
    );
    expect(plan.captions).toEqual([]);
    expect(plan.scenes.map(({ id }) => id)).toEqual(scenes);
    plan.scenes.forEach((_, i) => {
      const came = plan.cues.filter((cue) => cue.scene === i && kindOf(cue) === 'in');
      expect(came.length).toBeGreaterThanOrEqual(3);
    });
  });

  it('bring the card on in the answer, only when something was named', () => {
    const told = telling(
      [
        ['study', 'a b c'],
        [ANSWER, 'I read comics'],
      ],
      0.5,
      9,
    );
    expect(timeline(told, bhai).scenes.at(-1)?.actors).not.toContain(CARD);
    const named = timeline({ ...told, thing: { said: 'comics', state: 'drawing' } }, bhai);
    expect(named.scenes.at(-1)?.actors).toContain(CARD);
  });

  it('survive a telling with nothing in it', () => {
    expect(timeline(telling([]), bhai)).toMatchObject({ scenes: [], cues: [], captions: [] });
    const broken = { ...telling([['study', 'a']]), lines: [{ from: 4, to: 9, scene: 'study' }] };
    expect(timeline(broken, bhai).scenes).toEqual([]);
  });
});

describe('whoever the teller names', () => {
  const on = (scene: string, text: string, stage = bhai) =>
    timeline(telling([[scene, text]]), stage).scenes[0]?.actors.map(({ id, x }) => [id, x]) ?? [];
  const elder = ['elder', 72];

  it('comes on where the story has someone else', () => {
    const said = 'The elder one kind of creates a time table and follows it';
    expect(on('timetable', said)).toContainEqual(['elder', 2]);
    const plan = timeline(telling([['timetable', said]]), bhai);
    expect(of(plan, 'brother')[0]?.t).toBeCloseTo(0.4 + 0.5 - 0.08, 1);
    expect(on('timetable', 'He creates a time table').map(([id]) => id)).not.toContain('elder');
  });

  it('stands on the side with more room', () => {
    expect(on('field', 'there are two brothers')).toContainEqual(elder);
    expect(on('timetable', 'बड़े भाई ने टाइम टेबल बनाया')).toContainEqual(['elder', 2]);
  });

  it('is in the first scene when both brothers are named', () => {
    const boy = (text: string) => of(timeline(telling([['study', text]]), bhai), 'boy').length;
    expect([boy('एक पढ़ता था और छोटा खेलता था'), boy('वह हमेशा किताब पढ़ता था')].map(Boolean)).toEqual([
      true,
      false,
    ]);
  });

  it('takes the place of someone who was not named, when it is too full', () => {
    const [boy, big] = bhai.cast ?? [];
    if (!boy || !big) throw new Error('Nobody can be named');
    const third = { ...boy, id: 'teacher', on: ['teacher'] };
    const stage = { ...bhai, cast: [boy, big, third] };
    const people = (text: string) =>
      new Set(
        timeline(telling([['scolding', text]]), stage)
          .scenes[0]?.actors.filter(({ rod }) => rod)
          .map(({ id }) => id),
      );
    expect(people('the teacher shouted at the little one')).toEqual(new Set(['boy', 'teacher']));
    expect(people('the teacher and the elder and the little one')).toEqual(new Set(['elder', 'boy']));
  });

  it('comes on while the teller gives them names of their own', () => {
    const names = 'Anshul is the elder one and Abhinav is the younger one';
    const plan = timeline(
      telling([
        ['field', 'the younger one plays football'],
        [TELLER, 'so I have named the two characters'],
        [TELLER, names],
      ]),
      bhai,
    );
    expect(plan.scenes.map(({ id }) => id)).toEqual(['field']);
    expect(of(plan, 'brother').length).toBeGreaterThan(0);
    expect(on(TELLER, 'these are the two characters of the story').map(([id]) => id)).toEqual(
      expect.arrayContaining(['boy', 'elder']),
    );
  });
});

describe('captions', () => {
  it('show every word once, in pieces that fit', () => {
    const plan = timeline(sample as Telling, bhai);
    const shown = plan.captions.flatMap(({ from, to }) => sample.words.slice(from, to + 1).map(({ w }) => w));
    expect(shown).toEqual(sample.words.map(({ w }) => w));
    for (const { from, to } of plan.captions) {
      const text = sample.words.slice(from, to + 1).map(({ w }) => w);
      expect(text.join(' ').length).toBeLessThan(50);
    }
  });
});

it('reads loudness from one digit for every 0.1 s', () => {
  expect([0, 0.15, 0.2, 9].map((t) => level('095', t))).toEqual([0, 1, 5 / 9, 0]);
});

/** Puppets and things that worker/make/puppets.ts names. Until someone draws them, the words have the stage. */
const isShared = (name: string) =>
  name.startsWith('thing-') ||
  SHAPES.some((shape) => new RegExp(`^${shape}(_[bc])?-(stand|act|low)$`).test(name));

describe.each(files)('%s', (file, stage) => {
  const folder = file.slice(0, file.lastIndexOf('/'));
  /** A scene without anyone is for the words. */
  const scenes = Object.entries({ ...stage.scenes, [ANSWER]: stage.answer })
    .filter(([, actors]) => actors.length > 0)
    .map(([id]) => id);

  it('uses only pictures that are there, or that every book can share', () => {
    const cast = [...Object.values(stage.scenes).flat(), ...(stage.cast ?? []), ...stage.answer].map(
      ({ picture }) => picture,
    );
    for (const name of [...cast, stage.hint, ...Object.values(stage.art)].filter((name) => !isShared(name))) {
      const [own, other] = name.split('/');
      const path = other ? `../../stories/${own}/pictures/${other}.webp` : `${folder}/pictures/${name}.webp`;
      expect(pictures).toContain(path);
    }
  });

  it.each(scenes)('%s starts with someone on stage and never goes still or wild', (id) => {
    const secs = 12;
    const told = telling([[id, '']], 0.5, secs);
    const { cues, scenes } = timeline({ ...told, thing: { said: 'पतंग', state: 'word' } }, stage);
    expect(cues[0]?.t).toBe(0);

    const starts = [...cues.map(({ t }) => t), secs];
    starts.forEach((t, i) => {
      expect(t - (starts[i - 1] ?? 0)).toBeLessThanOrEqual(2.41);
    });

    for (const { t } of cues) {
      const moving = cues.filter((cue) => kindOf(cue) !== 'out' && cue.t <= t && endOf(cue) > t);
      expect(moving.length).toBeLessThanOrEqual(t < 1 ? 3 : 2);
    }

    const actors = scenes[0]?.actors ?? [];
    const on = new Map<string, number>();
    for (const cue of cues) {
      const who = actors[cue.actor]?.id ?? '';
      if (kindOf(cue) === 'in') {
        expect(on.has(who)).toBe(false);
        on.set(who, cue.actor);
      } else expect(on.get(who)).toBe(cue.actor);
      if (kindOf(cue) === 'out') on.delete(who);
    }
  });
});

describe('in another language', () => {
  const told = telling([
    ['study', 'वह हमेशा किताब लेकर बैठा रहता था'],
    [TELLER, 'सच में'],
    ['field', 'छोटा भाग जाता था'],
  ]);
  const english = telling([
    ['study', 'He was always sitting there with a book, day after day, from morning until late at night'],
    [TELLER, 'Really'],
    ['field', 'The little one ran away'],
  ]);

  it('the same puppets do the same things, under other words', () => {
    const [own, read] = [timeline(told, bhai), timeline(told, bhai, english)];
    expect({ ...read, captions: [] }).toEqual({ ...own, captions: [] });
    const text = read.captions.map(({ from, to }) => english.words.slice(from, to + 1).map(({ w }) => w));
    expect(text.flat()).toEqual(english.words.map(({ w }) => w));
    // Each piece fits on the plate, however long the sentence has become.
    for (const words of text) expect(words.join(' ').length).toBeLessThanOrEqual(44);
    expect(read.captions.at(-1)?.size).toBe('plain');
  });

  it('the plate keeps the words of a line that has no translation', () => {
    const { captions } = timeline(told, bhai, { words: told.words, lines: [] });
    expect(captions).toEqual(timeline(told, bhai).captions);
  });
});
