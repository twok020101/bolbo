import type { Both } from './story.ts';

/** Raise the version whenever these words change. Each telling keeps the version its teller agreed to. */
export const CONSENT = 2;
/** Since this version they know that others can read their words in another language. */
export const TRANSLATED_SINCE = 2;

export const consentWords: Both = {
  hi: 'मेरी उम्र 18 साल या उससे ज़्यादा है। मेरी आवाज़ को शब्दों और वीडियो में बदलने के लिए Sarvam AI को भेजा जाएगा। मेरे शब्द दूसरी भाषाओं में भी दिखेंगे।',
  en: 'I’m 18 or older. My voice will be sent to Sarvam AI to turn it into words and a video. My words will also appear in other languages.',
};
