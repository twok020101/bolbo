import { useEffect, useRef, useState } from 'preact/hooks';
import { actor, loaded } from '../../stage/actor.ts';
import { move, still } from '../../stage/motion.ts';
import '../../stage/stage.css';

const STORY = 'bade-bhai-sahab';

/** When they lift off, after the tap, in milliseconds. */
const LIFT = 420;

type Pair = { elder: HTMLElement; boy: HTMLElement };
type Wait = (ms: number) => Promise<void>;

const makePair = (): Pair => ({
  elder: actor(STORY, { id: 'elder', picture: 'brother-scold', x: 14, h: 64, rod: true }),
  boy: actor(STORY, { id: 'boy', picture: 'boy-down', x: 62, h: 48, rod: true }),
});

/** The big one walks in on the little one, and asks and asks. */
async function scold({ elder, boy }: Pair, wait: Wait) {
  elder.hidden = boy.hidden = true;
  await Promise.race([loaded([elder, boy]), wait(2000)]);
  await wait(0);
  boy.hidden = false;
  move(boy, 'right');
  await wait(520);
  elder.hidden = false;
  move(elder, 'left');
  await wait(1300);
  for (;;) {
    move(elder, 'wag');
    await wait(460);
    move(boy, 'droop');
    if (still()) return;
    await wait(2300);
    move(elder, 'lean');
    await wait(1500);
  }
}

async function leave({ elder, boy }: Pair, wait: Wait) {
  await wait(still() ? 0 : LIFT);
  move(elder, 'lift');
  move(boy, 'lift');
}

/** The first screen's stage: he asks, the little one droops. When someone has chosen, they are gone. */
export function Brothers({ leaving }: { leaving: boolean }) {
  const stage = useRef<HTMLDivElement>(null);
  const [pair] = useState(makePair);

  useEffect(() => {
    stage.current?.append(pair.elder, pair.boy);
  }, [pair]);

  useEffect(() => {
    let over = false;
    // A wait that is cut short never ends, so what comes after it never happens.
    const wait: Wait = (ms) => new Promise((done) => setTimeout(() => over || done(), ms));
    void (leaving ? leave : scold)(pair, wait);
    return () => {
      over = true;
    };
  }, [pair, leaving]);

  return (
    <div class="b-stage" data-lamp="haldi" aria-hidden="true" ref={stage}>
      <div class="cloth" />
      <div class="floor" />
    </div>
  );
}
