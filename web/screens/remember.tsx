import { useEffect, useState } from 'preact/hooks';
import type { Recall, Recalled } from '../../shared/api.ts';
import { chapterOf } from '../../shared/book.ts';
import type { Seen as Someone } from '../../shared/guests.ts';
import { api } from '../api.ts';
import { useVoice, type Voice, voiceOf } from '../audio/turn.ts';
import { type Card, daysAfter, putAway } from '../book/again.ts';
import { keptIn, lastBook } from '../book/kept.ts';
import { withBook } from '../book/sent.ts';
import { Button, Flap, Pair, TextButton } from '../design/parts/buttons.tsx';
import { Guest, Says } from '../design/parts/guest.tsx';
import { Ask, Foot, Prompt } from '../design/parts/prompt.tsx';
import { FromBook, WithWord } from '../design/parts/remember.tsx';
import { Closer } from '../design/parts/top.tsx';
import { TryAgain } from '../design/parts/trouble.tsx';
import { go, leave } from '../route.ts';
import { useLang } from '../session.ts';
import { unlock } from '../stage/stage.ts';
import { guestsOf, sectionName } from '../stories.ts';
import { useWork } from '../wait.ts';
import { words } from '../words.ts';
import { useDue } from './due.ts';
import { firstLanguage, Numbers } from './meet.tsx';
import { type Mine, useSaying, wordsOf } from './saying.tsx';

/** What they read comes back: someone from the book asks about it, or a word stands in its sentence again. */
export function Remember() {
  const { remember, read } = words[useLang()];
  const due = useDue();
  const [cards, setCards] = useState<Card[]>();
  const [at, setAt] = useState(0);
  // What is put away stays in this list, or the next one would be skipped.
  useEffect(() => {
    if (due && !cards) setCards(due);
  }, [due]);

  const onClose = () => leave({ at: 'books' });
  if (!cards) return <section class="b-screen" />;
  const card = cards[at];
  const onNext = () => {
    unlock();
    setAt(at + 1);
  };
  if (card?.kind === 'section') {
    const [guest] = guestsOf(card.book.id, card.n) ?? [];
    return guest && <FromSection key={at} card={card} guest={guest} onNext={onNext} onClose={onClose} />;
  }
  if (card) return <Word key={at} card={card} onNext={onNext} onClose={onClose} />;

  const last = lastBook();
  const n = last ? keptIn(last).n : undefined;
  return (
    <section class="b-screen b-remember">
      <Closer onClose={onClose} />
      <Prompt sub={cards.length ? remember.later : remember.none}>
        {cards.length ? remember.over : remember.enter}
      </Prompt>
      <div class="b-scroll" />
      <Flap onClick={() => go(last && n ? { at: 'read', story: last, part: n } : { at: 'books' })}>
        {last && n ? read.goOn : remember.toBooks}
      </Flap>
    </section>
  );
}

type Props<Kind extends Card['kind']> = {
  card: Extract<Card, { kind: Kind }>;
  onNext: () => void;
  onClose: () => void;
};

function Word({ card, onNext, onClose }: Props<'word'>) {
  const lang = useLang();
  const { remember } = words[lang];
  const { word, sentence, meaning, lang: page } = card.learnt;
  const [isShown, show] = useState(false);
  const choose = (knew: boolean) => {
    putAway(card, knew);
    onNext();
  };
  return (
    <section class="b-screen b-remember">
      <Closer onClose={onClose} />
      <Prompt sub={card.book.title[lang]}>{remember.word}</Prompt>
      <div class="b-scroll">
        <WithWord word={word} sentence={sentence} lang={page} meaning={isShown ? meaning : undefined} />
      </div>
      {isShown ? (
        <Pair>
          <Button onClick={() => choose(true)}>{remember.knew}</Button>
          <Button onClick={() => choose(false)}>{remember.notYet}</Button>
        </Pair>
      ) : (
        <Flap onClick={() => show(true)}>{remember.show}</Flap>
      )}
    </section>
  );
}

type Asked = { recall: Recall; asks?: Voice; tells?: Voice };
/** `days` until it comes back. Undefined when it doesn't. */
type Told = { mine?: string; days?: number; care?: Recalled['care'] };

/** Someone from the book asks about a section they have read, and then tells it themselves. */
function FromSection({ card, guest, onNext, onClose }: Props<'section'> & { guest: Someone }) {
  const lang = useLang();
  const { meet, remember, answer } = words[lang];
  const { book, n, which } = card;
  const language = firstLanguage(book, lang);
  const [asked, setAsked] = useState<Asked>();
  const [told, setTold] = useState<Told>();
  const [voice, setVoice] = useVoice();
  const [last, setLast] = useState<Mine>();
  const loading = useWork();
  const answering = useWork();

  const load = () =>
    void loading.run(
      () =>
        withBook(book, chapterOf(n), async () => {
          const recall = await api.recall(book.id, n, language, which);
          const { sound } = recall;
          const [asks, tells] = sound ? await Promise.all([voiceOf(sound.asks), voiceOf(sound.tells)]) : [];
          return { recall, asks, tells };
        }),
      (ready) => {
        setAsked(ready);
        setVoice(ready.asks);
      },
    );
  useEffect(load, []);

  const tell = (mine?: string, { knew, care }: Recalled = { knew: false }) => {
    const again = keptIn(book.id).ends?.[n];
    setTold({ mine, care, days: again ? daysAfter(again, knew) : undefined });
    putAway(card, knew);
    setVoice(asked?.tells);
  };
  const say = (mine: Mine) => {
    setLast(mine);
    saying.setNote(undefined);
    void answering.run(
      async () => {
        const said = await wordsOf(mine, (mp3) => api.hearTalk(book.id, n, mp3));
        if (!said) return;
        // When nobody can say whether they knew it, it comes back tomorrow.
        const checked = await api.recalled(book.id, n, language, which, said.text).catch(() => undefined);
        return { text: said.text, checked };
      },
      (said) => (said ? tell(said.text, said.checked) : saying.setNote(answer.notHeard)),
    );
  };

  const name = guest.name[lang];
  const saying = useSaying({
    label: remember.enter,
    off: !asked || answering.busy,
    turn: 0,
    onSaid: say,
    onStart: () => setVoice(undefined),
    under: asked && !answering.busy && <TextButton onClick={() => tell()}>{remember.tell}</TextButton>,
  });
  const why = loading.why ?? answering.why;
  const where = `${book.title[lang]}, ${sectionName(book, n, lang)}`;

  return (
    <section class="b-screen b-full b-say">
      <Closer onClose={onClose} />
      <Ask>
        <Prompt sub={saying.note ?? (told ? undefined : where)}>{name}</Prompt>
        {why ? (
          <TryAgain why={why} onAgain={() => (asked && last ? say(last) : load())} />
        ) : (
          <Says mine={told?.mine} mineIs={meet.mine} lang={told?.care?.lang ?? language}>
            {told?.care
              ? told.care.says
              : told
                ? asked?.recall.tells
                : answering.busy
                  ? meet.thinking
                  : (asked?.recall.asks ?? meet.wait)}
          </Says>
        )}
        {told && !told.care && asked && <FromBook lang={book.lang ?? language}>{asked.recall.line}</FromBook>}
        {!told && !why && saying.field}
      </Ask>
      <Guest
        story={book.id}
        guest={guest}
        voice={voice}
        gesture={saying.isListening ? 'lean' : answering.busy ? 'look' : asked ? 'nod' : undefined}
        onSaid={() => setVoice(undefined)}
      />
      {told?.care ? (
        <Numbers />
      ) : told || why ? (
        <>
          <Foot>{told && remember.again(told.days)}</Foot>
          <Flap onClick={onNext}>{remember.next}</Flap>
        </>
      ) : (
        saying.below
      )}
    </section>
  );
}
