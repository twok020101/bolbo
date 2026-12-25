import { useEffect, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { Button } from '../design/parts/buttons.tsx';
import { FamilyFilms } from '../design/parts/family.tsx';
import { Heading } from '../design/parts/heading.tsx';
import { OtherLang } from '../design/parts/lang.tsx';
import { Notice } from '../design/parts/notice.tsx';
import { Closer, Places } from '../design/parts/top.tsx';
import { NotYet } from '../design/parts/trouble.tsx';
import { withYou } from '../film.ts';
import { useFamilyLink } from '../link.ts';
import { firstPart } from '../mine.ts';
import { go } from '../route.ts';
import { homeNow, useLang } from '../session.ts';
import { useLoad } from '../wait.ts';
import { words } from '../words.ts';
import { AnswerToo } from './answer-too.tsx';

/** Opening a link again changes nothing, so the token stays in the address and the page can be reloaded. */
async function openFamily(token: string) {
  const { id: me, tellings } = await api.join();
  const { teller, ids } = await api.openFamily(token);
  const videos = await Promise.all(ids.map((id) => api.familyVideo(id)));
  const mine = new Set(tellings.map(({ id }) => id));
  return {
    teller,
    isMine: teller.id === me,
    videos: videos.map(({ film }) => ({ film, answer: film.find(({ id }) => mine.has(id))?.id })),
  };
}

/** What a relative sees who opens a family link: who asks, the videos, and the way to answer too. */
export function Invite({ token }: { token: string }) {
  const text = words[useLang()];
  const { value, why, again } = useLoad(() => openFamily(token));
  const [shown, setShown] = useState(0);
  const [answering, setAnswering] = useState(false);
  const link = useFamilyLink();

  useEffect(() => {
    if (value?.isMine) go({ at: 'family' }, { replace: true });
  }, [value]);

  const leave = () => go(homeNow());
  const { film, answer } = value?.videos[shown] ?? {};
  const [asked] = film ?? [];

  if (answering && asked) {
    return (
      <AnswerToo
        to={asked}
        onShared={async () => {
          await again();
          setAnswering(false);
        }}
        onClose={() => setAnswering(false)}
      />
    );
  }

  if (why || !value || !asked) {
    return (
      <section class="b-screen">
        <Closer onClose={leave} />
        {why === 'gone' ? (
          <Notice {...text.family.oldLink}>
            <Button onClick={() => go({ at: 'read', ...firstPart() })}>{text.readPart(1)}</Button>
          </Notice>
        ) : value && !why ? (
          <Notice {...text.family.empty} />
        ) : (
          <NotYet why={why} onAgain={again} />
        )}
      </section>
    );
  }

  return (
    <section class="b-screen">
      {answer ? <Places /> : <Closer onClose={leave} />}
      <Heading
        note={answer ? (link.note ?? text.family.who) : text.answer.onlyFamily}
        aside={!answer && <OtherLang />}
      >
        {answer ? text.family.title : text.family.asks(value.teller.name)}
      </Heading>
      <FamilyFilms
        films={value.videos.map((video) => withYou(video.film, video.answer, text.me.you))}
        shown={shown}
        onShow={setShown}
        newest={answer !== undefined}
        fold={answer ? text.family.send : text.family.join}
        onFold={() => (answer ? link.send(token) : setAnswering(true))}
      />
    </section>
  );
}
