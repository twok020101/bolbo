import { describe, expect, it } from 'vitest';
import { type Chapter, sentencesOf } from '../../shared/book.ts';
import { CASTS, nameOf } from '../../shared/casts.ts';
import { LANGUAGES, type Language } from '../../shared/languages.ts';
import { chapterOfPart } from '../../shared/retold.ts';
import { speechIn } from '../../shared/speech.ts';
import type { Guest, Part } from '../../shared/story.ts';
import { voiceFor } from '../../worker/make/narrator.ts';

const speech = (...sentences: string[]) =>
  speechIn(sentences).map(([from, to]) => sentences.join('').slice(from, to));

describe('where someone talks', () => {
  it('is between quotation marks, also when it goes on in the next paragraph', () => {
    expect(speech('“Oh dear! ', 'I’m late,” it said, “very late.” ', 'It ran.')).toEqual([
      '“Oh dear! I’m late,”',
      '“very late.”',
    ]);
    expect(speech('He began: “It was dark. ', 'I waited.')).toEqual(['“It was dark. I waited.']);
    // As 105B sometimes writes them.
    expect(speech('"ஐயோ!" என்றாள்.')).toEqual(['"ஐயோ!"']);
  });

  it('is after a dash in an old Hindi print, one sentence at a time', () => {
    expect(speech('मीर—अरे, जाइए। ', 'सुन आइए।')).toEqual(['अरे, जाइए। ', 'सुन आइए।']);
    expect(speech('दर्द होने लगा। ', 'लौंडी से कहा-जाकर बुला ला। ', 'जल्दी कर।')).toEqual([
      'जाकर बुला ला। ',
      'जल्दी कर।',
    ]);
    expect(speech("सवाल होता-'कहाँ थे?' ", 'हमेशा यही।')).toEqual(["'कहाँ थे?'"]);
    expect(speech('वह खेल-कूद में लगा रहा। ', 'धीरे-धीरे शाम हुई।')).toEqual([]);
  });

  it('is nowhere else', () => {
    expect(speech("It wasn't the cat of Alice's sister—or was it?")).toEqual([]);
  });
});

describe('who talks in our books', () => {
  const chapters = Object.entries(
    import.meta.glob<Chapter>('../../stories/*/chapter-*.json', { eager: true }),
  );

  it('is known for every piece of speech of a paragraph, and has a part', () => {
    const wrong = chapters.flatMap(([path, { blocks }]) => {
      const book = path.split('/')[3] ?? '';
      return blocks.flatMap((block, i) =>
        block.who &&
        (block.who.length !== speechIn(sentencesOf(block)).length ||
          block.who.some((who) => who && !CASTS[book]?.[who]))
          ? `${path} ${i}`
          : [],
      );
    });
    expect(chapters.length).toBeGreaterThan(20);
    expect(wrong).toEqual([]);
  });

  it('is known too in what we retold, in both languages', () => {
    const parts = import.meta.glob<Part>('../../stories/*/part-*.json', { eager: true });
    const untold = Object.entries(parts).flatMap(([path, part]) =>
      (['hi', 'en'] as const).flatMap((lang) =>
        chapterOfPart(part, {}, lang).blocks.flatMap((block, i) => {
          const speech = speechIn(sentencesOf(block));
          const isKnown =
            block.who?.length === speech.length &&
            block.who.every((who) => CASTS[path.split('/')[3] ?? '']?.[who]);
          return speech.length > 0 && !isKnown ? `${path} ${lang} ${i}` : [];
        }),
      ),
    );
    // What the little brother only thinks, and a joke that is told about a word.
    expect(untold).toEqual([
      '../../stories/bade-bhai-sahab/part-2.json hi 1',
      '../../stories/bade-bhai-sahab/part-2.json en 1',
      '../../stories/kabuliwala/part-1.json hi 5',
      '../../stories/kabuliwala/part-1.json en 5',
    ]);
  });

  it('is heard: in the own language of a book nobody shares a voice with its narrator', () => {
    for (const [book, cast] of Object.entries(CASTS))
      for (const lang of ['en', 'hi'] as const)
        for (const who of Object.keys(cast)) expect(voiceFor(book, lang, who)).not.toBe(voiceFor(book, lang));
  });

  it('has a voice in every language, which speaks that language', () => {
    for (const lang of Object.keys(LANGUAGES) as Language[]) {
      const code = lang === 'od' ? 'or' : lang;
      for (const who of [undefined, 'Alice', 'Hatter', 'a man', 'Nobody'])
        expect(voiceFor('alice', lang, who)).toContain(`_${code}_`);
      expect(voiceFor('alice', lang, 'a man')).not.toBe(voiceFor('alice', lang));
    }
  });

  it('sounds the same to whoever talks with them', () => {
    const guests = Object.entries(
      import.meta.glob<Guest[]>('../../stories/*/guests.json', { eager: true, import: 'default' }),
    ).flatMap(([path, all]) => {
      const book = path.split('/')[3] ?? '';
      // The longest first: there is a prince in "princess".
      const cast = Object.keys(CASTS[book] ?? {}).toSorted((a, b) => b.length - a.length);
      return all.flatMap(({ name, voice }) => {
        const who = cast.find((known) => name.en.toLowerCase().includes(known.toLowerCase()));
        return who ? [{ book, who, voice }] : [];
      });
    });
    expect(guests.map(({ who }) => who)).toEqual(
      expect.arrayContaining(['Alice', 'White Rabbit', 'Meer', 'Begum', 'Sherlock Holmes']),
    );
    for (const { book, who, voice } of guests)
      expect({ who, hi: voiceFor(book, 'hi', who), en: voiceFor(book, 'en', who) }).toEqual({
        who,
        ...voice,
      });
  });

  it('is on the page by name, in Hindi or in English', () => {
    expect(nameOf('alice', 'Hatter', false)).toBe('Hatter');
    expect(nameOf('alice', 'Hatter', true)).toBe('हैटर');
    for (const who of [undefined, 'a man']) expect(nameOf('alice', who, true)).toBeUndefined();
    expect(nameOf('u_1', 'Hatter', true)).toBeUndefined();
  });
});
