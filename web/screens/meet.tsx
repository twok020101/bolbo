import { useEffect, useState } from 'preact/hooks';
import type { Reply, Talked } from '../../shared/api.ts';
import { type Book, chapterOf, nextSection, sectionOf } from '../../shared/book.ts';
import type { Seen as Someone } from '../../shared/guests.ts';
import { isLanguage, type Language, typedIn } from '../../shared/languages.ts';
import { api } from '../api.ts';
import { useVoice, type Voice, voiceOf } from '../audio/turn.ts';
import { findGuests } from '../book/guests.ts';
import { keptIn, useKept } from '../book/kept.ts';
import { isSent, useWaiting, withBook } from '../book/sent.ts';
import { Button, Flap } from '../design/parts/buttons.tsx';
import { Guest, Guests, Says } from '../design/parts/guest.tsx';
import { Notice } from '../design/parts/notice.tsx';
import { Ask, Foot, Prompt } from '../design/parts/prompt.tsx';
import { Closer } from '../design/parts/top.tsx';
import { Trouble, TryAgain } from '../design/parts/trouble.tsx';
import { go, leave } from '../route.ts';
import { useLang } from '../session.ts';
import { unlock } from '../stage/stage.ts';
import { guestsOf, useBook } from '../stories.ts';
import { useLoad, useWork } from '../wait.ts';
import { words } from '../words.ts';
import { type Mine, useSaying, wordsOf } from './saying.tsx';

type Props = { story: string; part: number };

/** Someone from the book sits down with the reader. They know the story only until the page where the reader is. */
export function Meet({ story, part }: Props) {
  const book = useBook(story);
  useKept(story); // once somebody is found, they take the place of the search
  // A book that they haven't sent leads to its page: it asks there.
  const isUnsent = book !== undefined && book !== 'gone' && !isSent(book);
  useEffect(() => {
    if (isUnsent) go({ at: 'read', story, part }, { replace: true });
  }, [isUnsent]);
  if (!book || isUnsent) return <section class="b-screen" />;
  if (book === 'gone' || !sectionOf(book, part)) {
    return (
      <section class="b-screen">
        <Closer onClose={() => leave({ at: 'books' })} />
        <Trouble why="gone" />
      </section>
    );
  }
  const onClose = () => leave({ at: 'read', story, part });
  const guests = guestsOf(story, part);
  return guests?.length ? (
    <WhoIsThere book={book} part={part} guests={guests} onClose={onClose} />
  ) : (
    <Find book={book} part={part} onClose={onClose} />
  );
}

type FindProps = { book: Book; part: number; onClose: () => void };

/** The first time in a book of their own, our server looks who is there. */
function Find({ book, part, onClose }: FindProps) {
  const { meet, read, trouble } = words[useLang()];
  const { value, why, again } = useLoad(() => findGuests(book, part));
  const isOffline = useWaiting();
  const content = () => {
    if (why) return <TryAgain why={why} onAgain={again} />;
    if (value && !value.length) {
      return (
        <Notice what={meet.nobody[0]} now={meet.nobody[1]}>
          <Button onClick={onClose}>{read.goOn}</Button>
        </Notice>
      );
    }
    return (
      <Prompt sub={<span role="status">{isOffline ? trouble.offline.join(' ') : meet.wait}</span>}>
        {meet.looking}
      </Prompt>
    );
  };
  return (
    <section class="b-screen">
      <Closer onClose={onClose} />
      {content()}
    </section>
  );
}

function WhoIsThere({ book, part, guests, onClose }: FindProps & { guests: Someone[] }) {
  const lang = useLang();
  const [chosen, choose] = useState(guests.length === 1 ? guests[0] : undefined);
  if (chosen) return <TalkWith book={book} part={part} guest={chosen} onClose={onClose} />;
  return (
    <section class="b-screen">
      <Closer onClose={onClose} />
      <Prompt>{words[lang].meet.who}</Prompt>
      <Guests
        story={book.id}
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

/** They speak in the language that the reader chose for this book, and change to the one the reader speaks. */
export function firstLanguage(book: Book, own: Language): Language {
  const page = keptIn(book.id).lang;
  return page && isLanguage(page) ? page : own;
}

function TalkWith({ book, part, guest, onClose }: TalkProps) {
  const lang = useLang();
  const { meet, answer } = words[lang];
  const [talk, setTalk] = useState<Talked[]>([]);
  const [reply, setReply] = useState<Reply>();
  const [voice, setVoice] = useVoice();
  /** What to do again when it failed. */
  const [last, setLast] = useState<Mine>();
  const answering = useWork();

  /** Undefined when nothing was heard. */
  async function answerTo(mine?: Mine): Promise<{ next: Talked[]; reply: Reply; voice?: Voice } | undefined> {
    let language = reply?.lang ?? firstLanguage(book, lang);
    // A line that got no answer is said again, or something else in its place.
    let next = talk.at(-1)?.by === 'me' ? talk.slice(0, -1) : talk;
    if (mine !== undefined) {
      const said = await wordsOf(mine, (mp3) => api.hearTalk(book.id, part, mp3));
      if (!said) return;
      language = said.lang ?? typedIn(said.text, language);
      next = [...next, { by: 'me', text: said.text }];
      // From now on it needs no hearing, if the answer fails.
      setLast(said.text);
    }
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
    saying.setNote(undefined);
    void answering.run(
      () => withBook(book, chapterOf(part), () => answerTo(mine)),
      (answered) => {
        if (!answered) return saying.setNote(answer.notHeard);
        setTalk(answered.next);
        setReply(answered.reply);
        setVoice(answered.voice);
      },
    );
  };

  const name = guest.name[lang];
  const saying = useSaying({
    label: meet.one(name),
    off: answering.busy || !reply,
    turn: talk.length,
    onSaid: say,
    // They stop talking when the reader begins.
    onStart: () => setVoice(undefined),
    under: talk.length < 2 && <span>{meet.honest}</span>,
  });
  useEffect(() => say(), []);

  const mine = talk.findLast(({ by }) => by === 'me')?.text;
  const isOver = reply?.isOver ?? false;
  const { isListening } = saying;

  return (
    <section class="b-screen b-full b-say">
      <Closer onClose={onClose} />
      <Ask>
        <Prompt sub={saying.note}>{name}</Prompt>
        {answering.why ? (
          <TryAgain why={answering.why} onAgain={() => say(last)} />
        ) : (
          <Says mine={mine} mineIs={meet.mine} lang={reply?.lang ?? lang}>
            {answering.busy ? (reply || mine ? meet.thinking : meet.wait) : reply?.says}
          </Says>
        )}
        {!isOver && !answering.why && saying.field}
      </Ask>
      <Guest
        story={book.id}
        guest={guest}
        voice={voice}
        gesture={
          isListening ? 'lean' : answering.busy && talk.length > 0 ? 'look' : reply ? 'nod' : undefined
        }
        onSaid={() => setVoice(undefined)}
      />
      {isOver ? <Over book={book} part={part} isCare={reply?.isCare ?? false} /> : saying.below}
    </section>
  );
}

/** They said goodbye. What is next is the same as on the page they came from. */
function Over({ book, part, isCare }: { book: Book; part: number; isCare: boolean }) {
  const { read } = words[useLang()];
  const story = book.id;
  const next = nextSection(book, part);
  if (isCare) return <Numbers />;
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

/** Of people who listen, day and night. */
export function Numbers() {
  const { meet } = words[useLang()];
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
