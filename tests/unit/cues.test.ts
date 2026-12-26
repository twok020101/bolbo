import { describe, expect, it } from 'vitest';
import type { Cue } from '../../shared/story.ts';
import { sceneByKeywords } from '../../worker/make/keywords.ts';

/** The key words of the cues that were written by hand. Those of our own retellings are in stories.test.ts. */
const cues = import.meta.glob<Cue>('../../stories/*/cue-*.json', { eager: true, import: 'default' });

/** How people might really say it, in the mix of Hindi and English that speech to text writes. */
const saidLoosely: Record<string, [said: string, scene: string][]> = {
  'alice 101': [
    ['alice apni behen ke paas baithi bor ho rahi thi', 'bank'],
    ['उसकी बहन की किताब में एक भी तस्वीर नहीं थी', 'bank'],
    ['tabhi ek safed khargosh bhaagta hua aaya, ghadi dekhke bola late ho gaya', 'rabbit'],
    ['a white rabbit in a waistcoat, looking at his watch', 'rabbit'],
    ['वो उसके पीछे बिल में कूद गई', 'hole'],
    ['aur girte girte usne almari se murabba ka dibba uthaya, woh khali tha', 'shelves'],
    ['she grabs a jar from the shelf but it is empty', 'shelves'],
    ['सोचने लगी कि कितने मील गिर चुकी हूँ, धरती के बीच में पहुँच गई क्या', 'deep'],
  ],
  'alice 102': [
    ['kya main dharti ke aar paar nikal jaungi, australia mein', 'through'],
    ['उसे अपनी बिल्ली की याद आ रही थी', 'cat'],
    ['do cats eat bats, do bats eat cats', 'cat'],
    ['और धड़ाम से वो सूखे पत्तों के ढेर पर गिरी', 'thump'],
    ['phir khargosh ke peeche galiyare mein bhaagi aur woh gayab', 'passage'],
    ['a long hall with lamps and every door was locked', 'hall'],
    ['हर दरवाज़े पर ताला था', 'hall'],
  ],
  'bade-bhai-sahab-original 101': [
    ['bade bhaiya din bhar kitab lekar padhte rehte the', 'study'],
    ['छोटा वाला मैदान में कंकरियाँ उछालता, तितलियाँ उड़ाता', 'field'],
    ['kamre mein aate hi daant, kahan the', 'scolding'],
    ['अंग्रेज़ी पढ़ना कोई हँसी-खेल नहीं है, दादा के पैसे क्यों बरबाद करते हो', 'scolding'],
    ['phir usne ek time table banaya, subah chhe baje se', 'timetable'],
    ['वो दबे पाँव कमरे में आता कि उन्हें ख़बर न हो', 'hiding'],
  ],
  'bade-bhai-sahab-original 102': [
    ['बड़े भाई फेल हो गए और छोटा अव्वल आया', 'passed'],
    ['bhaiya bole itna ghamand mat karo, raavan ka kya hua', 'proud'],
    ['meri class mein aaoge toh algebra geometry sab karna padega', 'hard'],
    ['चार पन्ने का निबंध लिखो', 'hard'],
    ['chhota toh dar gaya, khana bhi achha nahi laga', 'scared'],
    ['फिर भी वो खेलता रहा, चोर की तरह', 'scared'],
  ],
  'bade-bhai-sahab-original 103': [
    ['agle saal phir bhaiya fail, dono rone lage', 'again'],
    ['अब उसे पतंग का नया शौक लगा, छिपकर उड़ाता था', 'kites'],
    ['ek shaam bhaiya se takra gaya, unhone haath pakad liya', 'caught'],
    ['main tumse paanch saal bada hoon aur hamesha rahunga', 'older'],
    ['अम्मा और दादा को दुनिया का ज्यादा तजुर्बा है', 'older'],
    ['he hugged him, tears in his eyes', 'soft'],
    ['तभी एक कटी पतंग ऊपर से गई और भैया डोर पकड़कर भागे', 'run'],
  ],
  'shatranj-ke-khiladi 101': [
    ['nawabon ke zamane ka lucknow, sab maze mein', 'lucknow'],
    ['कोई बटेर लड़ा रहा है, कोई नाच गाने में', 'lucknow'],
    ['dono dost subah se shaam tak shatranj khelte rehte', 'game'],
    ['बेगम के सिर में दर्द हुआ तो उन्होंने नौकरानी को भेजा कि मिर्ज़ा को बुला लाओ', 'headache'],
    ['begum ne gusse mein saare mohre bahar phenk diye', 'thrown'],
    ['she threw the pieces out and locked the door', 'thrown'],
    ['फिर तय किया कि अब से मीर के घर खेलेंगे', 'moved'],
  ],
  'shatranj-ke-khiladi 102': [
    ['naukar pareshan, kabhi paan lao kabhi hukka', 'grumbling'],
    ['उधर राज्य में लूट मची थी, अंग्रेज़ों का कर्ज़ बढ़ रहा था', 'kingdom'],
    ['kabhi kabhi jhagda ho jaata, phir agli subah dost', 'quarrels'],
    ['एक दिन घोड़े पर एक सवार आया, मीर साहब डर गए', 'horseman'],
    ['a soldier came on a horse and he said tell him i am not home', 'horseman'],
    ['kal se gomti ke paar kisi veeran jagah khelenge', 'plan'],
  ],
  'shatranj-ke-khiladi 103': [
    ['subah subah dari aur hukka lekar gomti paar khandhar mein', 'ruins'],
    ['लोग शहर छोड़कर बच्चों के साथ गाँव भाग रहे थे', 'fleeing'],
    ['अंग्रेज़ों की फ़ौज सामने से निकली, तोपें भी थीं', 'army'],
    ['the english army marched past them', 'army'],
    ['nawab ko pakad liya aur yeh dono khel rahe the', 'captured'],
    ['मिर्ज़ा ने हार का बदला लेने के लिए दोबारा बाज़ी बिछाई', 'revenge'],
  ],
  'shatranj-ke-khiladi 104': [
    ['shaam ho gayi thi aur mirza teen baazi haar chuke the', 'losing'],
    ['मीर ने चाल बदल दी, मिर्ज़ा बोले मुहरा वहीं रखो', 'move'],
    ['tumhare dada toh ghaas kaatte the', 'insults'],
    ['तुम्हारे ख़ानदान में सब बावर्ची थे', 'insults'],
    ['dono ne talwar nikali aur lad pade, dono mar gaye', 'duel'],
    ['अंधेरा हो गया, सन्नाटा, और बिसात बिछी हुई थी', 'silence'],
  ],
  'time-machine 101': [
    ['dinner ke baad sab dost aag ke paas baithe the', 'fireside'],
    ['geometry you learned at school is wrong, he said', 'fireside'],
    ['फ़िल्बी ने बहस की कि डिब्बा तो असली है', 'cube'],
    ['usne kaha time chautha dimension hai', 'fourth'],
    ['लंबाई, चौड़ाई, मोटाई और चौथा समय', 'fourth'],
    ['ek aadmi ki tasveer, aath saal ka, pandrah saal ka', 'pictures'],
    ['the doctor asked why can’t we go back in time', 'why'],
    ['तो हम समय में आगे-पीछे क्यों नहीं जा सकते', 'why'],
  ],
  'sherlock-holmes 101': [
    ['sherlock ke liye ek hi aurat thi, irene adler', 'woman'],
    ['वॉटसन की शादी हो गई थी, एक रात वो बेकर स्ट्रीट से गुज़रे', 'window'],
    ['usne joote dekh kar bata diya ki tum baarish mein bheege ho', 'shoe'],
    ['how many steps are there, seventeen', 'stairs'],
    ['सीढ़ियाँ कितनी हैं, देखते हो पर ध्यान नहीं देते', 'stairs'],
    ['phir ek gulabi chitthi dikhayi, kisi ka naam nahi tha', 'letter'],
  ],
  'sherlock-holmes 102': [
    ['kagaz ko roshni mein dekha toh andar akshar the', 'paper'],
    ['बाहर घोड़ा गाड़ी रुकी', 'carriage'],
    ['a huge man in a black mask and a blue cloak', 'visitor'],
    ['होम्स ने पहचान लिया कि वो राजा है', 'king'],
    ['he tore off the mask, i am the king', 'king'],
    ['irene ke paas dono ki ek tasveer thi, aur raja ki shaadi hone wali thi', 'photograph'],
    ['राजा ने सोने से भरी थैली मेज़ पर रखी', 'gold'],
  ],
};

describe.each(Object.entries(saidLoosely))('key words of %s', (key, lines) => {
  const [id, n] = key.split(' ');
  const scenes = cues[`../../stories/${id}/cue-${n}.json`]?.scenes ?? [];

  it.each(lines)('understand “%s”', (said, scene) => {
    expect(sceneByKeywords(said, scenes)).toBe(scene);
  });
});
