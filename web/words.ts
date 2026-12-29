import type { Refusal } from '../shared/api.ts';
import { isLanguage, LANGUAGES } from '../shared/languages.ts';
import type { Lang } from '../shared/story.ts';
import type { MicProblem } from './audio/recorder.ts';
import type { Reason } from './book/refuse.ts';

/** What happened, and then what is safe or what to do now. */
export type Says = [what: string, now: string];
type Trouble = { again: string } & Record<Refusal | 'offline' | 'reported', Says>;

/**
 * Every word that Bolbo itself says, in both languages. The stories' own words are in stories/.
 * Eight words or fewer, always आप, never guessing whether someone is a man or a woman.
 */
const hi = {
  close: 'बंद कीजिए',
  places: { books: 'किताबें', watch: 'देखिए', me: 'आप' },
  /** The other language, in its own letters. */
  otherLang: 'English',
  part: (n: number) => `भाग ${n}`,
  chapter: (n: number) => `अध्याय ${n}`,
  minutes: (n: number) => `${n} मिनट`,
  /** `what` is a part, a section or a book. */
  readIt: (what: string) => `${what} पढ़िए`,

  name: { ask: 'किस नाम से पोस्ट करें?', ok: 'ठीक है' },
  /** In an empty box that has no keyboard yet. */
  tapToType: 'लिखने के लिए यहाँ छुइए',
  /** How many more letters fit. Below zero, how many are too many. */
  room: (left: number) =>
    left < 0 ? `हद से ${-left} अक्षर ज़्यादा। थोड़ा छोटा कीजिए।` : `${left} अक्षर की जगह बाक़ी है।`,
  trouble: {
    again: 'फिर कोशिश कीजिए',
    offline: ['इंटरनेट नहीं चल रहा।', 'आते ही यहीं से आगे बढ़ेंगे।'],
    bad: ['यह हो नहीं पाया।', 'एक बार फिर कोशिश कीजिए।'],
    gone: ['यह अब यहाँ नहीं है।', 'बाक़ी कहानियाँ आपका इंतज़ार कर रही हैं।'],
    day: ['आज की पाँच कहानियाँ हो गईं।', 'कल फिर सुनाइए। तब तक वीडियो देखिए।'],
    full: ['Bolbo आज के लिए भर गया।', 'कल सुनाइए। तब तक वीडियो देखिए।'],
    books: ['Bolbo के पास आपकी तीन किताबें हैं।', 'एक हटाइए, फिर इसे सुनाइए।'],
    busy: ['अभी बहुत लोग बोल रहे हैं।', 'एक मिनट बाद फिर कोशिश कीजिए।'],
    resting: ['Bolbo का AI आराम कर रहा है।', 'फ़िलहाल उसके क्रेडिट ख़त्म हैं। आप अब भी पढ़ और देख सकते हैं।'],
    failed: ['कुछ अटक गया।', 'एक बार फिर कोशिश कीजिए।'],
    reported: ['शुक्रिया। हम इसे देखेंगे।', 'बाक़ी कहानियाँ आपका इंतज़ार कर रही हैं।'],
  } satisfies Trouble,

  open: {
    what: 'किताब पढ़िए, अपने ढंग से सुनाइए। आपकी आवाज़ कठपुतली वीडियो बन जाएगी।',
    chooseLang: 'अपनी भाषा चुनिए',
    ask: 'कहानी पढ़ें या देखें?',
    read: 'किताब पढ़िए',
    watch: 'वीडियो देखिए',
  },
  shelf: {
    what: 'पूरी किताबें 11 भाषाओं में पढ़िए।',
    start: 'यहाँ से शुरू कीजिए',
    more: 'और किताबें',
    /** What we retold. */
    short: 'छोटी, 2 मिनट के भाग',
    hours: (n: number) => `${n} घंटे`,
    /** When we have also retold it. */
    ownWords: (writer: string) => `${writer} के अपने शब्दों में`,
    bring: 'अपनी किताब लाइए',
    /** While they hold a file over the window. */
    drop: 'किताब यहाँ छोड़िए',
    stays: 'EPUB फ़ाइल। किताब इसी फ़ोन पर रहती है।',
    opening: 'आपकी किताब खुल रही है…',
    refused: {
      'not-epub': 'यह EPUB नहीं है। दूसरी फ़ाइल चुनिए।',
      locked: 'इस पर ताला है। बिना ताले वाली लाइए।',
      'no-words': 'इसमें पढ़ने को शब्द नहीं मिले।',
      'too-big': 'यह किताब बहुत बड़ी है। छोटी वाली लाइए।',
      broken: 'यह फ़ाइल ख़राब है। दूसरी फ़ाइल चुनिए।',
      'not-kept': 'यह फ़ोन किताब रख नहीं पाया।',
    } satisfies Record<Reason | 'not-kept', string>,
    remove: 'हटाइए',
    sure: {
      what: (title: string) => `“${title}” हटा दें?`,
      now: 'किताब और निशान इस फ़ोन से मिट जाएँगे।',
      /** After the line above, when they have sent it to us. */
      sent: 'Bolbo की प्रति भी मिटेगी। वीडियो रहेंगे।',
      yes: 'हाँ, हटा दीजिए',
      no: 'रहने दीजिए',
    },
  },
  read: {
    tellIt: 'अब आप सुनाइए',
    hear: (name: string, part: string) => `${name} से ${part} सुनिए`,
    startOver: 'शुरू से पढ़िए',
    /** For someone who comes from a video. */
    arrived: 'वीडियो की कहानी यहाँ तक थी।',
    /** The same for a whole tale, which they can now read. */
    toldThis: 'वीडियो में यही कहानी थी।',
    /** For a book in another language. */
    inOwnLang: 'हिन्दी में पढ़िए',
    alsoInOwn: 'यह किताब हिन्दी में भी पढ़ सकते हैं।',
    asItIs: 'ऐसे ही पढ़िए',
    yourPage: 'अपने पन्ने पर जाइए',
    goOn: 'आगे पढ़िए',
    /** For someone who comes back to a book on another day. */
    welcomeBack: 'आप यहाँ तक पढ़ चुके हैं।',
    soFar: 'अब तक की कहानी',
    lookingBack: 'पिछले पन्ने पलट रहे हैं…',
    hearAgain: 'फिर से सुनिए',
    /** They ask, and the book answers. */
    ask: 'किताब से पूछिए',
    askShort: 'पूछिए',
    onlyRead: 'जवाब सिर्फ़ पढ़े हुए पन्नों से मिलेगा।',
    whoIs: (name: string) => `${name} कौन हैं?`,
    notYet: 'अब तक के पन्नों में यह नहीं बताया गया।',
    askMore: 'और पूछिए',
    noPage: 'यह पन्ना यहाँ नहीं है।',

    contents: 'सूची',
    translate: 'अनुवाद',
    letters: 'अक्षर',
    bookmark: 'बुकमार्क',
    listen: 'सुनिए',
    /** They read aloud, and the words light up. */
    youRead: 'आप पढ़िए',
    readAloud: 'यह पन्ना बोलकर पढ़िए',
    fromLit: 'चमकते शब्द से बोलकर पढ़िए।',
    agree:
      'मेरी उम्र 18 साल या उससे ज़्यादा है। पढ़ते समय मेरी आवाज़ Sarvam AI को भेजी जाएगी, ताकि शब्द साथ-साथ चमकें। Bolbo इसे नहीं रखता।',
    pause: 'रोकिए',
    fromHere: 'यहाँ से सुनिए',
    pace: (times: number) => `रफ़्तार ${times}`,
    page: (n: number, of: number) => `पन्ना ${n}, कुल ${of}`,
    back: 'पिछला पन्ना',
    on: 'अगला पन्ना',
    /** At the foot of the page. */
    turnIn: (minutes: number) => `आपकी बारी ${minutes} मिनट में`,
    chapterEndsIn: (minutes: number) => `अध्याय के ${minutes} मिनट बाक़ी`,
    yourTurn: 'आपकी बारी',
    /** Under that, on the page where a section ends. */
    makesVideo: 'अपने ढंग से सुनाइए। उससे कठपुतली वीडियो बनेगा।',
    chapterEnd: 'अध्याय पूरा हुआ',
    bookEnd: 'किताब पूरी हुई',

    /** On the card of a word, or of more. */
    highlight: 'हाइलाइट',
    colours: { haldi: 'पीला', guava: 'गुलाबी', parrot: 'हरा', monsoon: 'नीला' },
    unmark: 'हटाइए',
    translateIt: 'वाक्य का अनुवाद',
    original: 'मूल वाक्य',
    whole: 'पूरा वाक्य चुनिए',
    meaning: (word: string) => `“${word}” का मतलब`,
    also: 'एक और भाषा में भी',
    translated: 'Bolbo का अनुवाद',
    translating: 'अनुवाद हो रहा है…',
    looking: 'देख रहे हैं…',

    /** On the slip that opens from the line above. */
    chapters: 'अध्याय',
    marks: 'मेरे निशान',
    noMarks: ['शब्दों पर दबाकर खींचिए और रंग चुनिए।', 'आपके हाइलाइट और बुकमार्क यहाँ मिलेंगे।'],
    /** Once, over the first page they open. */
    hint: {
      title: 'यह किताब ऐसे पढ़िए',
      touch: [
        ['शब्द छुइए', 'उसका मतलब देखिए'],
        ['दबाकर खींचिए', 'हाइलाइट या अनुवाद कीजिए'],
        ['पन्ना खिसकाइए', 'या किनारे पर छुइए'],
      ],
      mouse: [
        ['शब्द पर क्लिक कीजिए', 'उसका मतलब देखिए'],
        ['शब्दों पर खींचिए', 'हाइलाइट या अनुवाद कीजिए'],
        ['तीर दबाइए', 'पन्ना पलटिए'],
      ],
      ok: 'ठीक है',
    },
    tellNow: 'अभी सुनाइए',
    size: 'अक्षरों का आकार',
    sizes: ['छोटे', 'सामान्य', 'बड़े', 'सबसे बड़े'],
    letter: 'अ',
    pageLang: 'पढ़ने की भाषा',
    light: 'रोशनी',
    day: 'दिन',
    night: 'रात',

    /** Before the text of their own book leaves this phone. */
    send: {
      first: 'यह किताब Bolbo को भेजें?',
      lines: [
        'सुनने-सुनाने, बातचीत, अनुवाद के लिए इसके शब्द चाहिए।',
        'कोई और पाठक इसे नहीं खोल सकता।',
        'Sarvam का AI इसके कुछ हिस्से पढ़ता है।',
        'पोस्ट किए वीडियो जाँच के बाद दिखते हैं।',
      ],
      yes: 'हाँ, भेजिए',
      no: 'अभी नहीं',
    },
  },
  tell: {
    prompt: 'ऐसे सुनाइए जैसे दोस्त को',
    startWith: (line: string) => `शुरू ऐसे कीजिए: “${line}”`,
    safe: 'आपके पोस्ट करने तक इसे कोई नहीं सुनेगा। भाषा कोई भी, मिली-जुली भी।',
    /** Where there is a keyboard. */
    space: 'स्पेस बार दबाकर भी बोल सकते हैं।',
    talk: 'बोलिए',
    done: 'हो गया',
    listening: 'सुन रहे हैं',
    easy: 'आराम से। रुकना भी ठीक है।',
    near: 'बात पूरी कर लीजिए',
    agree: { first: 'शुरू करने से पहले', yes: 'मंज़ूर है', no: 'अभी नहीं' },
    /** The first time someone tells a section of their own book. */
    ready: {
      title: 'आपकी बारी तैयार हो रही है',
      wait: 'पहली बार में थोड़ा समय लगता है।',
      readOnly: {
        part: ['यह हिस्सा आस्था से जुड़ा है।', 'इसलिए यहाँ यह सिर्फ़ पढ़ने के लिए है।'],
        book: ['यह किताब आस्था से जुड़ी है।', 'इसलिए यहाँ यह सिर्फ़ पढ़ने के लिए है।'],
      } satisfies Record<string, Says>,
      onlyFamily: ['यह हिस्सा सबके लिए नहीं है।', 'इसका वीडियो सिर्फ़ आपका परिवार देख सकेगा।'] satisfies Says,
      anyway: 'फिर भी सुनाइए',
      forgotten: ['Bolbo अब इस किताब को नहीं पहचानता।', 'इसे हटाइए, फिर दोबारा लाइए।'] satisfies Says,
    },
    trouble: {
      silent: ['कुछ सुनाई नहीं दिया।', 'फ़ोन पास लाकर फिर बोलिए।'],
      short: ['बात अभी शुरू ही हुई थी।', 'थोड़ा और सुनाइए, या इतना ही रखिए।'],
      interrupted: ['रिकॉर्डिंग बीच में रुक गई।', 'जो आपने कहा, वह हमारे पास है।'],
      lostEnd: ['आख़िर का हिस्सा छूट गया।', 'बाक़ी सब हमारे पास है।'],
    } satisfies Record<string, Says>,
    notPrepared: 'यह फ़ोन आवाज़ तैयार नहीं कर पाया।',
    stillHere: 'जो आपने कहा, वह अभी यहीं है।',
    use: 'इसी से बनाइए',
    again: 'फिर से सुनाइए',
    write: 'लिखकर सुनाइए',
    aloud: 'बोलकर सुनाइए',
    readByUs: 'इसे Bolbo की आवाज़ पढ़ेगी।',
    /** Before "type it instead". */
    noMic: {
      refused: 'माइक अभी बंद है।',
      blocked: 'माइक बंद है। फ़ोन की सेटिंग में चालू कीजिए।',
      missing: 'यहाँ माइक नहीं मिला।',
      busy: 'माइक किसी और ऐप के पास है।',
      unreadable: 'यह फ़ोन रिकॉर्डिंग नहीं खोल पाया।',
    } satisfies Record<MicProblem, string>,
  },
  /** Talking with someone from the book. */
  meet: {
    one: (name: string) => `${name} से बात कीजिए`,
    some: 'किरदारों से बात कीजिए',
    who: 'किससे बात करेंगे?',
    /** In a book of their own, the first time. */
    looking: 'देख रहे हैं, यहाँ कौन-कौन है',
    nobody: ['इस हिस्से में बात करने वाला कोई नहीं मिला।', 'थोड़ा और पढ़कर फिर देखिए।'] satisfies Says,
    wait: 'बस एक पल…',
    thinking: 'सोचने दीजिए…',
    mine: 'आप:',
    honest: 'यह AI की आवाज़ है। बातचीत कहीं नहीं रखी जाती।',
    agree:
      'मेरी उम्र 18 साल या उससे ज़्यादा है। जवाब के लिए मेरी आवाज़ और मेरे शब्द Sarvam AI को भेजे जाएँगे। Bolbo इन्हें नहीं रखता।',
    type: 'लिखकर बात कीजिए',
    aloud: 'बोलकर बात कीजिए',
    call: (number: string) => `${number} पर फ़ोन कीजिए`,
  },
  /** What they read comes back. */
  remember: {
    enter: 'आपको क्या याद है?',
    word: 'यहाँ इस शब्द का मतलब?',
    show: 'मतलब देखिए',
    knew: 'याद था',
    notYet: 'अभी नहीं',
    tell: 'आप ही बताइए',
    next: 'आगे चलिए',
    /** Undefined when it doesn't come back. */
    again: (days?: number) =>
      days === undefined ? '' : days === 1 ? 'यह सवाल कल फिर आएगा।' : `यह सवाल ${days} दिन बाद फिर आएगा।`,
    over: 'आज के लिए इतना ही।',
    later: 'थोड़ा भूलकर याद करने से बात देर तक याद रहती है।',
    none: 'पहले थोड़ा पढ़िए। फिर यहाँ उसी की बातें लौटेंगी।',
    toBooks: 'किताबें देखिए',
  },
  /** Photographing the pages of a paper book. */
  paper: {
    enter: 'काग़ज़ की किताब की फ़ोटो लीजिए',
    ask: 'पन्नों की फ़ोटो लीजिए',
    how: 'हर पन्ने की एक फ़ोटो, सीधी और रोशनी में।',
    language: 'किताब किस भाषा में है?',
    take: 'फ़ोटो लीजिए',
    more: 'एक और पन्ना',
    adding: 'फ़ोटो खुल रही है…',
    page: (n: number) => `पन्ना ${n}`,
    remove: (n: number) => `पन्ना ${n} हटाइए`,
    read: 'अब पढ़िए',
    reading: (n: number, of: number) => (of > 1 ? `पन्ना ${n}/${of} पढ़ा जा रहा है…` : 'पन्ना पढ़ा जा रहा है…'),
    noWords: (n: number) => `पन्ना ${n} पर शब्द नहीं दिखे। फिर से फ़ोटो लीजिए।`,
    noPhoto: 'यह फ़ोटो नहीं खुली। दूसरी लीजिए।',
    /** The title of a book whose pages have none. */
    named: (day: string) => `काग़ज़ के पन्ने, ${day}`,
    agree: {
      first: 'ये फ़ोटो पढ़ने के लिए भेजें?',
      lines: [
        'Sarvam का AI इनके शब्द पढ़ता है और फ़ोटो 8 दिन रखता है।',
        'Bolbo फ़ोटो नहीं रखता। किताब इसी फ़ोन पर रहती है।',
        'ऐसा पन्ना मत भेजिए जिस पर निजी बातें हों।',
      ],
      yes: 'हाँ, भेजिए',
      no: 'अभी नहीं',
    },
  },
  answer: {
    type: 'लिखकर बताइए',
    skip: 'रहने दीजिए',
    hint: 'एक चीज़ काफ़ी है',
    drawing: 'आपकी बात से चित्र बन रहा है',
    making: 'आपका वीडियो बन रहा है',
    notHeard: 'कुछ सुनाई नहीं दिया। फिर बोलिए।',
    onlyFamily: 'सिर्फ़ आपका परिवार सुनेगा',
  },
  video: {
    yours: 'आपका वीडियो',
    choosing: 'किसके लिए पोस्ट करें?',
    everyone: 'सब',
    family: 'सिर्फ़ परिवार',
    again: 'दोबारा बोलिए',
    saving: 'सहेजा जा रहा है…',
    posting: 'पोस्ट हो रहा है…',
    noWords: 'शब्द समझ नहीं आए। आवाज़ आपकी ही है।',
    onlyHere: 'वीडियो अभी सिर्फ़ इसी फ़ोन पर है।',
    held: ['पोस्ट हो गया।', 'हम एक बार देख लें, फिर सबको दिखेगा।'] satisfies Says,
  },
  watch: {
    feed: 'सुनाई हुई कहानियाँ',
    next: 'फिर क्या हुआ?',
    /** A whole tale was told. */
    readStory: 'यह कहानी पढ़िए',
    /** Beside the feed on a laptop. */
    ways: { back: 'पिछला', on: 'अगला' },
    nextVideo: 'अगला वीडियो',
    /** Whose video is next, and of which book. */
    nextIs: (name: string, book: string) => `आगे: ${name}, ${book}`,
    past: 'यह आपके पन्ने से आगे है।',
    follow: 'फ़ॉलो',
    following: 'फ़ॉलो किया',
    heart: 'दिल',
    /** `others` leaves out the person who is looking. */
    liked: (others: number) => (others ? `आप और ${others} ${others > 1 ? 'लोग' : 'और'}` : 'आप'),
    yourTurn: 'अब आपकी बारी',
    allSeen: 'अभी के लिए बस इतना ही',
    order: 'जिसे लोग पूरा देखें और पसंद करें, वह पहले आता है।',
    first: 'यहाँ पहली आवाज़ आपकी हो सकती है।',
    /** Beside a video of a book that someone brought. */
    closed: 'यह किताब सिर्फ़ इसके पाठक के पास है।',
    loading: 'कहानियाँ आ रही हैं',
    /** Under the name of a storyteller who is not a person. */
    ai: 'AI कहानीकार',
    typed: 'Bolbo की आवाज़ में',
    language: 'भाषा',
    readIn: 'किस भाषा में पढ़ेंगे?',
    asTold: 'जैसे सुनाया गया',
    translated: 'अनुवाद कंप्यूटर का',
    making: 'अनुवाद हो रहा है…',
    missing: 'अनुवाद अभी नहीं है',
    hearIn: 'किस भाषा में सुनेंगे?',
    realVoice: 'असली आवाज़',
    /** Of an AI storyteller: the voice and the words together. */
    watchIn: 'किस भाषा में देखेंगे?',
    /** The captions stay in the other language. */
    firstVoice: 'सिर्फ़ आवाज़ पहले वाली भाषा में',
    /** On the video, all the time that a made voice speaks. */
    likeness: (name: string, mine: boolean) => `AI की आवाज़, ${mine ? 'आप' : name} जैसी`,
    byAI: (name: string, mine: boolean) => `बाक़ी आवाज़ें AI बनाता है, ${mine ? 'आप' : name} जैसी।`,
    speaking: 'आवाज़ बन रही है। कुछ सेकंड लगेंगे।',
    noVoice: 'यह आवाज़ अभी नहीं बन पाई। थोड़ी देर बाद फिर कोशिश कीजिए।',
    allow: 'इसकी इजाज़त दीजिए',
    forbid: 'बंद कीजिए और वे आवाज़ें हटाइए',
    more: 'और',
    send: 'भेजिए',
    copied: 'लिंक कॉपी हो गया',
    musicOff: 'संगीत बंद कीजिए',
    musicOn: 'संगीत चालू कीजिए',
    report: 'शिकायत कीजिए',
    remove: 'हटाइए',
    sure: { report: 'क्या इसे यहाँ नहीं होना चाहिए?', remove: 'इसे हमेशा के लिए हटा दें?' },
    yes: { report: 'हाँ, मत दिखाइए', remove: 'हाँ, हटा दीजिए' },
    no: 'रहने दीजिए',
  },
  /** Several parts of a book, told by one person, one after the other. */
  film: {
    enter: (parts: number) => `पूरी फ़िल्म देखिए: ${parts} भाग`,
    play: 'फ़िल्म चलाइए',
    by: (name: string) => `${name} की ज़ुबानी`,
    length: (parts: number, minutes: number) => `${parts} भाग, ${minutes} मिनट`,
    parts: (n: number) => `${n} भाग`,
    allParts: 'फ़िल्म के भाग',
    readPart: 'यह भाग पढ़िए',
    read: 'अब ख़ुद पढ़िए',
    again: 'फिर से देखिए',
    end: 'समाप्त',
    /** The book goes on, and nobody has told that. */
    soFar: 'यहाँ तक की कहानी',
    writer: (name: string) => `कहानी: ${name}`,
    teller: (name: string) => `सुनाया: ${name}`,
    yours: (title: string) => `${title}: आपकी फ़िल्म`,
    shelf: 'पूरी कहानी देखिए',
  },
  me: {
    title: 'मेरी कहानियाँ',
    none: 'अभी आपकी कोई कहानी नहीं है।',
    /** What became of the part they told last. */
    news: {
      told: (part: string) => `${part} सुना दिया।`,
      notPosted: (part: string) => `${part} अभी पोस्ट नहीं हुआ।`,
      checking: (part: string) => `${part} जाँच के बाद सबको दिखेगा।`,
      hidden: (part: string) => `${part} अब सिर्फ़ आपको दिखता है।`,
    },
    /** `fan` is the newest person with a name who liked it. `others` leaves them out. */
    liked: (part: string, others: number, fan?: string) => {
      const people = others > 1 ? `${others} लोगों` : 'किसी';
      const who = fan ? `${fan}${others ? ` और ${others > 1 ? people : '1 और'}` : ''}` : people;
      return `${who} को आपका ${part} पसंद आया`;
    },
    waiting: (people: number, part: string) =>
      `${people > 1 ? `${people} लोगों` : 'किसी'} को ${part} का इंतज़ार है`,
    /** The same, on a tile. */
    short: {
      notPosted: 'अभी पोस्ट नहीं हुआ',
      checking: 'जाँच हो रही है',
      hidden: 'सिर्फ़ आपको दिखता है',
      hearts: (n: number) => `${n} दिल`,
    },
    yourAnswer: 'आपका जवाब',
    others: 'औरों से सुनिए',
    you: 'आप',
    delete: 'मिटा दीजिए',
    deleteAll: 'सब कुछ मिटा दीजिए',
    keep: 'रहने दीजिए',
    wait: 'एक पल…',
    sure: { what: 'यह कहानी मिटा दें?', now: 'आवाज़, शब्द और चित्र तुरंत मिट जाएँगे।' },
    sureAll: {
      what: 'सब कुछ मिटा दें?',
      now: 'आपकी कहानियाँ, आवाज़, चित्र, घरवालों के जवाब और हमें भेजी हुई किताबें तुरंत मिट जाएँगी। नाम और दिल हमारे बैकअप से 30 दिन में हटेंगे।',
    },
  },
  family: {
    title: 'आपका परिवार',
    who: 'यह सिर्फ़ उन्हें दिखेगा जिनके पास लिंक है',
    /** When there is more than one video: one link opens them all. */
    whoAll: 'ये सब सिर्फ़ उन्हें दिखेंगे जिनके पास लिंक है',
    send: 'परिवार को भेजिए',
    message: 'मेरी आवाज़ में एक कहानी सुनिए, और आप भी बताइए:',
    copied: 'लिंक कॉपी हो गया। अब परिवार को भेजिए।',
    none: {
      what: 'अभी परिवार को कुछ नहीं भेजा।',
      now: 'कहानी सुनाइए और “सिर्फ़ परिवार” चुनिए। वे भी अपनी आवाज़ में जवाब दे सकते हैं।',
    },
    newLink: 'नया लिंक',
    sureNew: {
      what: 'नया लिंक बनाएँ?',
      now: 'पुराना लिंक बंद हो जाएगा, और उससे जुड़े लोगों को कुछ नहीं दिखेगा। उनके जवाब रहेंगे।',
    },
    renewed: 'पुराना लिंक बंद है। अब नया भेजिए।',
    asks: (name: string) => `${name} का सवाल`,
    join: 'आप भी बताइए',
    oldLink: { what: 'यह लिंक अब नहीं खुलता।', now: 'जिन्होंने भेजा, उनसे नया लिंक माँगिए।' },
    empty: { what: 'यहाँ अभी कोई वीडियो नहीं है।', now: 'थोड़ी देर बाद यही लिंक फिर खोलिए।' },
  },
};

const en: typeof hi = {
  close: 'Close',
  places: { books: 'Books', watch: 'Watch', me: 'You' },
  otherLang: 'हिन्दी',
  part: (n) => `Part ${n}`,
  chapter: (n) => `Chapter ${n}`,
  minutes: (n) => `${n} min`,
  readIt: (what) => `Read ${what}`,

  name: { ask: 'Post as', ok: 'OK' },
  tapToType: 'Tap here to type',
  room: (left) => (left < 0 ? `Too long by ${-left}. Make it a little shorter.` : `Letters left: ${left}.`),
  trouble: {
    again: 'Try again',
    offline: ['You’re offline.', 'We’ll carry on from here once you’re back.'],
    bad: ['That didn’t work.', 'Please try once more.'],
    gone: ['This isn’t here any more.', 'There are other tellings to hear.'],
    day: ['You’ve told five today.', 'Tell more tomorrow. Watching is always open.'],
    full: ['Bolbo is full for today.', 'Tell yours tomorrow. Watching is always open.'],
    books: ['Bolbo has three of your books.', 'Remove one, then tell this one.'],
    busy: ['Too many people at once.', 'Try again in a minute.'],
    resting: ['Bolbo’s AI is resting.', 'Its credits are used up for now. You can still read and watch.'],
    failed: ['Something got stuck.', 'Please try once more.'],
    reported: ['Thank you. We’ll look at it.', 'There are other tellings to hear.'],
  },

  open: {
    what: 'Read a book, tell it your way. Your voice becomes a puppet video.',
    chooseLang: 'Choose your language',
    ask: 'Read a story, or watch one?',
    read: 'Read a book',
    watch: 'Watch',
  },
  shelf: {
    what: 'Read whole books in 11 languages.',
    start: 'Start here',
    more: 'More books',
    short: 'Short, in 2-minute parts',
    hours: (n) => `${n} hours`,
    ownWords: (writer) => `In ${writer}’s own words`,
    bring: 'Bring your own book',
    drop: 'Drop your book here',
    stays: 'An EPUB file. It stays on this phone.',
    opening: 'Opening your book…',
    refused: {
      'not-epub': 'This isn’t an EPUB. Choose another file.',
      locked: 'This one is locked. Bring an unlocked one.',
      'no-words': 'We found no words to read in it.',
      'too-big': 'It’s too big. Bring a smaller one.',
      broken: 'This file is damaged. Choose another one.',
      'not-kept': 'This phone couldn’t keep the book.',
    },
    remove: 'Remove',
    sure: {
      what: (title) => `Remove “${title}”?`,
      now: 'The book and your marks leave this phone.',
      sent: 'Bolbo’s copy goes too. Your videos stay.',
      yes: 'Yes, remove it',
      no: 'Keep it',
    },
  },
  read: {
    tellIt: 'Now you tell it',
    hear: (name, part) => `Hear ${name} tell ${part}`,
    startOver: 'Read it from the start',
    arrived: 'The video told it up to here.',
    toldThis: 'The video told this story.',
    inOwnLang: 'Read it in English',
    alsoInOwn: 'You can read this book in English too.',
    asItIs: 'Read it as it is',
    yourPage: 'Go to your page',
    goOn: 'Read on',
    welcomeBack: 'You read up to here last time.',
    soFar: 'The story so far',
    lookingBack: 'Turning back the pages…',
    hearAgain: 'Hear it again',
    ask: 'Ask the book',
    askShort: 'Ask',
    onlyRead: 'It answers only from pages you’ve read.',
    whoIs: (name) => `Who is ${name}?`,
    notYet: 'The pages so far don’t say.',
    askMore: 'Ask something else',
    noPage: 'There is no such page.',

    contents: 'Contents',
    translate: 'Translate',
    letters: 'Text',
    bookmark: 'Bookmark',
    listen: 'Listen',
    youRead: 'You read',
    readAloud: 'Read this page aloud',
    fromLit: 'Read from the lit word.',
    agree:
      'I’m 18 or older. While I read, my voice will be sent to Sarvam AI, so that the words light up. Bolbo doesn’t keep it.',
    pause: 'Pause',
    fromHere: 'Listen from here',
    pace: (times) => `Speed ${times}`,
    page: (n, of) => `Page ${n} of ${of}`,
    back: 'Page back',
    on: 'Next page',
    turnIn: (minutes) => `Your turn in ${minutes} min`,
    chapterEndsIn: (minutes) => `${minutes} min left in this chapter`,
    yourTurn: 'Your turn',
    makesVideo: 'Tell it your way. It becomes a puppet video.',
    chapterEnd: 'End of the chapter',
    bookEnd: 'The end',

    highlight: 'Highlight',
    colours: { haldi: 'Yellow', guava: 'Pink', parrot: 'Green', monsoon: 'Blue' },
    unmark: 'Remove',
    translateIt: 'Translate sentence',
    original: 'Original sentence',
    whole: 'Select the sentence',
    meaning: (word) => `What is “${word}”?`,
    also: 'In your language too',
    translated: 'Translated by Bolbo',
    translating: 'Translating…',
    looking: 'Looking…',

    chapters: 'Chapters',
    marks: 'My highlights',
    noMarks: ['Hold and drag across words, then pick a colour.', 'Your highlights and bookmarks wait here.'],
    hint: {
      title: 'How to read here',
      touch: [
        ['Tap a word', 'to see what it means'],
        ['Hold and drag', 'to highlight or translate'],
        ['Swipe', 'or tap an edge to turn the page'],
      ],
      mouse: [
        ['Click a word', 'to see what it means'],
        ['Drag across words', 'to highlight or translate'],
        ['Press an arrow', 'to turn the page'],
      ],
      ok: 'Got it',
    },
    tellNow: 'Tell it now',
    size: 'Letter size',
    sizes: ['Small', 'Normal', 'Large', 'Largest'],
    letter: 'A',
    pageLang: 'Read in',
    light: 'Light',
    day: 'Day',
    night: 'Night',

    send: {
      first: 'Send this book to Bolbo?',
      lines: [
        'Telling, listening, talking and translating need its text.',
        'No other reader can open it.',
        'Sarvam’s AI reads parts of it.',
        'Videos you post wait for a check.',
      ],
      yes: 'Yes, send it',
      no: 'Not now',
    },
  },
  tell: {
    prompt: 'Tell it like you’d tell a friend',
    startWith: (line) => `Start with: “${line}”`,
    safe: 'Nobody hears this until you post it. Mix any languages.',
    space: 'You can also press the space bar.',
    talk: 'Talk',
    done: 'Done',
    listening: 'Listening',
    easy: 'Take your time. Pauses are fine.',
    near: 'Finish your thought',
    agree: { first: 'Before you start', yes: 'I agree', no: 'Not now' },
    ready: {
      title: 'Getting your turn ready',
      wait: 'The first time takes a moment.',
      readOnly: {
        part: ['This part is about faith.', 'So here it’s only for reading.'],
        book: ['This book is about faith.', 'So here it’s only for reading.'],
      },
      onlyFamily: ['This part isn’t for everyone.', 'Only your family can see your video.'],
      anyway: 'Tell it anyway',
      forgotten: ['Bolbo doesn’t know this book any more.', 'Remove it, then bring it again.'],
    },
    trouble: {
      silent: ['We couldn’t hear anything.', 'Bring the phone closer and try again.'],
      short: ['You had only just started.', 'Tell a little more, or keep this much.'],
      interrupted: ['The recording stopped in the middle.', 'We still have what you said.'],
      lostEnd: ['This phone missed the very end.', 'We have all the rest.'],
    },
    notPrepared: 'This phone couldn’t prepare your voice.',
    stillHere: 'What you said is still here.',
    use: 'Make it from this',
    again: 'Tell it again',
    write: 'Type it instead',
    aloud: 'Say it aloud',
    readByUs: 'Bolbo’s voice will read it.',
    noMic: {
      refused: 'The microphone is off for now.',
      blocked: 'The microphone is off. Allow it in settings.',
      missing: 'We found no microphone here.',
      busy: 'Another app is using the microphone.',
      unreadable: 'This phone couldn’t open its recording.',
    },
  },
  meet: {
    one: (name) => `Talk with ${name}`,
    some: 'Talk with the characters',
    who: 'Who would you like to talk with?',
    looking: 'Looking who is here',
    nobody: ['We found nobody to talk with here.', 'Read a little more and look again.'] satisfies Says,
    wait: 'One moment…',
    thinking: 'Let me think…',
    mine: 'You:',
    honest: 'An AI voice. This talk isn’t kept.',
    agree:
      'I’m 18 or older. My voice and my words will be sent to Sarvam AI to get an answer. Bolbo doesn’t keep them.',
    type: 'Type instead',
    aloud: 'Talk instead',
    call: (number) => `Call ${number}`,
  },
  remember: {
    enter: 'What do you remember?',
    word: 'What does this word mean here?',
    show: 'Show the meaning',
    knew: 'I knew it',
    notYet: 'Not yet',
    tell: 'You tell me',
    next: 'Go on',
    again: (days) =>
      days === undefined ? '' : days === 1 ? 'This comes back tomorrow.' : `This comes back in ${days} days.`,
    over: 'That’s all for today.',
    later: 'Forgetting a little and remembering again makes it stay.',
    none: 'Read a little first. Then it comes back here.',
    toBooks: 'See the books',
  },
  paper: {
    enter: 'Photograph a paper book',
    ask: 'Photograph its pages',
    how: 'One photo for each page, straight and in good light.',
    language: 'Which language is it in?',
    take: 'Take a photo',
    more: 'One more page',
    adding: 'Opening your photo…',
    page: (n) => `Page ${n}`,
    remove: (n) => `Remove page ${n}`,
    read: 'Now read it',
    reading: (n, of) => (of > 1 ? `Reading page ${n} of ${of}…` : 'Reading your page…'),
    noWords: (n) => `We saw no words on page ${n}. Take it again.`,
    noPhoto: 'This photo didn’t open. Take another one.',
    named: (day) => `Paper pages, ${day}`,
    agree: {
      first: 'Send these photos to be read?',
      lines: [
        'Sarvam’s AI reads the words, and keeps the photos for 8 days.',
        'Bolbo keeps no photo. The book stays on this phone.',
        'Don’t send a page with anything private on it.',
      ],
      yes: 'Yes, send them',
      no: 'Not now',
    },
  },
  answer: {
    type: 'Type it',
    skip: 'Skip',
    hint: 'One thing is enough',
    drawing: 'Drawing it now',
    making: 'Making your video',
    notHeard: 'We couldn’t hear that. Try again.',
    onlyFamily: 'Only your family will hear this',
  },
  video: {
    yours: 'Your video',
    choosing: 'Post it for',
    everyone: 'Everyone',
    family: 'Only family',
    again: 'Record it again',
    saving: 'Saving it…',
    posting: 'Posting it…',
    noWords: 'No captions this time. The voice is yours.',
    onlyHere: 'Your video is only on this phone.',
    held: ['It’s posted.', 'We’ll take a look, then everyone sees it.'],
  },
  watch: {
    feed: 'Tellings',
    next: 'What happened next?',
    readStory: 'Read this story',
    ways: { back: 'Previous', on: 'Next' },
    nextVideo: 'Next video',
    nextIs: (name, book) => `Next: ${name}, ${book}`,
    past: 'This goes past your page.',
    follow: 'Follow',
    following: 'Following',
    heart: 'Heart',
    liked: (others) => (others ? `You and ${others} other${others > 1 ? 's' : ''}` : 'You'),
    yourTurn: 'Your turn',
    allSeen: 'That’s all for now',
    order: 'What people finish and like comes first.',
    first: 'The first voice here can be yours.',
    closed: 'Only its reader has this book.',
    loading: 'The stories are on their way',
    ai: 'AI storyteller',
    typed: 'Read by Bolbo’s voice',
    language: 'Language',
    readIn: 'Read the words in',
    asTold: 'As it was told',
    translated: 'Translated by computer',
    making: 'Translating…',
    missing: 'No translation yet',
    hearIn: 'Hear it in',
    realVoice: 'The real voice',
    watchIn: 'Watch it in',
    firstVoice: 'Only the voice as it was told',
    likeness: (name, mine) => `AI voice, like ${mine ? 'yours' : `${name}’s`}`,
    byAI: (name, mine) => `AI makes the other voices, to sound like ${mine ? 'you' : name}.`,
    speaking: 'Making the voice. It takes a few seconds.',
    noVoice: 'That voice couldn’t be made now. Try again later.',
    allow: 'Allow it',
    forbid: 'Stop it, and delete those voices',
    more: 'More',
    send: 'Send it',
    copied: 'Link copied',
    musicOff: 'Turn music off',
    musicOn: 'Turn music on',
    report: 'Report it',
    remove: 'Delete it',
    sure: { report: 'Should this not be here?', remove: 'Delete this for good?' },
    yes: { report: 'Yes, hide it', remove: 'Yes, delete it' },
    no: 'Leave it',
  },
  film: {
    enter: (parts) => `Watch all ${parts} parts as a film`,
    play: 'Play the film',
    by: (name) => `As told by ${name}`,
    length: (parts, minutes) => `${parts} parts, ${minutes} min`,
    parts: (n) => `${n} parts`,
    allParts: 'Parts of the film',
    readPart: 'Read this part',
    read: 'Now read it yourself',
    again: 'Watch again',
    end: 'The end',
    soFar: 'The story so far',
    writer: (name) => `Story: ${name}`,
    teller: (name) => `Told by: ${name}`,
    yours: (title) => `${title}: your film`,
    shelf: 'Watch a whole story',
  },
  me: {
    title: 'Your stories',
    none: 'You haven’t told a story yet.',
    news: {
      told: (part) => `${part} is told.`,
      notPosted: (part) => `${part} isn’t posted yet.`,
      checking: (part) => `${part} goes up after a check.`,
      hidden: (part) => `Only you can see ${part} now.`,
    },
    liked: (part, others, fan) => {
      const people = others > 1 ? `${others} people` : 'Someone';
      const who = fan ? `${fan}${others ? ` and ${others} other${others > 1 ? 's' : ''}` : ''}` : people;
      return `${who} liked your ${part}`;
    },
    waiting: (people, part) =>
      people > 1 ? `${people} people are waiting for ${part}` : `Someone is waiting for ${part}`,
    short: {
      notPosted: 'Not posted yet',
      checking: 'Being checked',
      hidden: 'Only you can see it',
      hearts: (n) => (n > 1 ? `${n} hearts` : '1 heart'),
    },
    yourAnswer: 'Your answer',
    others: 'Hear others tell it',
    you: 'You',
    delete: 'Delete',
    deleteAll: 'Delete everything',
    keep: 'Keep it',
    wait: 'One moment…',
    sure: { what: 'Delete this telling?', now: 'The voice, words and drawing go at once.' },
    sureAll: {
      what: 'Delete everything you told?',
      now: 'Your tellings, voice, drawings, your family’s answers and any books you sent us go at once. Your name and hearts leave our backups within 30 days.',
    },
  },
  family: {
    title: 'Your family',
    who: 'Only people with the link can watch',
    whoAll: 'Only people with the link can watch these',
    send: 'Send to family',
    message: 'Hear me tell a story, then answer too:',
    copied: 'Link copied. Now send it to family.',
    none: {
      what: 'Nothing sent to family yet.',
      now: 'Tell a story and choose “Only family”. They can answer in their own voice.',
    },
    newLink: 'New link',
    sureNew: {
      what: 'Make a new link?',
      now: 'The old one stops working, and whoever came with it can’t watch any more. Their answers stay.',
    },
    renewed: 'The old link is closed. Send this one.',
    asks: (name) => `${name} asks`,
    join: 'Answer too',
    oldLink: { what: 'This link doesn’t open any more.', now: 'Ask whoever sent it for a new one.' },
    empty: { what: 'There’s no video here yet.', now: 'Open this link again in a while.' },
  },
};

export type Words = typeof hi;

/** What is a phone in the words above is a computer for whoever has a mouse. */
const ON_COMPUTER: [RegExp, string][] = [
  [/फ़ोन पास लाकर/g, 'माइक के पास आकर'],
  [/फ़ोन/g, 'कंप्यूटर'],
  [/Bring the phone closer/g, 'Come closer to the microphone'],
  [/\bphone\b/g, 'computer'],
];
const isComputer =
  typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

function onComputer<T>(said: T): T {
  if (typeof said === 'string')
    return ON_COMPUTER.reduce((line, [from, to]) => line.replace(from, to), said as string) as T;
  if (Array.isArray(said)) return said.map(onComputer) as T;
  if (said === null || typeof said !== 'object') return said;
  return Object.fromEntries(Object.entries(said).map(([name, part]) => [name, onComputer(part)])) as T;
}

export const words: Record<Lang, Words> = isComputer ? onComputer({ hi, en }) : { hi, en };

/** What a language calls itself. */
export const languageName = (lang: string): string =>
  isLanguage(lang)
    ? LANGUAGES[lang].own
    : (new Intl.DisplayNames([lang], { type: 'language' }).of(lang) ?? lang);
