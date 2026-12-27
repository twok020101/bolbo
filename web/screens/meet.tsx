import { useEffect, useState } from 'preact/hooks';
import type { Reply, Talked } from '../../shared/api.ts';
import { type Book, nextSection, sectionOf } from '../../shared/book.ts';
import { isLanguage, type Language, typedIn } from '../../shared/languages.ts';
import { MEET_IN_ALL, MEET_LETTERS, MEET_TALK } from '../../shared/limits.ts';
import type { Guest as Someone } from '../../shared/story.ts';
import { api } from '../api.ts';
import { dropCleaner, prepareCleaner } from '../audio/clean.ts';
import type { Take } from '../audio/recorder.ts';
import { turnOf, type Voice, voiceOf } from '../audio/turn.ts';
import { keptIn } from '../book/kept.ts';
import { Button, Flap, TextButton } from '../design/parts/buttons.tsx';
import { useTalkConsent } from '../design/parts/consent.tsx';
import { Guest, Guests, Says } from '../design/parts/guest.tsx';
import { LineField } from '../design/parts/line.tsx';
import { Ask, Foot, Prompt } from '../design/parts/prompt.tsx';
import { Closer } from '../design/parts/top.tsx';
import { Trouble, TryAgain } from '../design/parts/trouble.tsx';
import { VoiceButton } from '../design/parts/voice.tsx';
import { asPerson } from '../person.ts';
import { go, leave } from '../route.ts';
import { useLang } from '../session.ts';
import { unlock } from '../stage/stage.ts';
import { guestsOf, useBook } from '../stories.ts';
import { useWork } from '../wait.ts';
import { words } from '../words.ts';
import { useMic } from './mic.ts';
import { isHeard } from './steps.ts';

type Props = { story: string; part: number };

/** Someone from the book sits down with the reader. They know the story only until the page where the reader is. */
export function Meet({ story, part }: Props) {
  const lang = useLang();
  const book = useBook(story);
  const guests = guestsOf(story, part);
  const [chosen, choose] = useState(guests.length === 1 ? guests[0] : undefined);
  const onClose = () => leave({ at: 'read', story, part });

  if (!book) return <section class="b-screen" />;
  if (book === 'gone' || !guests.length) {
    return (
      <section class="b-screen">
        <Closer onClose={() => leave({ at: 'books' })} />
        <Trouble why="gone" />
      </section>
    );
  }
  if (chosen) return <TalkWith book={book} part={part} guest={chosen} onClose={onClose} />;
  return (
    <section class="b-screen">
      <Closer onClose={onClose} />
      <Prompt>{words[lang].meet.who}</Prompt>
      <Guests
        story={story}
        guests={guests}
        nameOf={({ name }) => name[lang]}
        onChoose={(guest) => {
          unlock();
          choose(guest);
        }}
      />
    </section>
  );
}

type TalkProps = { book: Book; part: number; guest: Someone; onClose: () => void };
/** What the reader says: a recording, or typed. */
type Mine = Take | string;

/** They speak in the language that the reader chose for this book, and change to the one the reader speaks. */
function firstLanguage(book: Book, own: Language): Language {
  const page = keptIn(book.id).lang;
  return page && isLanguage(page) ? page : own;
}

function TalkWith({ book, part, guest, onClose }: TalkProps) {
  const lang = useLang();
  const { meet, tell, answer } = words[lang];
  const [talk, setTalk] = useState<Talked[]>([]);
  const [reply, setReply] = useState<Reply>();
  const [voice, setVoice] = useState<Voice>();
  const [typing, setTyping] = useState<{ tapped: boolean }>();
  const [note, setNote] = useState<string>();
  /** What to do again when it failed. */
  const [last, setLast] = useState<Mine>();
  const consent = useTalkConsent();
  const answering = useWork();

  /** Undefined when nothing was heard. */
  async function answerTo(mine?: Mine): Promise<{ next: Talked[]; reply: Reply; voice?: Voice } | undefined> {
    let language = reply?.lang ?? firstLanguage(book, lang);
    let said = typeof mine === 'string' ? mine : undefined;
    if (said) language = typedIn(said, language);
    if (mine !== undefined && typeof mine !== 'string') {
      const mp3 = await turnOf(mine);
      const heard = mp3 && (await api.hearTalk(book.id, part, mp3));
      if (!heard?.text) return;
      said = heard.text;
      language = heard.lang ?? language;
      // From now on it needs no hearing, if the answer fails.
      setLast(said);
    }
    const next: Talked[] = said ? [...talk, { by: 'me', text: said }] : talk;
    setTalk(next);
    const page = book.lang ? undefined : (keptIn(book.id).lang ?? lang);
    const answered = await api.talk(book.id, part, guest.id, { lang: language, page, talk: next });
    return {
      next: [...next, { by: 'them', text: answered.says }],
      reply: answered,
      voice: answered.sound ? await voiceOf(answered.sound) : undefined,
    };
  }

  const say = (mine?: Mine) => {
    setLast(mine);
    setNote(undefined);
    void answering.run(
      () => asPerson(() => answerTo(mine)),
      (answered) => {
        if (!answered) return setNote(answer.notHeard);
        setTalk(answered.next);
        setReply(answered.reply);
        setVoice(answered.voice);
      },
    );
  };

  const { mic, open, finish } = useMic(
    { talk: MEET_TALK, inAll: MEET_IN_ALL },
    {
      onTake: (take, said) => (isHeard(said) ? say(take) : setNote(answer.notHeard)),
      onProblem(why) {
        setNote(tell.noMic[why]);
        setTyping({ tapped: false });
      },
    },
  );
  const recorder = mic.at === 'open' ? mic.recorder : undefined;

  useEffect(() => {
    prepareCleaner();
    say();
    return dropCleaner;
  }, []);
  // The one that was heard before this one is not needed again.
  useEffect(() => () => URL.revokeObjectURL(voice?.url ?? ''), [voice]);

  const listen = () => {
    setNote(undefined);
    // They stop talking when the reader begins.
    setVoice(undefined);
    void open();
  };
  const retry = () => {
    // What failed is still the last line of the talk.
    setTalk((all) => (all.at(-1)?.by === 'me' ? all.slice(0, -1) : all));
    say(last);
  };

  const mine = talk.findLast(({ by }) => by === 'me')?.text;
  const isOver = reply?.isOver ?? false;
  const isBusy = answering.busy || mic.at === 'opening' || mic.at === 'closing';
  const name = guest.name[lang];

  return (
    <section class="b-screen b-full b-say">
      <Closer onClose={onClose} />
      <Ask>
        <Prompt sub={note}>{name}</Prompt>
        {answering.why ? (
          <TryAgain why={answering.why} onAgain={retry} />
        ) : (
          <Says mine={mine} mineIs={meet.mine} lang={reply?.lang ?? lang}>
            {answering.busy ? (reply || mine ? meet.thinking : meet.wait) : reply?.says}
          </Says>
        )}
        {typing && !isOver && !answering.why && (
          <LineField
            key={talk.length}
            label={meet.one(name)}
            hint={meet.type}
            letters={MEET_LETTERS}
            {...typing}
            onLine={(line) => {
              unlock();
              say(line);
            }}
          />
        )}
      </Ask>
      <Guest
        story={book.id}
        guest={guest}
        voice={voice}
        gesture={recorder ? 'lean' : answering.busy && talk.length > 0 ? 'look' : reply ? 'nod' : undefined}
        onSaid={() => setVoice(undefined)}
      />
      {isOver ? (
        <Over book={book} part={part} isCare={reply?.isCare ?? false} />
      ) : (
        <>
          <VoiceButton
            away={typing !== undefined}
            disabled={isBusy || !reply}
            voice={recorder}
            onClick={() => (recorder ? finish() : consent.first(listen))}
          >
            {recorder ? tell.done : tell.talk}
          </VoiceButton>
          <Foot>
            {recorder && tell.listening}
            {mic.at === 'closed' && (
              <>
                {talk.length < 2 && <span>{meet.honest}</span>}
                {typing ? (
                  <TextButton onClick={() => setTyping(undefined)}>{meet.aloud}</TextButton>
                ) : (
                  reply && (
                    <TextButton onClick={() => consent.first(() => setTyping({ tapped: true }))}>
                      {meet.type}
                    </TextButton>
                  )
                )}
              </>
            )}
          </Foot>
        </>
      )}
      {consent.sheet}
    </section>
  );
}

/** They said goodbye. What is next is the same as on the page they came from. */
function Over({ book, part, isCare }: { book: Book; part: number; isCare: boolean }) {
  const { meet, read } = words[useLang()];
  const story = book.id;
  const next = nextSection(book, part);
  if (isCare) {
    return (
      <Foot>
        {['14416', '112'].map((number) => (
          <a key={number} class="b-text" href={`tel:${number}`}>
            {meet.call(number)}
          </a>
        ))}
      </Foot>
    );
  }
  const goOn = next && (() => go({ at: 'read', story, part: next.n }));
  if (!sectionOf(book, part)?.tellable) {
    return <Flap onClick={goOn ?? (() => go({ at: 'books' }))}>{goOn ? read.goOn : read.bookEnd}</Flap>;
  }
  return (
    <>
      {goOn && (
        <Foot>
          <Button onClick={goOn}>{read.goOn}</Button>
        </Foot>
      )}
      <Flap onClick={() => go({ at: 'tell', story, part })}>{read.tellIt}</Flap>
    </>
  );
}
