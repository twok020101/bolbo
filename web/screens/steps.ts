import type { Refusal } from '../../shared/api.ts';
import { TALK, TALK_IN_ALL } from '../../shared/limits.ts';
import type { Telling } from '../../shared/telling.ts';
import { ApiError } from '../api.ts';
import type { Ending, MicProblem, Recorder, Take } from '../audio/recorder.ts';
import type { Said, sendTelling } from '../audio/send.ts';

/** What the screen for telling decides, apart from how it looks. Every time is in seconds. */

/** What they said to the question. Nothing when they skipped it. */
export type Answered = { said?: Said };
export type SendingTelling = ReturnType<typeof sendTelling>;

/** 'notPrepared': this phone could not clean the voice. */
export type Stopped = Exclude<Refusal, Over> | 'notPrepared';
type Over = 'day' | 'full';

export type Step =
  /** Only for a book of their own. */
  | { at: 'prepare' }
  /** `fold`: they come from the page, which folds into the kite. */
  | { at: 'talk'; fold?: boolean }
  /** `why` is set when the microphone is the reason. Then there was no tap. */
  | { at: 'type'; why?: MicProblem }
  /** Nobody was heard. */
  | { at: 'silent' }
  /** Recorded, but they may want to tell it again. */
  | { at: 'kept'; take: Take; flaw: Flaw }
  /** The telling is sent behind the question. `answered` is set when this is another try. */
  | { at: 'question'; said: Said; answered?: Answered }
  | { at: 'video'; said: Said; answered: Answered; telling: Telling; sending: SendingTelling }
  /** The video could not be made. What they said is still here, for another try. */
  | { at: 'stopped'; why: Stopped; said: Said; answered?: Answered }
  /** Their five tellings, or Bolbo's money for today, are used up. */
  | { at: 'over'; why: Over };

/** What they said is only in this phone's memory, and nothing is sending it. */
export const isOnlyHere = ({ at }: Step): boolean => at === 'kept' || at === 'stopped';

export type Flaw = 'short' | 'interrupted' | 'lostEnd';

/** Less talking than this is a cough. */
const SILENT = 0.5;
/** Less talking than this is hardly a telling. */
const SHORT = 4;

/** `said` is how many seconds they talked. */
export function afterTalking(take: Take, said: number, ending?: Ending): Step {
  if (said < SILENT) return { at: 'silent' };
  if (ending === 'interrupted') return { at: 'kept', take, flaw: 'interrupted' };
  if (take.lostEnd) return { at: 'kept', take, flaw: 'lostEnd' };
  if (said < SHORT) return { at: 'kept', take, flaw: 'short' };
  return { at: 'question', said: take };
}

/** Too little for an answer too. */
export const isHeard = (said: number) => said >= SILENT;

/** Why there is no video. A lost connection is never the reason, because it is waited out. */
export function afterFailing(error: unknown, said: Said, answered?: Answered): Step {
  const why = error instanceof ApiError && error.why !== 'offline' ? error.why : 'notPrepared';
  return why === 'day' || why === 'full' ? { at: 'over', why } : { at: 'stopped', why, said, answered };
}

/** Speech to text found nothing in it: the voice plays over the scenes in story order. */
export const hasNoWords = ({ words }: Telling) => words.every(({ w }) => !w);

/* While they talk */

/** This long before the end, they are asked to finish their thought. */
const NEAR = 8;
/** After this much quiet, a picture from the story helps them on. */
const QUIET = 4;

export type Help = { near: boolean; hint: 'no' | 'shown' | 'gone' };
export const NO_HELP: Help = { near: false, hint: 'no' };

/** Watches a recording. The picture comes once, and goes when the voice is back. */
export function newHelper() {
  let help = NO_HELP;
  let lastHeard = 0;
  return ({ said, total, talking }: Pick<Recorder, 'said' | 'total' | 'talking'>): Help => {
    if (talking()) lastHeard = total;
    const near = said > TALK - NEAR || total > TALK_IN_ALL - NEAR;
    const quiet = total - lastHeard > QUIET;
    const hint = help.hint === 'no' && quiet ? 'shown' : help.hint === 'shown' && !quiet ? 'gone' : help.hint;
    if (near !== help.near || hint !== help.hint) help = { near, hint };
    return help;
  };
}
