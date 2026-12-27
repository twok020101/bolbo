import { useState } from 'preact/hooks';
import type { Audience } from '../../shared/api.ts';
import { api } from '../api.ts';
import { meet } from '../book/met.ts';
import { Button, Pair, TextButton } from '../design/parts/buttons.tsx';
import { Beside, Finished } from '../design/parts/finished.tsx';
import { Title } from '../design/parts/heading.tsx';
import { NameField } from '../design/parts/name.tsx';
import { Sure } from '../design/parts/sure.tsx';
import { Closer } from '../design/parts/top.tsx';
import { NotYet, TryAgain } from '../design/parts/trouble.tsx';
import { Video } from '../design/parts/video.tsx';
import { openWith } from '../feed.ts';
import { go, leave } from '../route.ts';
import { useLang } from '../session.ts';
import { titleOf } from '../stories.ts';
import { useLoad, useWork } from '../wait.ts';
import { words } from '../words.ts';

/** A telling of theirs that nobody else can see yet: they can still post it, or delete it. */
export function Unposted({ id }: { id: string }) {
  const lang = useLang();
  const text = words[lang];
  const { value, why, again } = useLoad(async () => {
    const [me, { telling, book }] = await Promise.all([api.me(), api.telling(id)]);
    meet(telling, book);
    const isAnswer = me.tellings.some((mine) => mine.id === id && mine.replyTo);
    return { telling, isAnswer, onlyFamily: book?.onlyFamily, named: me.name !== '' };
  });
  const [audience, setAudience] = useState<Exclude<Audience, 'me'>>();
  const [asking, setAsking] = useState(false);
  const work = useWork();

  const toMe = () => leave({ at: 'me' });
  const post = (to: Exclude<Audience, 'me'>, name?: string) =>
    work.run(
      async () => {
        if (name) await api.rename(name);
        const { review } = await api.share(id, to);
        if (to === 'everyone' && review !== 'held') openWith(id);
      },
      () => (to === 'family' && !value?.isAnswer ? go({ at: 'family' }, { replace: true }) : toMe()),
    );
  const choose = (to: Exclude<Audience, 'me'>) => (value?.named ? post(to) : setAudience(to));

  if (!value || work.why || asking) {
    return (
      <section class="b-screen">
        <Closer onClose={toMe} />
        {work.why ? (
          <TryAgain why={work.why} onAgain={work.forget} />
        ) : asking ? (
          <Sure
            {...text.me.sure}
            yes={text.me.delete}
            no={text.me.keep}
            wait={work.busy && text.me.wait}
            onYes={() => work.run(() => api.remove(id), toMe)}
            onNo={() => setAsking(false)}
          />
        ) : (
          <NotYet why={why} onAgain={again} />
        )}
      </section>
    );
  }

  const { telling, isAnswer, onlyFamily } = value;
  return (
    <section class="b-screen">
      <Finished
        video={<Video film={[telling]} label={titleOf(telling.story, telling.part, lang)} />}
        onClose={toMe}
      >
        <Beside>
          <Title>{isAnswer ? text.me.yourAnswer : text.video.choosing}</Title>
          <TextButton onClick={() => setAsking(true)}>{text.me.delete}</TextButton>
        </Beside>
        {work.busy ? (
          <p role="status">{text.me.wait}</p>
        ) : audience ? (
          <NameField tapped onName={(name) => post(audience, name)} />
        ) : isAnswer ? (
          <Button onClick={() => choose('family')}>{text.family.send}</Button>
        ) : (
          <Pair>
            {!onlyFamily && <Button onClick={() => choose('everyone')}>{text.video.everyone}</Button>}
            <Button onClick={() => choose('family')}>{text.video.family}</Button>
          </Pair>
        )}
      </Finished>
    </section>
  );
}
