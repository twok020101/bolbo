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
  'jungle-book': {
    'Father Wolf': {
      is: 'man',
      hindi: 'पिता भेड़िया',
      voices: { en: 'girish_en_documentary', hi: 'mahesh_hi_documentary' },
    },
    'Mother Wolf': {
      is: 'woman',
      hindi: 'माँ भेड़िया',
      voices: { en: 'chandrika_en_stories', hi: 'tanya_hi_narration' },
    },
    Tabaqui: { is: 'man', hindi: 'तबाकी', voices: { en: 'varun_en_suspense', hi: 'sunny_hi_reels' } },
    'Shere Khan': { is: 'man', hindi: 'शेर ख़ान', voices: { en: 'ashwin_en_sports', hi: 'ratan_hi_sports' } },
    Mowgli: { is: 'man', hindi: 'मोगली', voices: { en: 'ojas_en_social', hi: 'kunal_hi_kids' } },
    Akela: { is: 'man', hindi: 'अकेला', voices: { en: 'rohan_en_recovery', hi: 'ashok_hi_character' } },
    Bagheera: { is: 'man', hindi: 'बघीरा', voices: { en: 'rustom_en_suspense', hi: 'mukul_hi_suspense' } },
    Baloo: { is: 'man', hindi: 'बालू', voices: { en: 'sarang_en_narration', hi: 'anand_hi_documentary' } },
    Kaa: { is: 'man', hindi: 'काआ', voices: { en: 'dev_en_recovery', hi: 'ratan_hi_latenight' } },
    Rann: { is: 'man', hindi: 'रान', voices: { en: 'kalpit_en_edtech', hi: 'chirag_hi_social' } },
    'Gray Brother': {
      is: 'man',
      hindi: 'ग्रे ब्रदर',
      voices: { en: 'deven_en_conversation', hi: 'aditya_hi_conversational' },
    },
    Buldeo: { is: 'man', hindi: 'बलदेव', voices: { en: 'varun_en_ads', hi: 'mohit_hi_conversational' } },
    Messua: { is: 'woman', hindi: 'मेसुआ', voices: { en: 'zarina_en_conversation', hi: 'suhani_hi_social' } },
    'Sea Catch': { is: 'man', hindi: 'सी कैच', voices: { en: 'ashwin_en_sports', hi: 'ratan_hi_sports' } },
    Matkah: { is: 'woman', hindi: 'मतका', voices: { en: 'aparna_en_companion', hi: 'roopa_hi_companion' } },
    Kotick: { is: 'man', hindi: 'कोटिक', voices: { en: 'kalpit_en_edtech', hi: 'vaibhav_hi_social' } },
    'Sea Vitch': {
      is: 'man',
      hindi: 'सी विच',
      voices: { en: 'girish_en_documentary', hi: 'shubh_hi_recovery' },
    },
    Kerick: { is: 'man', hindi: 'केरिक', voices: { en: 'rustom_en_suspense', hi: 'mahesh_hi_documentary' } },
    'Rikki-tikki': {
      is: 'man',
      hindi: 'रिक्की-टिक्की',
      voices: { en: 'sunny_en_social', hi: 'chirag_hi_social' },
    },
    'Cobra Nag': { is: 'man', hindi: 'नाग', voices: { en: 'varun_en_suspense', hi: 'mukul_hi_suspense' } },
    Nagaina: { is: 'woman', hindi: 'नागिन', voices: { en: 'simran_en_ads', hi: 'ishita_hi_ads' } },
    Darzee: { is: 'man', hindi: 'दरज़ी', voices: { en: 'varun_en_ads', hi: 'sunny_hi_reels' } },
    Chuchundra: { is: 'man', hindi: 'चुचुंद्रा', voices: { en: 'rohan_en_recovery', hi: 'rehan_hi_social' } },
    Teddy: { is: 'man', hindi: 'टेडी', voices: { en: 'ojas_en_social', hi: 'kunal_hi_kids' } },
    'Little Toomai': {
      is: 'man',
      hindi: 'छोटा टूमाई',
      voices: { en: 'nupur_en_kids', hi: 'rehan_hi_social' },
    },
    'Big Toomai': {
      is: 'man',
      hindi: 'बड़ा टूमाई',
      voices: { en: 'deven_en_conversation', hi: 'mohit_hi_conversational' },
    },
    'Petersen Sahib': {
      is: 'man',
      hindi: 'पीटरसन साहब',
      voices: { en: 'sarang_en_narration', hi: 'mahesh_hi_documentary' },
    },
    'Machua Appa': {
      is: 'man',
      hindi: 'मचुआ अप्पा',
      voices: { en: 'dev_en_recovery', hi: 'anand_hi_documentary' },
    },
    ...OTHERS,
  },
  'hungry-stones': {
    'Karim Khan': {
      is: 'man',
      hindi: 'करीम ख़ान',
      voices: { en: 'girish_en_documentary', hi: 'ratan_hi_latenight' },
    },
    'Meher Ali': {
      is: 'man',
      hindi: 'मेहर अली',
      voices: { en: 'rustom_en_suspense', hi: 'mukul_hi_suspense' },
    },
    Grannie: { is: 'woman', hindi: 'दादी', voices: { en: 'chandrika_en_stories', hi: 'tanya_hi_narration' } },
    King: { is: 'man', hindi: 'राजा', voices: { en: 'girish_en_documentary', hi: 'mahesh_hi_documentary' } },
    'Queen of Hearts': {
      is: 'woman',
      hindi: 'पान की रानी',
      voices: { en: 'zarina_en_conversation', hi: 'shilpa_hi_narration' },
    },
    Queen: { is: 'woman', hindi: 'रानी', voices: { en: 'simran_en_ads', hi: 'ishita_hi_ads' } },
    Princess: { is: 'woman', hindi: 'राजकुमारी', voices: { en: 'payal_en_edtech', hi: 'suhani_hi_social' } },
    'Brahman’s Son': {
      is: 'man',
      hindi: 'ब्राह्मण का बेटा',
      voices: { en: 'ojas_en_social', hi: 'vaibhav_hi_social' },
    },
    Mother: { is: 'woman', hindi: 'माँ', voices: { en: 'aparna_en_companion', hi: 'roopa_hi_companion' } },
    Phatik: { is: 'man', hindi: 'फटिक', voices: { en: 'ojas_en_social', hi: 'vaibhav_hi_social' } },
    Makhan: { is: 'man', hindi: 'माखन', voices: { en: 'sunny_en_social', hi: 'kunal_hi_kids' } },
    Bishamber: {
      is: 'man',
      hindi: 'बिशंबर',
      voices: { en: 'sarang_en_narration', hi: 'mahesh_hi_documentary' },
    },
    Aunt: { is: 'woman', hindi: 'मामी', voices: { en: 'zarina_en_conversation', hi: 'suhani_hi_social' } },
    Raicharan: { is: 'man', hindi: 'रायचरण', voices: { en: 'rohan_en_recovery', hi: 'ashok_hi_character' } },
    Anukul: {
      is: 'man',
      hindi: 'अनुकूल',
      voices: { en: 'deven_en_conversation', hi: 'aditya_hi_conversational' },
    },
    Mistress: {
      is: 'woman',
      hindi: 'मालकिन',
      voices: { en: 'aparna_en_companion', hi: 'shilpa_hi_narration' },
    },
    Phailna: { is: 'man', hindi: 'फैलना', voices: { en: 'ojas_en_social', hi: 'kunal_hi_kids' } },
    Prince: {
      is: 'man',
      hindi: 'राजकुमार',
      voices: { en: 'deven_en_conversation', hi: 'aditya_hi_conversational' },
    },
    'Merchant’s Son': {
      is: 'man',
      hindi: 'सौदागर का बेटा',
      voices: { en: 'sunny_en_social', hi: 'vaibhav_hi_social' },
    },
    'Kotwal’s Son': {
      is: 'man',
      hindi: 'कोतवाल का बेटा',
      voices: { en: 'varun_en_ads', hi: 'rehan_hi_social' },
    },
    Mini: { is: 'woman', hindi: 'मिनी', voices: { en: 'nupur_en_kids', hi: 'chhavi_hi_kids' } },
    Rahmun: { is: 'man', hindi: 'रहमुन', voices: { en: 'dev_en_recovery', hi: 'ratan_hi_latenight' } },
    ...OTHERS,
  },
  'indian-fairy-tales': {
    Raja: { is: 'man', hindi: 'राजा', voices: { en: 'girish_en_documentary', hi: 'mahesh_hi_documentary' } },
    Prince: {
      is: 'man',
      hindi: 'राजकुमार',
      voices: { en: 'deven_en_conversation', hi: 'aditya_hi_conversational' },
    },
    Hiraman: { is: 'man', hindi: 'हीरामन', voices: { en: 'kalpit_en_edtech', hi: 'chirag_hi_social' } },
    Princess: {
      is: 'woman',
      hindi: 'राजकुमारी',
      voices: { en: 'zarina_en_conversation', hi: 'shilpa_hi_narration' },
    },
    'Old Woman': {
      is: 'woman',
      hindi: 'बूढ़ी औरत',
      voices: { en: 'aditi_en_stories', hi: 'tanya_hi_narration' },
    },
    'Ant King': {
      is: 'man',
      hindi: 'चींटियों का राजा',
      voices: { en: 'sunny_en_social', hi: 'sunny_hi_reels' },
    },
    Tiger: { is: 'man', hindi: 'बाघ', voices: { en: 'ashwin_en_sports', hi: 'ratan_hi_sports' } },
    Lambikin: { is: 'man', hindi: 'मेमना', voices: { en: 'ojas_en_social', hi: 'kunal_hi_kids' } },
    Granny: { is: 'woman', hindi: 'दादी', voices: { en: 'chandrika_en_stories', hi: 'tanya_hi_narration' } },
    Jackal: { is: 'man', hindi: 'गीदड़', voices: { en: 'varun_en_suspense', hi: 'mukul_hi_suspense' } },
    Balna: { is: 'woman', hindi: 'बलना', voices: { en: 'aparna_en_companion', hi: 'suhani_hi_social' } },
    Ranee: { is: 'woman', hindi: 'रानी', voices: { en: 'simran_en_ads', hi: 'ishita_hi_ads' } },
    Magician: { is: 'man', hindi: 'जादूगर', voices: { en: 'rustom_en_suspense', hi: 'ratan_hi_latenight' } },
    'Malee’s Wife': {
      is: 'woman',
      hindi: 'मालिन',
      voices: { en: 'payal_en_edtech', hi: 'sarika_hi_conversation' },
    },
    Brahman: {
      is: 'man',
      hindi: 'ब्राह्मण',
      voices: { en: 'girish_en_documentary', hi: 'anand_hi_documentary' },
    },
    'Merchant’s Son': {
      is: 'man',
      hindi: 'सौदागर का बेटा',
      voices: { en: 'sunny_en_social', hi: 'vaibhav_hi_social' },
    },
    Snake: { is: 'man', hindi: 'साँप', voices: { en: 'sarang_en_narration', hi: 'shubh_hi_recovery' } },
    Cat: { is: 'woman', hindi: 'बिल्ली', voices: { en: 'simran_en_ads', hi: 'ritu_hi_kids' } },
    Dog: { is: 'man', hindi: 'कुत्ता', voices: { en: 'rohan_en_recovery', hi: 'mohit_hi_conversational' } },
    'Young Man': { is: 'man', hindi: 'नौजवान', voices: { en: 'varun_en_ads', hi: 'rehan_hi_social' } },
    'Farmer’s Daughter': {
      is: 'woman',
      hindi: 'किसान की बेटी',
      voices: { en: 'nupur_en_kids', hi: 'chhavi_hi_kids' },
    },
    Farmer: { is: 'man', hindi: 'किसान', voices: { en: 'sarang_en_narration', hi: 'ashok_hi_character' } },
    Moon: { is: 'woman', hindi: 'चाँद', voices: { en: 'aparna_en_companion', hi: 'roopa_hi_companion' } },
    Star: { is: 'woman', hindi: 'तारा', voices: { en: 'chandrika_en_stories', hi: 'tanya_hi_narration' } },
    ...OTHERS,
  },
  nasha: {
    Ishwari: {
      is: 'man',
      hindi: 'ईश्वरी',
      voices: { en: 'mohit_hi_conversational', hi: 'mohit_hi_conversational' },
    },
    'Riyasat Ali': {
      is: 'man',
      hindi: 'रियासत अली',
      voices: { en: 'mahesh_hi_documentary', hi: 'mahesh_hi_documentary' },
    },
    Ramharakh: { is: 'man', hindi: 'रामहरख', voices: { en: 'ashok_hi_character', hi: 'ashok_hi_character' } },
    Thakur: { is: 'man', hindi: 'ठाकुर', voices: { en: 'anand_hi_documentary', hi: 'anand_hi_documentary' } },
    ...OTHERS,
  },
  'poos-ki-raat': {
    Halku: { is: 'man', hindi: 'हल्कू', voices: { en: 'ashok_hi_character', hi: 'ashok_hi_character' } },
    Munni: {
      is: 'woman',
      hindi: 'मुन्नी',
      voices: { en: 'sarika_hi_conversation', hi: 'sarika_hi_conversation' },
    },
    Jabra: { is: 'man', hindi: 'जबरा', voices: { en: 'rehan_hi_social', hi: 'rehan_hi_social' } },
    ...OTHERS,
  },
  'do-bailon-ki-katha': {
    Heera: { is: 'man', hindi: 'हीरा', voices: { en: 'mahesh_hi_documentary', hi: 'mahesh_hi_documentary' } },
    Moti: { is: 'man', hindi: 'मोती', voices: { en: 'ratan_hi_sports', hi: 'ratan_hi_sports' } },
    Jhuri: { is: 'man', hindi: 'झूरी', voices: { en: 'ashok_hi_character', hi: 'ashok_hi_character' } },
    'Jhuri’s Wife': {
      is: 'woman',
      hindi: 'झूरी की पत्नी',
      voices: { en: 'suhani_hi_social', hi: 'suhani_hi_social' },
    },
    Gaya: { is: 'man', hindi: 'गया', voices: { en: 'mukul_hi_suspense', hi: 'mukul_hi_suspense' } },
    'Little Girl': {
      is: 'woman',
      hindi: 'छोटी लड़की',
      voices: { en: 'chhavi_hi_kids', hi: 'chhavi_hi_kids' },
    },
    Watchman: {
      is: 'man',
      hindi: 'चौकीदार',
      voices: { en: 'mohit_hi_conversational', hi: 'mohit_hi_conversational' },
    },
    'Bearded Man': {
      is: 'man',
      hindi: 'दढ़ियल',
      voices: { en: 'anand_hi_documentary', hi: 'anand_hi_documentary' },
    },
    ...OTHERS,
  },
  'bade-bhai-sahab': BROTHERS,
  'bade-bhai-sahab-original': BROTHERS,
  kabuliwala: {
    Mini: { is: 'woman', hindi: 'मिनी', voices: { en: 'nupur_en_kids', hi: 'chhavi_hi_kids' } },
    Rahmat: {
      is: 'man',
      hindi: 'रहमत',
      voices: { en: 'ratan_hi_latenight_warm', hi: 'ratan_hi_latenight_warm' },
    },
    ...OTHERS,
  },
};

/** Who talks, for the page. Only the books of our shelf know. */
export function nameOf(book: string, who: string | undefined, isHindi: boolean): string | undefined {
  const hindi = who && CASTS[book]?.[who]?.hindi;
  return hindi && (isHindi ? hindi : who);
}
