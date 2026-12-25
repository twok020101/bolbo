import type { Refusal } from '../shared/api.ts';
import type { Lang } from '../shared/story.ts';
import type { MicProblem } from './audio/recorder.ts';

/** What happened, and then what is safe or what to do now. */
export type Says = [what: string, now: string];
type Trouble = { again: string } & Record<Refusal | 'offline', Says>;

/**
 * Every word that Bolbo itself says, in both languages. The stories' own words are in stories/.
 * Eight words or fewer, always आप, never guessing whether someone is a man or a woman.
 */
const hi = {
  close: 'बंद कीजिए',
  places: { read: 'पढ़िए', watch: 'देखिए', me: 'मैं' },
  /** The other language, in its own letters. */
  otherLang: 'English',
  part: (n: number) => `भाग ${n}`,
  readPart: (n: number) => `भाग ${n} पढ़िए`,

  name: { ask: 'किस नाम से पोस्ट करें?', ok: 'ठीक है' },
  /** What happened, and then what to do now. For every reason in Refusal, and for no connection. */
  trouble: {
    again: 'फिर कोशिश कीजिए',
    offline: ['इंटरनेट नहीं चल रहा।', 'आते ही यहीं से आगे बढ़ेंगे।'],
    bad: ['यह हो नहीं पाया।', 'एक बार फिर कोशिश कीजिए।'],
    gone: ['यह अब यहाँ नहीं है।', 'बाक़ी कहानियाँ आपका इंतज़ार कर रही हैं।'],
    day: ['आज की पाँच कहानियाँ हो गईं।', 'कल फिर सुनाइए। देखना हमेशा खुला है।'],
    full: ['Bolbo आज के लिए भर गया।', 'कल फिर सुनाइए। देखना हमेशा खुला है।'],
    busy: ['अभी बहुत लोग बोल रहे हैं।', 'एक मिनट बाद फिर कोशिश कीजिए।'],
    failed: ['कुछ अटक गया।', 'एक बार फिर कोशिश कीजिए।'],
  } satisfies Trouble,

  read: {
    chooseLang: 'अपनी भाषा चुनिए',
    tellIt: 'अब आप सुनाइए',
    hear: (name: string, n: number) => `${name} से भाग ${n} सुनिए`,
    startOver: 'शुरू से पढ़िए',
    other: (title: string) => `${title} पढ़िए`,
    noPage: 'यह पन्ना यहाँ नहीं है।',
  },
  tell: {
    prompt: 'ऐसे सुनाइए जैसे दोस्त को',
    startWith: (line: string) => `शुरू ऐसे कीजिए: “${line}”`,
    safe: 'आपके पोस्ट करने तक इसे कोई नहीं सुनेगा। भाषा कोई भी, मिली-जुली भी।',
    talk: 'बोलिए',
    done: 'हो गया',
    listening: 'सुन रहे हैं',
    easy: 'आराम से। रुकना भी ठीक है।',
    near: 'बात पूरी कर लीजिए',
    agree: { first: 'शुरू करने से पहले', yes: 'मंज़ूर है', no: 'अभी नहीं' },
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
      blocked: 'माइक बंद है। फ़ोन की सेटिंग में चालू कीजिए।',
      missing: 'यहाँ माइक नहीं मिला।',
      busy: 'माइक किसी और ऐप के पास है।',
      unreadable: 'यह फ़ोन रिकॉर्डिंग नहीं खोल पाया।',
    } satisfies Record<MicProblem, string>,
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
    nextVideo: 'अगला वीडियो',
    follow: 'फ़ॉलो',
    following: 'फ़ॉलो किया',
    heart: 'दिल',
    /** `others` leaves out the person who is looking. */
    liked: (others: number) => (others ? `आप और ${others} लोग` : 'आप'),
    yourTurn: 'अब आपकी बारी',
    allSeen: 'अभी के लिए बस इतना ही',
    order: 'जो सबसे ज़्यादा पसंद आए, वही सबसे पहले दिखता है।',
  },
  me: {
    title: 'मेरी कहानियाँ',
    none: 'अभी आपकी कोई कहानी नहीं है।',
    told: (n: number) => `भाग ${n} सुना दिया।`,
    notPosted: (n: number) => `भाग ${n} अभी पोस्ट नहीं हुआ।`,
    others: 'औरों से सुनिए',
    you: 'आप',
  },
  family: {
    title: 'आपका परिवार',
    who: 'यह सिर्फ़ उन्हें दिखेगा जिनके पास लिंक है',
    send: 'परिवार को भेजिए',
    asks: (name: string) => `${name} का सवाल`,
    join: 'आप भी बताइए',
  },
};

const en: typeof hi = {
  close: 'Close',
  places: { read: 'Read', watch: 'Watch', me: 'You' },
  otherLang: 'हिन्दी',
  part: (n) => `Part ${n}`,
  readPart: (n) => `Read Part ${n}`,

  name: { ask: 'Post as', ok: 'OK' },
  trouble: {
    again: 'Try again',
    offline: ['You’re offline.', 'We’ll carry on from here once you’re back.'],
    bad: ['That didn’t work.', 'Please try once more.'],
    gone: ['This isn’t here any more.', 'There are other tellings to hear.'],
    day: ['You’ve told five today.', 'Tell more tomorrow. Watching is always open.'],
    full: ['Bolbo is full for today.', 'Tell yours tomorrow. Watching is always open.'],
    busy: ['Too many people at once.', 'Try again in a minute.'],
    failed: ['Something got stuck.', 'Please try once more.'],
  },

  read: {
    chooseLang: 'Choose your language',
    tellIt: 'Now you tell it',
    hear: (name, n) => `Hear ${name} tell Part ${n}`,
    startOver: 'Read it from the start',
    other: (title) => `Read ${title}`,
    noPage: 'There is no such page.',
  },
  tell: {
    prompt: 'Tell it like you’d tell a friend',
    startWith: (line) => `Start with: “${line}”`,
    safe: 'Nobody hears this until you post it. Mix any languages.',
    talk: 'Talk',
    done: 'Done',
    listening: 'Listening',
    easy: 'Take your time. Pauses are fine.',
    near: 'Finish your thought',
    agree: { first: 'Before you start', yes: 'I agree', no: 'Not now' },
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
      blocked: 'The microphone is off. Allow it in settings.',
      missing: 'We found no microphone here.',
      busy: 'Another app is using the microphone.',
      unreadable: 'This phone couldn’t open its recording.',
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
    next: 'Phir kya hua?',
    nextVideo: 'Next video',
    follow: 'Follow',
    following: 'Following',
    heart: 'Heart',
    liked: (others) => (others ? `You and ${others} others` : 'You'),
    yourTurn: 'Your turn',
    allSeen: 'That’s all for now',
    order: 'The most-liked telling comes first.',
  },
  me: {
    title: 'Your stories',
    none: 'You haven’t told a story yet.',
    told: (n) => `Part ${n} is told.`,
    notPosted: (n) => `Part ${n} isn’t posted yet.`,
    others: 'Hear others tell it',
    you: 'You',
  },
  family: {
    title: 'Your family',
    who: 'Only people with the link can watch',
    send: 'Send to family',
    asks: (name) => `${name} asks`,
    join: 'Answer too',
  },
};

export const words: Record<Lang, typeof hi> = { hi, en };
export type Words = typeof hi;
