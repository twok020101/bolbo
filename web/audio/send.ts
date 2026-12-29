import type { Heard, MakeTelling } from '../../shared/api.ts';
import { CONSENT } from '../../shared/consent.ts';
import { ANSWER_PIECE, TAIL } from '../../shared/limits.ts';
import type { Cast, Telling, Thing } from '../../shared/telling.ts';
import { ApiError, api } from '../api.ts';
import { openCleaner, type Piece } from './clean.ts';
import { newDelivery } from './deliver.ts';
import type { Take } from './recorder.ts';
import { decode, type Sound } from './sound.ts';

/** What someone said into the microphone, or typed instead. */
export type Said = Take | string;

export type Sending = {
  id: string;
  /**
   * The telling, with this phone's own copy of the voice, so it can play at once. When it can't be made, this
   * rejects with an ApiError that says why. Any other error means that this phone could not clean the voice.
   */
  finished: Promise<Telling>;
  /** The voice is on the server. Only now can the telling be shared. */
  saved: Promise<void>;
  /** For the last scene. Undefined when the answer named nothing that can be drawn. */
  drawn: Promise<Thing | undefined>;
  /** Stops everything and frees the memory, when they leave or tell it again. */
  cancel(): void;
};

type Listener = {
  /** The connection was lost, or is back. What is missing is sent again by itself. */
  onOffline: (offline: boolean) => void;
};

/** Sends a telling while the question is on screen. Call `answer` once: with nothing when they skip. */
export function sendTelling({
  story,
  part,
  said,
  onOffline,
}: { story: string; part: number; said: Said } & Listener): Sending & { answer(said?: Said): void } {
  let answer: (said?: Said) => void = () => undefined;
  const answered = new Promise<Said | undefined>((resolve) => {
    answer = resolve;
  });
  const start = (id: string) => api.start({ id, story, part, consent: CONSENT });
  return { ...send(start, said, answered, onOffline), answer };
}

/** Sends a relative's answer to the same question, for the family video of the telling `to`. */
export function sendAnswer({ to, said, onOffline }: { to: string; said: Said } & Listener): Sending {
  const start = (id: string) => api.answer(to, { id, consent: CONSENT });
  return send(start, undefined, Promise.resolve(said), onOffline);
}

/** What `make` needs to know about the telling, and about the answer. */
type Told = Pick<MakeTelling, 'pieces' | 'cuts' | 'text'>;
type Answered = Pick<MakeTelling, 'cuts' | 'answerAt' | 'answerText'>;

function send(
  start: (id: string) => Promise<void>,
  telling: Said | undefined,
  answer: Promise<Said | undefined>,
  onOffline: Listener['onOffline'],
): Sending {
  const id = crypto.randomUUID();
  const cleaner = openCleaner();
  const stop = new AbortController();
  const deliver = newDelivery(stop.signal, onOffline);
  const started = deliver(() => api.join()).then(() => deliver(() => start(id)));

  /** The teller's own characters. The story's puppets play when they can't be had. */
  let cast: Promise<Cast> = Promise.resolve({});

  async function make() {
    const told: Told = telling === undefined ? { pieces: 0, cuts: [] } : await tell(telling);
    const said = await answer;
    const answered: Answered = said === undefined ? { cuts: [] } : await addAnswer(said);
    const { mp3, secs, loud } = await cleaner.finish();
    const cuts = [...told.cuts, ...answered.cuts];
    await started; // a typed answer is ready before that
    const made = await deliver(() => api.make(id, { ...told, ...answered, cuts, secs, loud }));
    return { made, mp3 };
  }

  async function tell(said: Said): Promise<Told> {
    if (typeof said !== 'string') return tellAloud(await soundOf(said));
    const reading = await readAloud(said);
    if (reading) return tellAloud(reading);
    await cleaner.silence(readingTime(said));
    return { pieces: 0, cuts: [], text: said };
  }

  async function tellAloud(sound: Sound): Promise<Told> {
    const pieces = await cleaner.add(sound);
    const heard = await Promise.all(pieces.map((piece, n) => hear(n, piece)));
    // Only a head start for `make`, which matches the scenes itself if this fails.
    api.scenes(id, { pieces: pieces.length }).catch(() => undefined);
    cast = deliver(() => api.cast(id, { pieces: pieces.length })).catch(() => ({}));
    const words = heard.flatMap((piece) => piece.words);
    const fillers = heard.flatMap((piece) => piece.fillers);
    const { cuts } = await cleaner.join(words, fillers);
    return { pieces: pieces.length, cuts };
  }

  /** Bolbo's voice for a typed telling. Undefined when it can't be had: then there are captions and music. */
  async function readAloud(text: string): Promise<Sound | undefined> {
    await started;
    const mp3 = await deliver(() => api.speak(id, text)).catch(otherwise(undefined));
    return mp3 && decode(mp3);
  }

  async function addAnswer(said: Said): Promise<Answered> {
    if (typeof said === 'string')
      return { cuts: [], answerAt: await cleaner.silence(TAIL), answerText: said };
    const [piece] = await cleaner.add(await soundOf(said)); // ANSWER_IN_ALL keeps it to one
    const { words, fillers } = piece ? await hear(ANSWER_PIECE, piece) : NOTHING_HEARD;
    const { cuts, startsAt } = await cleaner.join(words, fillers);
    await cleaner.silence(TAIL);
    return { cuts, answerAt: startsAt };
  }

  /** Without its words, a piece still has its voice: the video then has no captions there. */
  async function hear(n: number, { at, mp3 }: Piece): Promise<Heard> {
    await started;
    return deliver(() => api.piece(id, n, at, mp3)).catch(otherwise(NOTHING_HEARD));
  }

  async function draw({ thing }: Telling): Promise<Thing | undefined> {
    if (thing?.state !== 'drawing') return thing;
    return deliver(() => api.draw(id)).catch(otherwise<Thing>({ ...thing, state: 'word' }));
  }

  // Closing the page before the voice is saved would lose it, so the browser asks first.
  const warn = (event: BeforeUnloadEvent) => event.preventDefault();
  addEventListener('beforeunload', warn);

  const making = make().finally(cleaner.close);
  const finished = making.then(async ({ made, mp3 }) => {
    const own = await Promise.race([cast, after(CAST_PATIENCE)]);
    const look = made.look && { ...made.look, cast: own ?? {} };
    return withOwnVoice({ ...made, look }, mp3);
  });
  const saved = making
    .then(({ mp3 }) => deliver(() => api.voice(id, mp3), 5))
    .finally(() => removeEventListener('beforeunload', warn));
  const drawn = making.then(({ made }) => draw(made));
  // A screen may not be listening to all of them.
  for (const each of [started, finished, saved, drawn]) each.catch(() => undefined);

  return {
    id,
    finished,
    saved,
    drawn,
    cancel() {
      stop.abort();
      cleaner.close();
      removeEventListener('beforeunload', warn);
    },
  };
}

/** Sending moves the sound away, so a second try reads it from the recording again. */
const soundOf = async ({ sound, file }: Take): Promise<Sound> => (sound.length ? sound : decode(file));

const NOTHING_HEARD: Heard = { words: [], fillers: [] };

const PASSING: ApiError['why'][] = ['failed', 'busy', 'resting'];

/** For a step that the video can do without. An empty pot or a deleted telling still ends it. */
const otherwise =
  <T>(instead: T) =>
  (error: unknown): T => {
    if (error instanceof ApiError && PASSING.includes(error.why)) return instead;
    throw error;
  };

/** The voice is ready, and the drawing of the characters may still take this long, in seconds. */
const CAST_PATIENCE = 12;
const after = (secs: number) => new Promise<void>((resolve) => setTimeout(resolve, secs * 1000));

/** How long captions without a voice stay on screen, in seconds. */
const readingTime = (text: string) => 2 + 0.4 * text.trim().split(/\s+/).length;

let newestVoice = '';

/** Only the newest telling plays from this phone, so the voice before it can go. */
function withOwnVoice(telling: Telling, mp3: Blob): Telling {
  URL.revokeObjectURL(newestVoice);
  newestVoice = URL.createObjectURL(mp3);
  return { ...telling, audio: { ...telling.audio, url: newestVoice } };
}
