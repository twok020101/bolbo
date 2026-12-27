import type { Both } from '../../shared/story.ts';

/**
 * What a teller is asked at the end: for one small thing from their own life, which is then drawn. 105B says what a
 * section is about, and these are ours. When it wrote the questions itself, half of them were "What object did you hide
 * to …?", and its Hindi was stiff.
 */

const q = (en: string, hi: string): Both => ({ en, hi });
type Three = readonly [Both, Both, Both];

/** Three for each, so that sections next to each other don't ask the same. The keys are what 105B chooses from. */
export const QUESTIONS = {
  losing_or_searching: [
    q('Which thing do you lose most often at home?', 'घर में आपकी कौन-सी चीज़ सबसे ज़्यादा खोती है?'),
    q('What did you once lose and still miss?', 'आपकी कौन-सी खोई हुई चीज़ आपको आज भी याद आती है?'),
    q('What did you once find in an old bag or pocket?', 'किसी पुराने बैग या जेब में आपको अचानक क्या मिला था?'),
  ],
  secrets_and_hiding: [
    q('Where did you keep your treasures as a child?', 'बचपन में आप अपनी ख़ास चीज़ें कहाँ छिपाते थे?'),
    q('What did you eat in secret when you were small?', 'बचपन में आप छिप-छिपकर क्या खाते थे?'),
    q(
      'What did you hide so well that you never found it again?',
      'आपने कौन-सी चीज़ ऐसी छिपाई कि फिर ख़ुद आपको भी नहीं मिली?',
    ),
  ],
  fear: [
    q('What were you afraid of in the dark as a child?', 'बचपन में अँधेरे में आपको किस चीज़ से डर लगता था?'),
    q('Which animal makes you run away?', 'कौन-सा जानवर देखते ही आप भाग जाते हैं?'),
    q('What do you hold on to when you are scared?', 'डर लगने पर आप कौन-सी चीज़ पकड़ लेते हैं?'),
  ],
  danger_or_escape: [
    q(
      'What would you grab first if you had to run out of the house?',
      'घर से अचानक भागना पड़े, तो आप सबसे पहले क्या उठाएँगे?',
    ),
    q('Where did you hide in hide-and-seek?', 'लुका-छिपी में आप कहाँ छिपते थे?'),
    q(
      'What did you climb as a child, though you weren’t allowed to?',
      'मना करने पर भी बचपन में आप किस चीज़ पर चढ़ जाते थे?',
    ),
  ],
  a_journey: [
    q('What do you never travel without?', 'किस चीज़ के बिना आप कभी सफ़र पर नहीं निकलते?'),
    q('What do you eat on a long train journey?', 'लंबे रेल सफ़र में आप क्या खाते हैं?'),
    q(
      'What did you bring home from a trip and still keep?',
      'सफ़र से लाई हुई कौन-सी चीज़ आपने आज भी सँभालकर रखी है?',
    ),
  ],
  a_new_or_strange_place: [
    q('What do you look for first in a new place?', 'किसी नई जगह पहुँचकर आप सबसे पहले क्या ढूँढ़ते हैं?'),
    q(
      'What would you take along to a place nobody has ever seen?',
      'जहाँ कोई कभी नहीं गया, वहाँ आप अपने साथ क्या ले जाएँगे?',
    ),
    q(
      'Which place near your home feels like another world?',
      'आपके घर के पास कौन-सी जगह दूसरी दुनिया जैसी लगती है?',
    ),
  ],
  food_and_hunger: [
    q('What makes your whole house smell good when it is cooked?', 'क्या बनता है, तो आपका पूरा घर महक उठता है?'),
    q('What could you eat every single day?', 'कौन-सी चीज़ आप रोज़-रोज़ खा सकते हैं?'),
    q('What did you refuse to eat as a child?', 'बचपन में आप क्या खाने से मना कर देते थे?'),
  ],
  a_quarrel_or_scolding: [
    q(
      'What did you and your brother, sister or friend fight over?',
      'भाई, बहन या दोस्त से आपकी किस चीज़ पर लड़ाई होती थी?',
    ),
    q('What did you break and get scolded for?', 'कौन-सी चीज़ तोड़ने पर आपको डाँट पड़ी थी?'),
    q(
      'What do you eat or drink to calm down after a quarrel?',
      'झगड़े के बाद मन शांत करने के लिए आप क्या खाते या पीते हैं?',
    ),
  ],
  a_trick_or_disguise: [
    q('What did you wear as a child to dress up as somebody else?', 'बचपन में भेस बदलने के लिए आपने क्या पहना था?'),
    q('What did you use for your best prank?', 'अपनी सबसे मज़ेदार शरारत में आपने क्या इस्तेमाल किया था?'),
    q(
      'Which thing once turned out to be something quite different?',
      'कौन-सी चीज़ कुछ और ही निकली, और आप धोखा खा गए?',
    ),
  ],
  a_puzzle_or_clue: [
    q(
      'What did you take apart to see how it works?',
      'कौन-सी चीज़ आपने यह देखने के लिए खोल डाली कि वह चलती कैसे है?',
    ),
    q(
      'Which thing in your home says the most about you?',
      'आपके घर की कौन-सी चीज़ आपके बारे में सबसे ज़्यादा बताती है?',
    ),
    q('What is always in your pocket or your bag?', 'आपकी जेब या बैग में हमेशा क्या रहता है?'),
  ],
  waiting_or_boredom: [
    q('What did you play with on long, boring afternoons?', 'लंबी, उबाऊ दोपहरों में आप किस चीज़ से खेलते थे?'),
    q('What do you look at again and again while you wait?', 'इंतज़ार करते हुए आप बार-बार किस चीज़ को देखते हैं?'),
    q('What do you draw on paper when you are bored?', 'बोर होने पर आप काग़ज़ पर क्या बनाते हैं?'),
  ],
  work_and_chores: [
    q('What have you made with your own hands?', 'आपने अपने हाथों से कौन-सी चीज़ बनाई है?'),
    q('What stands on your table while you work?', 'काम करते समय आपकी मेज़ पर क्या रखा रहता है?'),
    q(
      'Which thing do you need for the chore you like least?',
      'जो काम आपको सबसे कम पसंद है, उसमें कौन-सी चीज़ लगती है?',
    ),
  ],
  money_and_greed: [
    q('What did you buy with the first money of your own?', 'अपने पहले पैसों से आपने क्या ख़रीदा था?'),
    q('What did you save up for as a child?', 'बचपन में आप किस चीज़ के लिए पैसे जोड़ते थे?'),
    q('What would you never sell, whatever it brought?', 'कौन-सी चीज़ आप किसी भी दाम पर नहीं बेचेंगे?'),
  ],
  a_gift_or_kindness: [
    q('Which present do you still have today?', 'आपको मिला कौन-सा तोहफ़ा आज भी आपके पास है?'),
    q('What did you once share with a friend?', 'आपने कभी किसी दोस्त के साथ कौन-सी चीज़ बाँटी थी?'),
    q('What would you bring someone who is sad?', 'कोई उदास हो, तो आप उसके लिए क्या ले जाएँगे?'),
  ],
  parting_or_missing_someone: [
    q(
      'What do you miss most when you are far from home?',
      'घर से दूर हों, तो आपको घर की कौन-सी चीज़ सबसे ज़्यादा याद आती है?',
    ),
    q(
      'What have you kept from someone who went away?',
      'किसी के चले जाने के बाद आपने उनकी कौन-सी चीज़ सँभालकर रखी है?',
    ),
    q('Which dish takes you straight back to your childhood?', 'कौन-सा खाना आपको सीधे बचपन में ले जाता है?'),
  ],
  illness_or_a_bad_day: [
    q('What do you get to eat at home when you are ill?', 'बीमार होने पर आपको घर में क्या खिलाया जाता है?'),
    q('What did you once fall off as a child?', 'बचपन में आप किस चीज़ से गिरे थे?'),
    q('What cheers you up on a bad day?', 'बुरे दिन में कौन-सी चीज़ आपका मन अच्छा कर देती है?'),
  ],
  night_and_sleep: [
    q('What lies next to your bed at night?', 'रात को आपके बिस्तर के पास क्या रखा रहता है?'),
    q('What could you not fall asleep without as a child?', 'बचपन में किस चीज़ के बिना आपको नींद नहीं आती थी?'),
    q('What do you light when the power goes out?', 'बिजली चली जाए, तो आप क्या जलाते हैं?'),
  ],
  weather_and_nature: [
    q('What do you love to eat when it rains?', 'बारिश में आपको क्या खाना अच्छा लगता है?'),
    q('Which tree do you remember from your childhood?', 'बचपन का कौन-सा पेड़ आपको आज भी याद है?'),
    q('What do you take out first when winter comes?', 'सर्दी आते ही आप सबसे पहले क्या निकालते हैं?'),
  ],
  animals: [
    q('Which animal would you like to talk to?', 'आप किस जानवर से बात करना चाहेंगे?'),
    q('Which animal often came to your home?', 'आपके घर अक्सर कौन-सा जानवर आता था?'),
    q('Which animal are you most like?', 'आप सबसे ज़्यादा किस जानवर जैसे हैं?'),
  ],
  games_and_winning: [
    q('What was your favourite toy?', 'आपका सबसे प्यारा खिलौना कौन-सा था?'),
    q('What have you won in your life?', 'आपने ज़िंदगी में कौन-सी चीज़ जीती है?'),
    q('What did you use as a bat or a wicket?', 'खेलते समय आप किस चीज़ को बल्ला या विकेट बना लेते थे?'),
  ],
  a_feast_or_music: [
    q('What do you eat first at a wedding?', 'शादी की दावत में आप सबसे पहले क्या खाते हैं?'),
    q('What do you wear when you want to look your best?', 'सबसे अच्छा दिखना हो, तो आप क्या पहनते हैं?'),
    q('Which thing at home have you used as a drum?', 'घर की किस चीज़ को आपने ढोल की तरह बजाया है?'),
  ],
  guests_and_strangers: [
    q('What do you offer a guest first?', 'मेहमान के आते ही आप सबसे पहले क्या पेश करते हैं?'),
    q('What do you quickly put away when guests come?', 'मेहमान आ जाएँ, तो आप झटपट क्या हटा देते हैं?'),
    q('What do you notice first about someone new?', 'किसी से पहली बार मिलें, तो आप सबसे पहले क्या देखते हैं?'),
  ],
  letters_news_and_memories: [
    q('What came by post that made you really happy?', 'डाक से आई कौन-सी चीज़ पाकर आप बहुत ख़ुश हुए थे?'),
    q('What would you send to a friend far away?', 'दूर रहने वाले दोस्त को आप क्या भेजेंगे?'),
    q('What can be seen in your favourite old photograph?', 'आपकी सबसे प्यारी पुरानी तस्वीर में क्या दिखता है?'),
  ],
  school_and_rules: [
    q('What was in your school bag, apart from books?', 'किताबों के अलावा आपके स्कूल के बैग में क्या रहता था?'),
    q('What did you play with under the desk in class?', 'क्लास में आप डेस्क के नीचे किस चीज़ से खेलते थे?'),
    q('What was in your lunch box on the best days?', 'सबसे अच्छे दिनों में आपके टिफ़िन में क्या होता था?'),
  ],
  wishes_and_magic: [
    q('If you had one wish, what would you ask for?', 'एक इच्छा पूरी हो सके, तो आप कौन-सी चीज़ माँगेंगे?'),
    q('What would you shrink and carry in your pocket?', 'किस चीज़ को छोटा करके आप जेब में रखना चाहेंगे?'),
    q('Which thing at home would you like to hear talk?', 'घर की कौन-सी चीज़ बोल सके, तो आप उसे सुनना चाहेंगे?'),
  ],
  old_times_or_the_future: [
    q('What is the oldest thing in your home?', 'आपके घर की सबसे पुरानी चीज़ कौन-सी है?'),
    q(
      'What would you show someone from a thousand years ago?',
      'हज़ार साल पहले का कोई इंसान मिले, तो आप उसे क्या दिखाएँगे?',
    ),
    q('What should still be there in a thousand years?', 'हज़ार साल बाद भी आप कौन-सी चीज़ देखना चाहेंगे?'),
  ],
  machines_and_vehicles: [
    q('What was the first thing you learned to ride or drive?', 'आपने सबसे पहले क्या चलाना सीखा था?'),
    q('Which machine at home could you not live without?', 'घर की किस मशीन के बिना आपका काम नहीं चलता?'),
    q('What have you tried to repair yourself?', 'कौन-सी चीज़ आपने ख़ुद ठीक करने की कोशिश की है?'),
  ],
  home_and_everyday_life: [
    q('What is your favourite place at home?', 'घर में आपकी सबसे पसंदीदा जगह कौन-सी है?'),
    q('What do you drink when you talk with friends for hours?', 'दोस्तों से घंटों बातें करते हुए आप क्या पीते हैं?'),
    q('Which piece of clothing would you never give away?', 'कौन-सा कपड़ा आप कभी किसी को नहीं देंगे?'),
  ],
} as const satisfies Record<string, Three>;

export type About = keyof typeof QUESTIONS;
export const ABOUT = Object.keys(QUESTIONS) as [About, ...About[]];

/** Without an answer from 105B, one that fits anything. */
export const questionFor = (n: number, about: About = 'home_and_everyday_life'): Both => {
  const [first, second, third] = QUESTIONS[about];
  return [first, second, third][n % 3] ?? first;
};
