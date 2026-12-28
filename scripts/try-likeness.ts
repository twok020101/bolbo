// Lets the real Sarvam speak other languages in a voice like someone's, the way a reel does it. The someone is a Sarvam
// voice that reads lines of ours, so nobody's own voice is needed. About Rs 15. Needs ffmpeg, or a Mac.
//   node --env-file=.env scripts/try-likeness.ts <folder> [speaker …]
// Then listen to <folder>/<speaker>.mp3 and to the same voice in other languages beside it. likeness.md says how high each
// voice is, how long it speaks, and what Saaras hears.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SAMPLE } from '../shared/limits.ts';
import { sayRight } from '../worker/make/say-right.ts';
import { cutMp3, secondsOfSound } from '../worker/mp3.ts';
import { readAloud, timeFor, transcribe } from '../worker/paid/sarvam.ts';
import { Refused } from '../worker/refused.ts';
import { keyOf } from './looks.ts';
import { patiently } from './patiently.ts';
import { pitchOf, samplesOf } from './sound.ts';

const [folder = '', ...only] = process.argv.slice(2);
if (!folder) throw new Error('Name a folder for the sound.');
mkdirSync(folder, { recursive: true });
/** A woman and a man, so that two copies can be told apart. */
const speakers = only.length ? only : ['roopa_hi_companion', 'ratan_hi_latenight'];

/** What a teller could say about the first section of our first story. */
const TOLD =
  'तो सुनिए, दो भाई थे। बड़ा वाला दिन भर किताब लेकर बैठा रहता था, और छोटे का मन पढ़ाई में लगता ही नहीं था। मौक़ा मिलते ही वह मैदान में भाग जाता, कभी पतंग, कभी कंकड़। और लौटकर आता, तो भाई साहब दरवाज़े पर खड़े मिलते।';
const LINES = {
  'en-IN':
    'There were two brothers. The older one sat with his books all day, and the younger one ran out to play.',
  'ta-IN': 'இரண்டு சகோதரர்கள் இருந்தார்கள். மூத்தவர் நாள் முழுவதும் புத்தகத்தோடு உட்கார்ந்திருந்தார், இளையவன் விளையாட ஓடினான்.',
  'bn-IN': 'দুই ভাই ছিল। বড় ভাই সারাদিন বই নিয়ে বসে থাকত, আর ছোট ভাই খেলতে ছুটে যেত।',
  'mr-IN': 'दोन भाऊ होते. मोठा भाऊ दिवसभर पुस्तक घेऊन बसायचा, आणि धाकटा खेळायला पळून जायचा.',
};
/** The time until the next line, in seconds. The last is too short on purpose. */
const TIMES = [12, 8, SAMPLE.least];

const ticket = () => ({ key: keyOf('SARVAM_API_KEY'), fetch, signal: AbortSignal.timeout(60_000) });

const report: string[] = [];
const note = (line: string) => {
  report.push(line);
  console.log(line);
  writeFileSync(join(folder, 'likeness.md'), report.join('\n'));
};
function keep(name: string, mp3: ArrayBuffer): string {
  const file = join(folder, `${name}.mp3`);
  writeFileSync(file, new Uint8Array(mp3));
  return `${secondsOfSound(mp3).toFixed(1)} s, ${Math.round(pitchOf(samplesOf(file)))} Hz`;
}

for (const speaker of speakers) {
  const told = await patiently(() => readAloud(ticket(), TOLD, 'hi-IN', { speaker }));
  note(`\n## ${speaker}: ${keep(speaker, told)}`);
  for (const [language, text] of Object.entries(LINES))
    for (const time of TIMES) {
      const most = timeFor(text, time);
      const sample = cutMp3(new Uint8Array(told), 0, Math.min(SAMPLE.most, most));
      if (!sample) throw new Error('The sample is not an MP3.');
      const start = Date.now();
      let copies = 0;
      const counted = {
        ...ticket(),
        fetch: (url: string, init: RequestInit) => {
          if (url.endsWith('/voices/clone')) copies++;
          return fetch(url, init);
        },
      };
      try {
        const mp3 = await patiently(() =>
          sayRight(counted, sample, { text, language, most }, start + 30_000),
        );
        const ms = Date.now() - start;
        const heard = await patiently(() => transcribe(ticket(), mp3, 'verbatim', []));
        note(
          `- ${language}, ${time} s, so ${most.toFixed(1)} at most: ${keep(`${speaker}-${language}-${time}`, mp3)}, copy ${copies}, made in ${ms} ms`,
        );
        note(`  - said: ${text}\n  - heard: ${heard.map((word) => word.text).join(' ')}`);
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        note(`- ${language}, ${time} s: refused, ${error.message}`);
      }
    }
}
