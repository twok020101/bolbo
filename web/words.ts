import type { Refusal } from '../shared/api.ts';
import type { Lang } from '../shared/story.ts';

/** What happened, and what to do now. */
type News = [what: string, now: string];
type Trouble = { again: string } & Record<Refusal | 'offline', News>;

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
    tellIt: 'अब आप सुनाइए',
    hear: (name: string, n: number) => `${name} से भाग ${n} सुनिए`,
    startOver: 'शुरू से पढ़िए',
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
  },
  answer: {
    type: 'लिखकर बताइए',
    skip: 'रहने दीजिए',
    ok: 'ठीक है',
    hint: 'एक चीज़ काफ़ी है',
    drawing: 'आपकी बात से चित्र बन रहा है',
    onlyFamily: 'सिर्फ़ आपका परिवार सुनेगा',
  },
  video: {
    yours: 'आपका वीडियो',
    who: 'किसके लिए पोस्ट करें?',
    everyone: 'सब',
    family: 'सिर्फ़ परिवार',
    again: 'दोबारा बोलिए',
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
    first: 'यहाँ पहली आवाज़ आपकी हो सकती है।',
    loading: 'कहानियाँ आ रही हैं',
    typed: 'Bolbo की आवाज़ में',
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
    reported: ['शुक्रिया। हम इसे देखेंगे।', 'बाक़ी कहानियाँ आपका इंतज़ार कर रही हैं।'] satisfies News,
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
    tellIt: 'Now you tell it',
    hear: (name, n) => `Hear ${name} tell Part ${n}`,
    startOver: 'Read it from the start',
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
  },
  answer: {
    type: 'Type it',
    skip: 'Skip',
    ok: 'OK',
    hint: 'One thing is enough',
    drawing: 'Drawing it now',
    onlyFamily: 'Only your family will hear this',
  },
  video: {
    yours: 'Your video',
    who: 'Post it for',
    everyone: 'Everyone',
    family: 'Only family',
    again: 'Record it again',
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
    first: 'The first voice here can be yours.',
    loading: 'The stories are on their way',
    typed: 'Read by Bolbo’s voice',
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
    reported: ['Thank you. We’ll look at it.', 'There are other tellings to hear.'],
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
