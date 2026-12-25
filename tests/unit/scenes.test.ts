import { describe, expect, it } from 'vitest';
import type { SceneWords } from '../../shared/story.ts';
import type { Line, Word } from '../../shared/telling.ts';
import part from '../../stories/bade-bhai-sahab/part-1.json';
import { linesByKeywords } from '../../worker/make/keywords.ts';
import { splitSentences, spread } from '../../worker/make/sentences.ts';
import { watchable, withoutWords } from '../../worker/make/watchable.ts';

/** Words of 0.35 s each. A number in brackets is a pause in seconds. */
function speech(text: string): Word[] {
  let at = 0;
  const words: Word[] = [];
  for (const w of text.split(' ')) {
    const pause = /^\((.+)\)$/.exec(w)?.[1];
    if (!pause) words.push({ w, s: at, e: at + 0.35 });
    at += pause ? Number(pause) : 0.35;
  }
  return words;
}

const scenes = part.scenes.map(({ id }) => id);
const texts = (words: Word[]) => splitSentences(words).map(({ text }) => text);

describe('splitting speech into sentences', () => {
  it('ends them at full stops in both scripts', () => {
    const words = speech('बड़ा भाई हमेशा पढ़ता रहता था। छोटा wala field में भाग जाता. कहाँ थे? Phir डाँट पड़ी।');
    expect(texts(words)).toEqual([
      'बड़ा भाई हमेशा पढ़ता रहता था।',
      'छोटा wala field में भाग जाता.',
      'कहाँ थे?',
      'Phir डाँट पड़ी।',
    ]);
  });

  it('ends them at a pause when there is no full stop', () => {
    const words = speech('bada bhai padhta rehta hai (1.1) chhota (0.3) khelne bhaag jaata hai');
    expect(texts(words)).toEqual(['bada bhai padhta rehta hai', 'chhota khelne bhaag jaata hai']);
  });

  it('splits a long run at a comma or a breath near the middle', () => {
    const comma =
      'toh bhai sahab hamesha kitaab lekar baithe rehte the, aur main mauka milte hi maidan mein football khelne';
    expect(texts(speech(comma))[0]).toBe('toh bhai sahab hamesha kitaab lekar baithe rehte the,');
    const breath =
      'toh bhai sahab hamesha kitaab lekar baithe rehte the aur (0.5) main mauka milte hi maidan mein football khelne';
    expect(texts(speech(breath))[0]).toBe('toh bhai sahab hamesha kitaab lekar baithe rehte the aur');
  });

  it('splits what Saaras wrote as one sentence where the next thing happens', () => {
    expect(
      texts(speech('बड़ा वाला हमेशा किताब लेकर बैठा रहता था और छोटा मौका मिलते ही मैदान में भाग जाता था।')),
    ).toEqual(['बड़ा वाला हमेशा किताब लेकर बैठा रहता था', 'और छोटा मौका मिलते ही मैदान में भाग जाता था।']);
    expect(texts(speech('छोटा सिर झुकाकर सब सुन लेता था और अगले दिन फिर वही मैदान, फिर वही पतंग।'))).toEqual([
      'छोटा सिर झुकाकर सब सुन लेता था',
      'और अगले दिन फिर वही मैदान,',
      'फिर वही पतंग।',
    ]);
  });

  it('keeps every sentence of a breathless telling short', () => {
    const words = spread('और फिर वो भागा '.repeat(20), 0, 40);
    const sentences = splitSentences(words);
    expect(Math.max(...sentences.map(({ from, to }) => to - from + 1))).toBeLessThanOrEqual(10);
    expect(sentences.at(-1)?.to).toBe(words.length - 1);
    expect(sentences.every(({ from }, i) => from === (sentences[i - 1]?.to ?? -1) + 1)).toBe(true);
  });
});

describe('scenes by key words', () => {
  const found = (text: string, choices: SceneWords[] = part.scenes) =>
    linesByKeywords(speech(text), choices).map(({ scene }) => scene);

  it('finds them in Hindi, English and Hindi in Latin letters', () => {
    expect(
      found('वो हमेशा किताब पढ़ता था। Chhota maidan mein football khelta tha. Then he made a timetable.'),
    ).toEqual(['study', 'field', 'timetable']);
  });

  it('stays in the scene when a sentence has none', () => {
    expect(found('अच्छा सुनो। उसने टाइम-टेबिल बनाया। बड़ा सुंदर वाला।')).toEqual([
      'timetable',
      'timetable',
      'timetable',
    ]);
  });

  it('matches a letter that can be written in two ways', () => {
    const composed = 'फ\u093cेल';
    const single = '\u095eेल';
    expect(found(`एक ${single} हो गया।`, [{ id: 'results', when: '', keywords: [composed] }])).toEqual([
      'results',
    ]);
  });
});

describe('a video that is good to watch', () => {
  /** One line for each `[scene, seconds]`, with one word a second. */
  function told(...parts: [scene: string, secs: number][]) {
    const words: Word[] = [];
    const lines: Line[] = [];
    for (const [scene, secs] of parts) {
      const from = words.length;
      const start = words.at(-1)?.e ?? 0;
      for (let i = 0; i < secs; i++) words.push({ w: 'शब्द', s: start + i, e: start + Math.min(i + 1, secs) });
      lines.push({ from, to: words.length - 1, scene });
    }
    const end = words.at(-1)?.e ?? 0;
    return watchable(lines, words, scenes, end).map((line, i, all) => {
      const next = all[i + 1];
      const until = next ? (words[next.from]?.s ?? 0) : end;
      return [line.scene, until - (words[line.from]?.s ?? 0)];
    });
  }

  it('joins sentences of the same scene and leaves a good telling alone', () => {
    expect(told(['study', 4], ['study', 3], ['field', 5], ['teller', 3], ['results', 4])).toEqual([
      ['study', 7],
      ['field', 5],
      ['teller', 3],
      ['results', 4],
    ]);
  });

  it('gives a scene that is too short to its shorter neighbour', () => {
    expect(told(['study', 8], ['scolding', 1.5], ['field', 4])).toEqual([
      ['study', 8],
      ['field', 5.5],
    ]);
  });

  it('does not flicker between two scenes', () => {
    const flicker = told(
      ['study', 4],
      ['field', 3],
      ['study', 3],
      ['field', 3],
      ['study', 3],
      ['results', 4],
    );
    expect(flicker).toEqual([
      ['study', 16],
      ['results', 4],
    ]);
  });

  it('opens on a scene that stays for a while', () => {
    expect(told(['field', 3], ['study', 3], ['field', 5], ['scolding', 6])).toEqual([
      ['study', 6],
      ['field', 5],
      ['scolding', 6],
    ]);
    expect(told(['field', 3], ['scolding', 3])).toEqual([
      ['field', 3],
      ['scolding', 3],
    ]);
  });

  it('follows the story when every sentence got the same scene, or none did', () => {
    const inOrder = [
      ['study', 5],
      ['field', 5],
      ['scolding', 5],
      ['timetable', 5],
      ['results', 5],
    ];
    const sentences = (scene: string): [string, number][] => Array.from({ length: 5 }, () => [scene, 5]);
    expect(told(...sentences('study'))).toEqual(inOrder);
    expect(told(...sentences('teller'))).toEqual(inOrder);
  });

  it('keeps the one scene of a very short telling', () => {
    expect(told(['field', 3], ['field', 3])).toEqual([['field', 6]]);
  });

  it('spreads the scenes over a voice that nobody understood', () => {
    const { words, lines } = withoutWords(scenes, 40);
    expect(lines.map(({ scene }) => scene)).toEqual(scenes);
    expect(words.map(({ w, s, e }) => [w, s, e])).toEqual([
      ['', 0, 8],
      ['', 8, 16],
      ['', 16, 24],
      ['', 24, 32],
      ['', 32, 40],
    ]);
    expect(withoutWords(scenes, 3).lines).toHaveLength(1);
  });
});
