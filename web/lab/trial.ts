/** Made-up films for the stage's test page: one scene at a time, and a family. No real person said any of this. */

import type { Stage } from '../../shared/story.ts';
import { ANSWER, type Film, type Telling, type Word } from '../../shared/telling.ts';
import { silence } from '../stage/silence.ts';

const WORD = 0.42;

const say = (words: string[], from = 0.3): Word[] =>
  words.map((w, i) => ({ w, s: from + i * WORD, e: from + (i + 1) * WORD - 0.05 }));

/** Without a file, a telling plays on captions alone. */
const trial = (
  telling: Omit<Telling, 'v' | 'id' | 'story' | 'lang' | 'audio'>,
  secs: number,
  url = '',
): Telling => ({
  v: 1,
  id: 'trial',
  story: 'bade-bhai-sahab',
  lang: 'hi-IN',
  audio: { url, secs, voice: url ? 'bolbo' : 'none' },
  ...telling,
});

/** One scene, in which its first trigger words are said one after another. Without `spoken`, as if speech to text had failed. */
export function sceneFilm(stage: Stage, part: number, scene: string, spoken: boolean, secs = 10): Film {
  const actors = scene === ANSWER ? stage.answer : (stage.scenes[scene] ?? []);
  const stems = actors.flatMap(({ on, acts = [] }) => [on?.[0], ...acts.map((act) => act.on?.[0])]);
  const triggers = new Set(['देखो', ...stems.filter((stem) => stem !== undefined)]);
  const words = spoken ? [...triggers].flatMap((stem) => ['और', 'फिर', `${stem},`]).slice(0, 22) : [''];
  const thing: Telling['thing'] = scene === ANSWER ? { said: 'पतंग', state: 'drawing' } : undefined;
  const url = URL.createObjectURL(silence(secs));
  const lines = [{ from: 0, to: words.length - 1, scene }];
  return [trial({ part, by: '', words: say(words), lines, thing }, secs, url)];
}

/** The sample telling, and what a made-up family says to the same question. */
export function familyFilm(teller: Telling): Film {
  const answers = [
    { by: 'पापा', said: 'क्रिकेट', line: 'क्रिकेट, और क्या!' },
    { by: 'माँ', said: 'गुलाब जामुन', line: 'गुलाब जामुन, वो भी छुपकर!' },
    { by: 'दीदी', said: 'रेडियो', line: 'रेडियो, रात के गाने सुनने के लिए' },
  ];
  return [
    teller,
    ...answers.map(({ by, said, line }) => {
      const words = line.split(' ');
      return trial(
        {
          part: teller.part,
          by,
          words: say(words, 0.9),
          lines: [{ from: 0, to: words.length - 1, scene: ANSWER }],
          answerAt: 0,
          thing: { said, state: 'drawing' },
        },
        words.length * WORD + 4.9,
      );
    }),
  ];
}
