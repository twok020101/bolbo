import { SAMPLE } from './limits.ts';
import type { Both } from './story.ts';
import type { Telling } from './telling.ts';

/** Raise the version whenever these words change. Each telling keeps the version its teller agreed to. */
export const CONSENT = 2;
/** Since this version they know that others can read their words in another language. */
export const TRANSLATED_SINCE = 2;

export const consentWords: Both = {
  hi: 'मेरी उम्र 18 साल या उससे ज़्यादा है। मेरी आवाज़ को शब्दों और वीडियो में बदलने के लिए Sarvam AI को भेजा जाएगा। मेरे शब्द दूसरी भाषाओं में भी दिखेंगे।',
  en: 'I’m 18 or older. My voice will be sent to Sarvam AI to turn it into words and a video. My words will also appear in other languages.',
};

/** The same for a voice like the teller's. It is asked for each telling, and never together with anything else. */
export const LIKENESS = 1;
export const likenessWords: Both = {
  hi: 'यह वीडियो दूसरी भाषाओं में भी आपकी जैसी आवाज़ में बोल सकता है। Sarvam AI वह आवाज़ इसी रिकॉर्डिंग से बनाएगा।',
  en: 'This video can speak other languages in a voice like yours. Sarvam AI makes that voice from this recording.',
};

/** Their own voice, and enough of it to sound like them. */
export const hasOwnVoice = ({ audio, words }: Pick<Telling, 'audio' | 'words'>): boolean =>
  audio.voice === 'own' && (words.at(-1)?.e ?? 0) - (words[0]?.s ?? 0) >= SAMPLE.least;
