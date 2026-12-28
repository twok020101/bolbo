import type { Teller } from '../shared/api.ts';
import type { Both, Lang } from '../shared/story.ts';

/** The AI storytellers have names in the letters of their own language. This is how others read them. */
const NAMES: Record<string, Both> = {
  'Captain Biscuit': { hi: 'कैप्टन बिस्कुट', en: 'Captain Biscuit' },
  'ছুটির দাদু': { hi: 'छुटिर दादू', en: 'Chhutir Dadu' },
  'कमेंटेटर बंटी': { hi: 'कमेंटेटर बंटी', en: 'Commentator Bunty' },
  'கதை முத்து': { hi: 'कदै मुत्तु', en: 'Kathai Muthu' },
  'MC बोलबच्चन': { hi: 'MC बोलबच्चन', en: 'MC Bolbachan' },
  'आधी रात का कबीर': { hi: 'आधी रात का कबीर', en: 'Midnight Kabir' },
  'पिंकी मौसी': { hi: 'पिंकी मौसी', en: 'Pinky Mausi' },
  'Professor Tick': { hi: 'प्रोफ़ेसर टिक', en: 'Professor Tick' },
  'तारा नानी': { hi: 'तारा नानी', en: 'Tara Nani' },
  ज़ोया: { hi: 'ज़ोया', en: 'Zoya' },
};

/** A person's name stays as they wrote it. */
export const tellerName = ({ name, ai }: Teller, lang: Lang): string =>
  (ai && NAMES[name.normalize('NFC')]?.[lang]) || name;
