import type { Language } from './languages.ts';

/**
 * Who talks in the books of our shelf, and with which of Sarvam's voices. `Block.who` has these names. Nobody here:
 * whoever tells the story, such as Watson, because the narrator is their voice. Someone in the book's `guests.json` has
 * the same voices there.
 */

export type Part = {
  is: 'woman' | 'man';
  /** Without it, nobody needs to read who they are. */
  hindi?: string;
  /** Someone with no voice of their own in a language has the one that every woman, or man, has there. */
  voices?: Partial<Record<Language, string>>;
};
export type Cast = Record<string, Part>;

const OTHERS: Cast = { 'a woman': { is: 'woman' }, 'a man': { is: 'man' } };

const BROTHERS: Cast = {
  'Elder brother': {
    is: 'man',
    hindi: 'भाई साहब',
    voices: { hi: 'aditya_hi_conversational', en: 'aditya_hi_conversational' },
  },
};

export const CASTS: Record<string, Cast> = {
  alice: {
    Alice: { is: 'woman', hindi: 'एलिस', voices: { en: 'nupur_en_kids', hi: 'chhavi_hi_kids' } },
    'White Rabbit': {
      is: 'man',
      hindi: 'सफ़ेद ख़रगोश',
      voices: { en: 'ojas_en_social', hi: 'kunal_hi_kids' },
    },
    Mouse: { is: 'man', hindi: 'चूहा', voices: { en: 'kalpit_en_edtech', hi: 'vaibhav_hi_social' } },
    Dodo: { is: 'man', hindi: 'डोडो', voices: { en: 'sarang_en_narration', hi: 'mahesh_hi_documentary' } },
    Caterpillar: { is: 'man', hindi: 'इल्ली', voices: { en: 'rustom_en_suspense', hi: 'mukul_hi_suspense' } },
    Pigeon: { is: 'woman', hindi: 'कबूतरी', voices: { en: 'payal_en_edtech', hi: 'sarika_hi_conversation' } },
    Duchess: { is: 'woman', hindi: 'डचेस', voices: { en: 'zarina_en_conversation', hi: 'suhani_hi_social' } },
    'Cheshire Cat': {
      is: 'man',
      hindi: 'चेशायर बिल्ला',
      voices: { en: 'varun_en_suspense', hi: 'chirag_hi_social' },
    },
    Hatter: { is: 'man', hindi: 'हैटर', voices: { en: 'sunny_en_social', hi: 'sunny_hi_reels' } },
    'March Hare': {
      is: 'man',
      hindi: 'मार्च ख़रगोश',
      voices: { en: 'deven_en_conversation', hi: 'rehan_hi_social' },
    },
    Dormouse: { is: 'man', hindi: 'डॉरमाउस', voices: { en: 'dev_en_recovery', hi: 'ratan_hi_latenight' } },
    Queen: { is: 'woman', hindi: 'रानी', voices: { en: 'simran_en_ads', hi: 'ishita_hi_ads' } },
    King: { is: 'man', hindi: 'राजा', voices: { en: 'girish_en_documentary', hi: 'anand_hi_documentary' } },
    Gryphon: { is: 'man', hindi: 'ग्रिफ़न', voices: { en: 'ashwin_en_sports', hi: 'ratan_hi_sports' } },
    'Mock Turtle': {
      is: 'man',
      hindi: 'नक़ली कछुआ',
      voices: { en: 'rohan_en_recovery', hi: 'shubh_hi_recovery' },
    },
    ...OTHERS,
  },
  'sherlock-holmes': {
    'Sherlock Holmes': {
      is: 'man',
      hindi: 'शरलॉक होम्स',
      voices: { en: 'rustom_en_suspense', hi: 'mukul_hi_suspense' },
    },
    Lestrade: { is: 'man', hindi: 'लेस्ट्रेड', voices: { en: 'kalpit_en_edtech', hi: 'anand_hi_documentary' } },
    'King of Bohemia': {
      is: 'man',
      hindi: 'बोहेमिया के राजा',
      voices: { en: 'girish_en_documentary', hi: 'mahesh_hi_documentary' },
    },
    'Irene Adler': {
      is: 'woman',
      hindi: 'आइरीन एडलर',
      voices: { en: 'sophia_en_conversational', hi: 'suhani_hi_social' },
    },
    ...OTHERS,
  },
  'time-machine': {
    'Time Traveller': {
      is: 'man',
      hindi: 'समय यात्री',
      voices: { en: 'girish_en_documentary', hi: 'mahesh_hi_documentary' },
    },
    'Medical Man': {
      is: 'man',
      hindi: 'डॉक्टर',
      voices: { en: 'sarang_en_narration', hi: 'anand_hi_documentary' },
    },
    Psychologist: {
      is: 'man',
      hindi: 'मनोवैज्ञानिक',
      voices: { en: 'rustom_en_suspense', hi: 'mukul_hi_suspense' },
    },
    Filby: { is: 'man', hindi: 'फ़िल्बी', voices: { en: 'sunny_en_social', hi: 'vaibhav_hi_social' } },
    Editor: { is: 'man', hindi: 'संपादक', voices: { en: 'kalpit_en_edtech', hi: 'sunny_hi_reels' } },
    Journalist: {
      is: 'man',
      hindi: 'पत्रकार',
      voices: { en: 'ojas_en_social', hi: 'mohit_hi_conversational' },
    },
    'Provincial Mayor': {
      is: 'man',
      hindi: 'मेयर',
      voices: { en: 'deven_en_conversation', hi: 'ashok_hi_character' },
    },
    ...OTHERS,
  },
  'shatranj-ke-khiladi': {
    Mirza: { is: 'man', hindi: 'मिर्जा', voices: { hi: 'ashok_hi_character', en: 'ashok_hi_character' } },
    Meer: { is: 'man', hindi: 'मीर', voices: { hi: 'advait_hi_character', en: 'advait_hi_character' } },
    Begum: {
      is: 'woman',
      hindi: 'बेगम',
      voices: { hi: 'shilpa_hi_narration', en: 'shilpa_hi_narration' },
    },
    'Meer’s wife': {
      is: 'woman',
      hindi: 'मीर की बेगम',
      voices: { hi: 'suhani_hi_social', en: 'zarina_en_conversation' },
    },
    Rider: { is: 'man', hindi: 'सवार', voices: { hi: 'mukul_hi_suspense', en: 'deven_en_conversation' } },
    Servant: { is: 'man', hindi: 'नौकर', voices: { hi: 'mohit_hi_conversational', en: 'ojas_en_social' } },
    ...OTHERS,
  },
  'bade-bhai-sahab-original': BROTHERS,
};

/** Who talks, for the page. Only the books of our shelf know. */
export function nameOf(book: string, who: string | undefined, isHindi: boolean): string | undefined {
  const hindi = who && CASTS[book]?.[who]?.hindi;
  return hindi && (isHindi ? hindi : who);
}
