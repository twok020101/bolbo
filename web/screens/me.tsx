import { useRef, useState } from 'preact/hooks';
import type { MyTelling } from '../../shared/api.ts';
import { removeAll } from '../book/sent.ts';
import { Asker } from '../design/parts/asker.tsx';
import { Quiet, TextButton } from '../design/parts/buttons.tsx';
import { Heading } from '../design/parts/heading.tsx';
import { HeartsRow } from '../design/parts/hearts.tsx';
import { OtherLangBelow } from '../design/parts/lang.tsx';
import { Sure } from '../design/parts/sure.tsx';
import { Tile, Tiles } from '../design/parts/tile.tsx';
import { Places } from '../design/parts/top.tsx';
import { NotYet, TryAgain } from '../design/parts/trouble.tsx';
import { useWide } from '../design/parts/wide.ts';
import { firstPart, type Mine, myFilms, myPage, newsOf, nextPart, ownStories } from '../mine.ts';
import { go } from '../route.ts';
import { newHearts, sawHearts, useLang } from '../session.ts';
import { bookOf, partName, titleOf } from '../stories.ts';
import { useLoad, useWork } from '../wait.ts';
import { type Words, words } from '../words.ts';

/** What your tellings did, and the way to the next part. */
export function Me() {
  const text = words[useLang()].me;
  const { value: mine, why, again } = useLoad(myPage);
  const [asking, setAsking] = useState(false);
  const deleting = useWork();

  const deleteAll = () =>
    deleting.run(
      async () => {
        await removeAll();
        await again();
      },
      () => setAsking(false),
    );
  /** Some of it may be gone already, so the list is fetched again first. */
  const afterFailure = () => {
    deleting.forget();
    again();
  };

  return (
    <section class="b-screen b-full b-me">
      <Places now="me" />
      <Heading>{text.title}</Heading>
      <div class="b-scroll">
        {deleting.why ? (
          <TryAgain why={deleting.why} onAgain={afterFailure} />
        ) : asking ? (
          <Sure
            {...text.sureAll}
            yes={text.delete}
            no={text.keep}
            wait={deleting.busy && text.wait}
            onYes={deleteAll}
            onNo={() => setAsking(false)}
          />
        ) : mine ? (
          <Tellings {...mine} onDeleteAll={() => setAsking(true)} />
        ) : (
          <NotYet why={why} onAgain={again} />
        )}
      </div>
    </section>
  );
}

function Tellings({ id: me, tellings, onDeleteAll }: Mine & { onDeleteAll: () => void }) {
  const lang = useLang();
  const wide = useWide();
  const text = words[lang];
  const [last] = ownStories(tellings);
  const next = nextPart(ownStories(tellings));
  const family = ownStories(tellings).filter(({ audience }) => audience === 'family');
  const others = tellings.filter((telling) => !family.includes(telling));

  const newestTile = useRef<HTMLButtonElement>(null);
  const [fresh, setFresh] = useState(last && newsOf(last) === 'liked' ? newHearts(last.id, last.hearts) : 0);
  const landed = () => {
    if (last) sawHearts(last.id, last.hearts);
    setFresh(0);
  };

  /** The hearts are told once they have landed. */
  const sentence = () => {
    if (!last) return text.me.none;
    const { hearts, fan } = last;
    const part = partName(last.story, last.part, lang);
    const news = newsOf(last);
    if (news !== 'liked') return text.me.news[news](part);
    return fresh ? text.me.news.told(part) : text.me.liked(part, fan ? hearts - 1 : hearts, fan);
  };

  return (
    <>
      <HeartsRow
        fold={next ? text.readIt(partName(next.story, next.part, lang)) : text.me.others}
        onFold={() => go(next ? { at: 'read', ...next } : { at: 'watch' })}
        fresh={fresh}
        from={newestTile}
        onLanded={landed}
      >
        <p>{sentence()}</p>
        {last && next && last.asks > 0 && (
          <p>{text.me.waiting(last.asks, partName(next.story, next.part, lang))}</p>
        )}
      </HeartsRow>
      {wide && !tellings.length && <Asker {...firstPart()} />}
      <Tiles>
        {family[0] && (
          <Tile
            story={family[0].story}
            part={family[0].part}
            lamp="parrot"
            label={text.family.title}
            onClick={() => go({ at: 'family' })}
            tileRef={family[0] === last ? newestTile : undefined}
          />
        )}
        {myFilms(tellings).map(({ story, parts: [part = 1, ...rest] }) => (
          <Tile
            key={story}
            story={story}
            part={part}
            lamp="monsoon"
            label={text.film.yours(bookOf(story)?.title[lang] ?? '')}
            note={text.film.parts(rest.length + 1)}
            onClick={() => go({ at: 'film', teller: me, story })}
          />
        ))}
        {others.map((telling) => (
          <Tile
            key={telling.id}
            story={telling.story}
            part={telling.part}
            lamp={telling.replyTo ? 'parrot' : 'haldi'}
            label={
              telling.replyTo
                ? `${text.me.yourAnswer}, ${partName(telling.story, telling.part, lang)}`
                : titleOf(telling.story, telling.part, lang)
            }
            note={noteOn(telling, text)}
            onClick={() => go({ at: telling.audience === 'me' ? 'me' : 'watch', id: telling.id })}
            tileRef={telling === last ? newestTile : undefined}
          />
        ))}
      </Tiles>
      <Quiet>
        {last && !family[0] && (
          <TextButton onClick={() => go({ at: 'family' })}>{text.family.title}</TextButton>
        )}
        <OtherLangBelow />
        {tellings.length > 0 && <TextButton onClick={onDeleteAll}>{text.me.deleteAll}</TextButton>}
      </Quiet>
    </>
  );
}

function noteOn(telling: MyTelling, { me }: Words): string | undefined {
  const news = newsOf(telling);
  if (news === 'told') return undefined;
  return news === 'liked' ? me.short.hearts(telling.hearts) : me.short[news];
}
