import { useRef, useState } from 'preact/hooks';
import type { MyTelling } from '../../shared/api.ts';
import { api } from '../api.ts';
import { Quiet, TextButton } from '../design/parts/buttons.tsx';
import { Heading } from '../design/parts/heading.tsx';
import { HeartsRow } from '../design/parts/hearts.tsx';
import { Sure } from '../design/parts/sure.tsx';
import { Tile, Tiles } from '../design/parts/tile.tsx';
import { Places } from '../design/parts/top.tsx';
import { NotYet, Trouble } from '../design/parts/trouble.tsx';
import { firstPart, myTellings, newsOf, nextPart, ownStories } from '../mine.ts';
import { go } from '../route.ts';
import { newHearts, sawHearts, setLang, useLang } from '../session.ts';
import { titleOf } from '../stories.ts';
import { useLoad, useWork } from '../wait.ts';
import { type Words, words } from '../words.ts';

/** What your tellings did, and the way to the next part. */
export function Me() {
  const text = words[useLang()].me;
  const { value: tellings, why, again } = useLoad(myTellings);
  const [asking, setAsking] = useState(false);
  const deleting = useWork();

  const deleteAll = () =>
    deleting.run(
      async () => {
        await Promise.all((tellings ?? []).map(({ id }) => api.remove(id)));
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
    <section class="b-screen">
      <Places now="me" reading={{ at: 'read', ...(nextPart(ownStories(tellings ?? [])) ?? firstPart()) }} />
      <Heading>{text.title}</Heading>
      <div class="b-scroll">
        {deleting.why ? (
          <Trouble why={deleting.why} onAgain={afterFailure} />
        ) : asking ? (
          <Sure
            {...text.sureAll}
            yes={text.delete}
            no={text.keep}
            wait={deleting.busy && text.wait}
            onYes={deleteAll}
            onNo={() => setAsking(false)}
          />
        ) : tellings ? (
          <Tellings tellings={tellings} onDeleteAll={() => setAsking(true)} />
        ) : (
          <NotYet why={why} onAgain={again} />
        )}
      </div>
    </section>
  );
}

function Tellings({ tellings, onDeleteAll }: { tellings: MyTelling[]; onDeleteAll: () => void }) {
  const lang = useLang();
  const otherLang = lang === 'hi' ? 'en' : 'hi';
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
    const { part, hearts, fan } = last;
    const news = newsOf(last);
    if (news !== 'liked') return text.me.news[news](part);
    return fresh ? text.me.news.told(part) : text.me.liked(part, fan ? hearts - 1 : hearts, fan);
  };

  return (
    <>
      <HeartsRow
        fold={next ? text.readPart(next.part) : text.me.others}
        onFold={() => go(next ? { at: 'read', ...next } : { at: 'watch' })}
        fresh={fresh}
        from={newestTile}
        onLanded={landed}
      >
        <p>{sentence()}</p>
        {last && next && last.asks > 0 && <p>{text.me.waiting(last.asks, next.part)}</p>}
      </HeartsRow>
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
        {others.map((telling) => (
          <Tile
            key={telling.id}
            story={telling.story}
            part={telling.part}
            lamp={telling.replyTo ? 'parrot' : 'haldi'}
            label={
              telling.replyTo
                ? `${text.me.yourAnswer}, ${text.part(telling.part)}`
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
        <TextButton lang={otherLang} onClick={() => setLang(otherLang)}>
          {text.otherLang}
        </TextButton>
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
