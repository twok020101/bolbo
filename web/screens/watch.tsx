import { useEffect, useRef, useState } from 'preact/hooks';
import type { MyTelling, TellingView } from '../../shared/api.ts';
import { api } from '../api.ts';
import { Button, Flap } from '../design/parts/buttons.tsx';
import { Laptop, OpenPage, useWide } from '../design/parts/laptop.tsx';
import { Notice } from '../design/parts/notice.tsx';
import { Page } from '../design/parts/page.tsx';
import { EmptyStage, Reel } from '../design/parts/reel.tsx';
import { OneReel, type Place, Reels } from '../design/parts/reels.tsx';
import { Places } from '../design/parts/top.tsx';
import { Turn } from '../design/parts/turn.tsx';
import { askNext, fetchNear, isHere, type Missing, nextToRead, useOrder, useSlots } from '../feed.ts';
import { go, toPath } from '../route.ts';
import { useLang } from '../session.ts';
import type { Lamp } from '../stage/stage.ts';
import { storyOf } from '../stories.ts';
import { words } from '../words.ts';
import { TellingReel, usePart } from './reel.tsx';

/** Two neighbours never share a lamp, so everyone sees that the teller changed. */
const LAMPS: Lamp[] = ['haldi', 'monsoon', 'guava', 'parrot'];
const lampOf = (i: number): Lamp => LAMPS[i % LAMPS.length] ?? 'haldi';

/** Set once they have swiped. Then the hint never comes back. */
const SWIPED = 'bolbo-swiped';

/** The feed: one telling fills the screen, and a swipe brings the next. With an id it opens at that telling. */
export function Watch({ id }: { id?: string }) {
  const say = words[useLang()];
  const { order, again } = useOrder(id);
  const slots = useSlots();
  const tellings = useMyTellings();
  const { story, part } = nextToRead(tellings);
  const wide = useWide();

  const ids = Array.isArray(order) ? order : [];
  const start = id ? Math.max(0, ids.indexOf(id)) : 0;
  const [swipedTo, setSwipedTo] = useState<number>();
  /** On a laptop: the telling whose next part they opened beside it. */
  const [opened, setOpened] = useState<string>();
  const slot = slots[ids[swipedTo ?? start] ?? ''];
  // At the end of the feed the last page stays open.
  const beside = useRef<TellingView>(undefined);
  if (isHere(slot)) beside.current = slot;

  const onAt = (at: number) => {
    setSwipedTo(at);
    if (!localStorage.getItem(SWIPED)) localStorage.setItem(SWIPED, 'yes');
  };
  const onRest = (at: number) => {
    fetchNear(ids, at);
    const here = ids[at];
    // One press of back leaves the feed, and coming back opens the same reel.
    if (here) history.replaceState(null, '', toPath({ at: 'watch', id: here }));
  };

  const reel = (i: number, place: Place, next: () => void) => {
    const id = ids[i];
    if (id === undefined) {
      return (
        <Turn
          title={tellings.length ? say.watch.allSeen : say.watch.yourTurn}
          line={ids.length ? say.watch.order : say.watch.first}
          story={story.id}
          part={part}
          here={place !== 'near'}
        >
          <Flap onClick={() => go({ at: 'read', story: story.id, part })}>
            {tellings.length && part === 1 ? say.read.startOver : say.readPart(part)}
          </Flap>
        </Turn>
      );
    }
    const slot = slots[id];
    if (!slot) return <Coming i={i} />;
    const told = isHere(slot) && storyOf(slot.telling.story);
    if (!told) {
      // A story that is newer than this copy of the app is as good as gone.
      const why = isHere(slot) ? 'gone' : slot;
      return <Trouble why={why} onAgain={() => fetchNear(ids, i)} onNext={next} />;
    }
    return (
      <TellingReel
        key={id}
        view={slot}
        story={told}
        lamp={lampOf(i)}
        place={place}
        quiet={opened === id}
        onNext={next}
      />
    );
  };

  return (
    <Laptop
      page={
        wide &&
        beside.current && (
          <Beside
            view={beside.current}
            opened={opened === beside.current.telling.id}
            onOpen={setOpened}
            fold={isHere(slot)}
          />
        )
      }
    >
      <Places now="watch" reading={{ at: 'read', story: story.id, part }} onInk />
      {order === undefined ? (
        <OneReel>
          <Coming i={0} />
        </OneReel>
      ) : Array.isArray(order) ? (
        <Reels
          label={say.watch.feed}
          count={order.length + 1}
          start={start}
          hint={!localStorage.getItem(SWIPED)}
          onAt={onAt}
          onRest={onRest}
        >
          {reel}
        </Reels>
      ) : (
        <OneReel>
          <Trouble why={order} onAgain={again} />
        </OneReel>
      )}
    </Laptop>
  );
}

/** What they told, to know which part comes next for them. */
function useMyTellings(): MyTelling[] {
  const [tellings, setTellings] = useState<MyTelling[]>([]);
  useEffect(() => {
    api.me().then(
      (me) => setTellings(me.tellings),
      () => undefined, // Refused to someone without a cookie, and they haven't told anything.
    );
  }, []);
  return tellings;
}

const Coming = ({ i }: { i: number }) => (
  <Reel page="edge" video={<EmptyStage lamp={lampOf(i)} label={words[useLang()].watch.loading} />} />
);

/** Why there is no telling here. Without `onNext` it is the whole feed that is missing. */
function Trouble({ why, onAgain, onNext }: { why: Missing; onAgain: () => void; onNext?: () => void }) {
  const say = words[useLang()];
  const [what, now] = why === 'reported' ? say.watch.reported : say.trouble[why];
  const isOver = why === 'gone' || why === 'reported';
  return (
    <Notice what={what} now={now}>
      {isOver && onNext ? (
        <Button onClick={onNext}>{say.watch.nextVideo}</Button>
      ) : (
        <Button onClick={onAgain}>{say.trouble.again}</Button>
      )}
    </Notice>
  );
}

type BesideProps = {
  view: TellingView;
  /** They opened the next part here. */
  opened: boolean;
  onOpen: (id: string) => void;
  /** False at the end of the feed, which has its own fold. */
  fold: boolean;
};

/** On a laptop: the words of this part beside its video, open at the end. */
function Beside({ view, opened, onOpen, fold }: BesideProps) {
  const lang = useLang();
  const say = words[lang];
  const { id, story: storyId, part: told } = view.telling;
  const part = opened ? told + 1 : told;
  const page = usePart(storyId, part);
  const story = storyOf(storyId);
  if (!story) return null;

  const [label, onFold] = opened
    ? [say.read.tellIt, () => go({ at: 'tell', story: storyId, part })]
    : told < story.parts
      ? [
          say.watch.next,
          () => {
            askNext(view);
            onOpen(id);
          },
        ]
      : [say.read.startOver, () => go({ at: 'read', story: storyId, part: 1 })];

  return (
    <OpenPage key={`${storyId}/${part}/${opened}`} from={opened ? 'start' : 'end'}>
      {page && <Page story={story} part={part} lang={lang} {...page} />}
      {fold && <Flap onClick={onFold}>{label}</Flap>}
    </OpenPage>
  );
}
