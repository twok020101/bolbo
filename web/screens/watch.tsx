import { useEffect, useRef, useState } from 'preact/hooks';
import type { MyTelling, TellingView } from '../../shared/api.ts';
import { Button, Flap } from '../design/parts/buttons.tsx';
import { Laptop } from '../design/parts/laptop.tsx';
import { EmptyStage, Reel } from '../design/parts/reel.tsx';
import { OneReel, type Place, Reels } from '../design/parts/reels.tsx';
import { Places } from '../design/parts/top.tsx';
import { Trouble, TryAgain } from '../design/parts/trouble.tsx';
import { Turn } from '../design/parts/turn.tsx';
import { useWide } from '../design/parts/wide.ts';
import { land, useOrder } from '../feed.ts';
import { firstPart, myTellings, nextPart, ownStories } from '../mine.ts';
import { go, toPath } from '../route.ts';
import { useLang } from '../session.ts';
import type { Lamp } from '../stage/stage.ts';
import { bookOf, partName } from '../stories.ts';
import { isHere, type Slot, useSlots } from '../tellings.ts';
import { words } from '../words.ts';
import { Beside, YourBook } from './beside.tsx';
import { TellingReel } from './reel.tsx';

/** Two neighbours never share a lamp, so everyone sees that the teller changed. */
const LAMPS: Lamp[] = ['haldi', 'monsoon', 'guava', 'parrot'];
const lampOf = (i: number): Lamp => LAMPS[i % LAMPS.length] ?? 'haldi';

/** Set once they have swiped. Then the hint never comes back. */
const SWIPED = 'bolbo-swiped';

/** The feed: one telling fills the screen, and a swipe brings the next. With an id it opens at that telling. */
export function Watch({ id }: { id?: string }) {
  const lang = useLang();
  const say = words[lang];
  const { order, again } = useOrder(id);
  const slots = useSlots();
  const tellings = useMyTellings();
  const next = nextPart(ownStories(tellings));
  const { story, part } = next ?? firstPart();
  const wide = useWide();

  const ids = Array.isArray(order) ? order : [];
  const start = id ? Math.max(0, ids.indexOf(id)) : 0;
  const [swipedTo, setSwipedTo] = useState<number>();
  /** On a laptop: the telling whose next part they opened beside it. */
  const [opened, setOpened] = useState<string>();
  /** And the one that they have heard to its end. Until then the page beside it would give that away. */
  const [heard, setHeard] = useState<string>();
  const slot = slots[ids[swipedTo ?? start] ?? ''];
  // At the end of the feed the last page stays open.
  const beside = useRef<TellingView>(undefined);
  if (isHere(slot)) beside.current = slot;

  const onAt = (at: number) => {
    setOpened(undefined);
    setSwipedTo(at);
    if (!localStorage.getItem(SWIPED)) localStorage.setItem(SWIPED, 'yes');
  };
  const onRest = (at: number) => {
    land(ids, at);
    const here = ids[at];
    // One press of back leaves the feed, and coming back opens the same reel.
    if (here) history.replaceState(null, '', toPath({ at: 'watch', id: here }));
  };

  const nameOf = (slot?: Slot) =>
    isHere(slot)
      ? say.watch.nextIs(
          slot.mine ? say.me.you : slot.teller.name,
          bookOf(slot.telling.story)?.title[lang] ?? '',
        )
      : undefined;

  const readOn = (
    <Flap onClick={() => go({ at: 'read', story, part })}>
      {next ? say.readIt(partName(story, part, lang)) : say.read.startOver}
    </Flap>
  );
  const isOver = Array.isArray(order) && (swipedTo ?? start) >= order.length;

  const reel = (i: number, place: Place, onNext: () => void) => {
    const id = ids[i];
    if (id === undefined) {
      return (
        <Turn
          title={tellings.length ? say.watch.allSeen : say.watch.yourTurn}
          line={ids.length ? say.watch.order : say.watch.first}
          story={story}
          part={part}
          here={place !== 'near'}
        >
          {!wide && readOn}
        </Turn>
      );
    }
    const slot = slots[id];
    if (!slot) return <Coming i={i} />;
    const told = isHere(slot) && bookOf(slot.telling.story);
    if (!told) {
      // A book that is newer than this copy of the app is as good as gone.
      const why = isHere(slot) ? 'gone' : slot;
      const isOver = why === 'gone' || why === 'reported';
      return isOver ? (
        <Trouble why={why}>
          <Button onClick={onNext}>{say.watch.nextVideo}</Button>
        </Trouble>
      ) : (
        <TryAgain why={why} onAgain={() => land(ids, i)} />
      );
    }
    return (
      <TellingReel
        key={id}
        view={slot}
        book={told}
        lamp={lampOf(i)}
        place={place}
        quiet={wide && opened === id}
        onHeard={(all) => setHeard(all ? id : undefined)}
        after={nameOf(slots[ids[i + 1] ?? ''])}
        onNext={onNext}
      />
    );
  };

  return (
    <Laptop
      page={
        wide &&
        (isOver ? (
          <YourBook story={story} part={part}>
            {readOn}
          </YourBook>
        ) : (
          beside.current && (
            <Beside
              view={beside.current}
              opened={opened === beside.current.telling.id}
              heard={heard === beside.current.telling.id}
              onOpen={setOpened}
              fold={isHere(slot)}
            />
          )
        ))
      }
    >
      <Places now="watch" onInk />
      {order === undefined ? (
        <OneReel>
          <Coming i={0} />
        </OneReel>
      ) : Array.isArray(order) ? (
        <Reels
          label={say.watch.feed}
          ways={say.watch.ways}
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
          <TryAgain why={order} onAgain={again} />
        </OneReel>
      )}
    </Laptop>
  );
}

/** What they told, to know which part comes next for them. */
function useMyTellings(): MyTelling[] {
  const [tellings, setTellings] = useState<MyTelling[]>([]);
  useEffect(() => {
    // Without them the feed still ends well: with the first part.
    myTellings().then(setTellings, () => undefined);
  }, []);
  return tellings;
}

const Coming = ({ i }: { i: number }) => (
  <Reel page="edge" video={<EmptyStage lamp={lampOf(i)} label={words[useLang()].watch.loading} />} />
);
