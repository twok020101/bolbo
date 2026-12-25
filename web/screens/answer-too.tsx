import { useEffect, useState } from 'preact/hooks';
import type { Telling, Thing } from '../../shared/telling.ts';
import { api } from '../api.ts';
import { dropCleaner, prepareCleaner } from '../audio/clean.ts';
import { newDelivery } from '../audio/deliver.ts';
import { type Said, sendAnswer } from '../audio/send.ts';
import { Heading } from '../design/parts/heading.tsx';
import { NameField } from '../design/parts/name.tsx';
import { Closer } from '../design/parts/top.tsx';
import { NotYet, TryAgain } from '../design/parts/trouble.tsx';
import { useLang } from '../session.ts';
import { useLoad, useWork } from '../wait.ts';
import { words } from '../words.ts';
import { Answer } from './answer.tsx';
import type { Answered } from './steps.ts';

type Props = { to: Telling; onShared: () => void; onClose: () => void };

/** A name is needed, and there can be one answer each: one that was finished but never shared makes way. */
async function clearTheWay(to: string): Promise<{ name: string }> {
  const me = await api.join();
  const halfway = me.tellings.find(({ replyTo, audience }) => replyTo === to && audience === 'me');
  if (!halfway) return me;
  await api.remove(halfway.id);
  return api.me();
}

/** A relative answers the question of a family video. When it is shared, it joins the film. */
export function AnswerToo({ to, onShared, onClose }: Props) {
  const text = words[useLang()];
  const { value: me, why, again } = useLoad(() => clearTheWay(to.id));
  const naming = useWork();
  const rename = (name: string) =>
    naming.run(async () => {
      await api.rename(name);
      await again();
    });

  if (me?.name) return <Sending to={to} onShared={onShared} onClose={onClose} />;
  return (
    <section class="b-screen">
      <Closer onClose={onClose} />
      {naming.why ? (
        <TryAgain why={naming.why} onAgain={naming.forget} />
      ) : me && !naming.busy ? (
        <>
          <Heading note={text.answer.onlyFamily}>{text.family.join}</Heading>
          <NameField tapped={false} onName={rename} />
        </>
      ) : (
        <NotYet why={why} onAgain={again} />
      )}
    </section>
  );
}

const pause = (ms: number) => new Promise<undefined>((done) => setTimeout(done, ms));
/** How long a drawing may take before the film goes on with their word. In milliseconds. */
const PATIENCE = 12_000;
/** They see their drawing before it takes its place among the others. In milliseconds. */
const SEEN = 1500;

function Sending({ to, onShared, onClose }: Props) {
  const [thing, setThing] = useState<Thing | null>();
  const [offline, setOffline] = useState(false);
  /** Kept, so that they never have to say it twice. */
  const [answered, setAnswered] = useState<Answered>();
  const sending = useWork();
  const [stop] = useState(() => new AbortController());
  useEffect(() => {
    prepareCleaner();
    return () => {
      stop.abort();
      dropCleaner();
    };
  }, []);

  const send = (said?: Said) => {
    const again = answered !== undefined;
    setAnswered({ said });
    setThing(undefined);
    void sending.run(async () => {
      if (!said) return;
      if (again) await clearTheWay(to.id);
      stop.signal.throwIfAborted();
      const answer = sendAnswer({ to: to.id, said, onOffline: setOffline });
      stop.signal.addEventListener('abort', answer.cancel);
      const made = await answer.finished;
      setThing(made.thing ?? null);
      await answer.saved;
      await newDelivery(stop.signal, setOffline)(() => api.share(answer.id, 'family'));
      const drawn = await Promise.race([answer.drawn, pause(PATIENCE)]);
      if (drawn) setThing(drawn);
      await pause(SEEN);
    }, onShared);
  };

  if (sending.why) {
    return (
      <section class="b-screen">
        <Closer onClose={onClose} />
        <TryAgain why={sending.why} onAgain={() => send(answered?.said)} />
      </section>
    );
  }
  return (
    <Answer
      story={to.story}
      part={to.part}
      forFamily
      thing={thing}
      answered={answered}
      offline={offline}
      onSaid={send}
      onClose={onClose}
    />
  );
}
