import { useEffect, useState } from 'preact/hooks';
import { api } from '../api.ts';
import { Asker } from '../design/parts/asker.tsx';
import { Button, TextButton } from '../design/parts/buttons.tsx';
import { FamilyFilms } from '../design/parts/family.tsx';
import { Heading } from '../design/parts/heading.tsx';
import { HeartsRow } from '../design/parts/hearts.tsx';
import { Notice } from '../design/parts/notice.tsx';
import { Sure } from '../design/parts/sure.tsx';
import { Places } from '../design/parts/top.tsx';
import { NotYet, TryAgain } from '../design/parts/trouble.tsx';
import { useWide } from '../design/parts/wide.ts';
import { withYou } from '../film.ts';
import { useFamilyLink } from '../link.ts';
import { firstPart, myTellings, nextPart, ownStories } from '../mine.ts';
import { go } from '../route.ts';
import { useLang } from '../session.ts';
import { partName } from '../stories.ts';
import { familyFilm } from '../tellings.ts';
import { useLoad, useWork } from '../wait.ts';
import { words } from '../words.ts';

/** What they told their family with everyone's answers, and the link to send. */
async function loadFamily() {
  const mine = ownStories(await myTellings());
  const next = nextPart(mine) ?? firstPart();
  const sent = mine.filter(({ audience }) => audience === 'family');
  if (!sent.length) return { next, sent, films: [], token: '' };
  const [{ token }, films] = await Promise.all([
    api.familyLink(),
    Promise.all(sent.map(({ id }) => familyFilm(id))),
  ]);
  return { next, sent, films, token };
}

/** The teller's own family: one video at a time, and the link. */
export function Family() {
  const lang = useLang();
  const text = words[lang];
  const { value, why, again } = useLoad(loadFamily);
  const [shown, setShown] = useState(0);
  const [asking, setAsking] = useState(false);
  const renewing = useWork();
  const link = useFamilyLink();
  const wide = useWide();

  // They come back from WhatsApp, and someone may have answered.
  useEffect(() => {
    const look = () => void (document.hidden || again());
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);

  const renew = () =>
    renewing.run(
      async () => {
        await api.familyLink(true);
        await again();
      },
      () => {
        setAsking(false);
        link.setNote(text.family.renewed);
      },
    );

  const { films = [], sent = [], token = '', next = firstPart() } = value ?? {};
  const who = films.length > 1 ? text.family.whoAll : text.family.who;
  const note = link.note ?? (sent[shown]?.review === 'removed' ? text.me.short.hidden : who);
  const calm = films.length > 0 && !asking;

  // On a laptop it looks like You before anything was told.
  if (wide && value && !films.length) {
    return (
      <section class="b-screen b-full b-me">
        <Places inside="me" />
        <Heading>{text.family.title}</Heading>
        <HeartsRow
          fold={text.readIt(partName(next.story, next.part, lang))}
          onFold={() => go({ at: 'read', ...next })}
        >
          <p>{text.family.none.what}</p>
          <p>{text.family.none.now}</p>
        </HeartsRow>
        <Asker {...next} />
      </section>
    );
  }

  return (
    <section class="b-screen">
      <Places inside="me" />
      <Heading
        note={calm ? note : undefined}
        aside={calm && <TextButton onClick={() => setAsking(true)}>{text.family.newLink}</TextButton>}
      >
        {text.family.title}
      </Heading>
      {renewing.why ? (
        <TryAgain why={renewing.why} onAgain={renewing.forget} />
      ) : asking ? (
        <Sure
          {...text.family.sureNew}
          yes={text.family.newLink}
          no={text.me.keep}
          wait={renewing.busy && text.me.wait}
          onYes={renew}
          onNo={() => setAsking(false)}
        />
      ) : films.length ? (
        <FamilyFilms
          films={films.map((film) => withYou(film, film[0]?.id, text.me.you))}
          shown={shown}
          onShow={setShown}
          newest
          fold={text.family.send}
          onFold={() => link.send(token)}
        />
      ) : value ? (
        <Notice {...text.family.none}>
          <Button onClick={() => go({ at: 'read', ...next })}>
            {text.readIt(partName(next.story, next.part, lang))}
          </Button>
        </Notice>
      ) : (
        <NotYet why={why} onAgain={again} />
      )}
    </section>
  );
}
