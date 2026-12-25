import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { TellingView } from '../../shared/api.ts';
import type { Lang, Part, Stage, Story } from '../../shared/story.ts';
import { api } from '../api.ts';
import { Button, TextButton } from '../design/parts/buttons.tsx';
import { Notice, NotLoaded } from '../design/parts/notice.tsx';
import { Page, PageEnd, PartBar } from '../design/parts/page.tsx';
import { Places } from '../design/parts/top.tsx';
import { goToPlace, placeIn } from '../place.ts';
import { go } from '../route.ts';
import { keepReading, placeKept, setLang, useLang, useReading } from '../session.ts';
import { loadStage } from '../stage/files.ts';
import { allStories, loadPart, storyOf } from '../stories.ts';
import { words } from '../words.ts';

type Loaded = { text: Part; art: Stage['art'] };

async function load(story: string, part: number): Promise<Loaded | 'gone'> {
  // Together, so that no picture pushes the words around after someone has begun to read.
  const [text, { art }] = await Promise.all([loadPart(story, part), loadStage(story, part)]);
  return text ? { text, art } : 'gone';
}

/** One part of a story. `from` is the telling that brought them here. */
export function Read({ story: id, part, from }: { story: string; part: number; from?: string }) {
  const lang = useLang();
  const reading = useReading();
  const [page, setPage] = useState<Loaded | 'gone' | 'offline'>();

  useEffect(() => {
    load(id, part).then(setPage, () => setPage('offline'));
  }, [id, part]);

  const story = storyOf(id);
  const missing = !story || page === 'gone';
  return (
    <section class="b-screen">
      <Places now={missing ? undefined : 'read'} reading={reading} />
      {missing ? (
        <Notice what={words[lang].read.noPage}>
          <Button onClick={() => go(story ? { at: 'read', story: id, part: 1 } : reading)}>
            {story ? words[lang].readPart(1) : words[lang].places.read}
          </Button>
        </Notice>
      ) : page === 'offline' ? (
        <NotLoaded />
      ) : page ? (
        <Text story={story} part={part} from={from} {...page} />
      ) : (
        <>
          <PartBar part={part} parts={story.parts} lang={lang} onLang={setLang} />
          <div class="b-page" />
        </>
      )}
    </section>
  );
}

function Text({ story, part, from, text, art }: { story: Story; part: number; from?: string } & Loaded) {
  const lang = useLang();
  const say = words[lang];
  const { scroller, page, onLang } = usePlace(story.id, part, lang);
  const next = useNextTelling(story.id, part, from);

  const last = part === story.parts;
  const tellable = story.tellable.includes(part);
  const turn = last ? 1 : part + 1;

  return (
    <>
      <PartBar part={part} parts={story.parts} lang={lang} onLang={onLang} />
      <div class="b-scroll" ref={scroller}>
        <Page story={story} part={part} lang={lang} text={text} art={art} pageRef={page}>
          {next && (
            <TextButton onClick={() => go({ at: 'watch', id: next.id })}>
              {say.read.hear(next.name, part)}
            </TextButton>
          )}
          {last && (
            <a class="b-text" href={story.original.url} target="_blank" rel="noreferrer">
              {story.original.label[lang]}
            </a>
          )}
        </Page>
        {tellable ? (
          <PageEnd onClick={() => go({ at: 'tell', story: story.id, part })}>{say.read.tellIt}</PageEnd>
        ) : (
          <PageEnd onClick={() => go({ at: 'read', story: story.id, part: turn })}>
            {last ? say.read.startOver : say.readPart(turn)}
          </PageEnd>
        )}
        <nav class="b-other-stories">
          {allStories
            .filter(({ id }) => id !== story.id)
            .map(({ id, title }) => (
              <TextButton key={id} onClick={() => go({ at: 'read', story: id, part: 1 })}>
                {say.read.other(title[lang])}
              </TextButton>
            ))}
        </nav>
      </div>
    </>
  );
}

/** Keeps someone's place: in the other language, after a look at another screen, and on their next visit. */
function usePlace(story: string, part: number, lang: Lang) {
  const scroller = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLElement>(null);
  const place = useRef(placeKept(story, part));

  useLayoutEffect(() => {
    const [box, sheet, kept] = [scroller.current, page.current, place.current];
    if (!box || !sheet || !kept) return;
    goToPlace(box, sheet, kept);
    // The story's typeface may come later and move the lines. Whoever has begun to scroll is left alone.
    const there = box.scrollTop;
    void document.fonts.ready.then(() => box.scrollTop === there && goToPlace(box, sheet, kept));
  }, [lang]);

  // Not useEffect, which cleans up after the page is gone. By then there is no place left to measure.
  useLayoutEffect(() => {
    const [box, sheet] = [scroller.current, page.current];
    if (!box || !sheet) return;
    sheet.querySelector('h1')?.focus({ preventScroll: true });
    // Whoever has read to the end begins at the top the next time.
    const finished = () => sheet.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom;
    const keep = () => keepReading({ story, part, place: finished() ? undefined : placeIn(box, sheet) });
    keep();
    // The last thing a phone tells a page before it is closed.
    document.addEventListener('visibilitychange', keep);
    return () => {
      keep();
      document.removeEventListener('visibilitychange', keep);
    };
  }, [story, part]);

  const onLang = (next: Lang) => {
    if (scroller.current && page.current) place.current = placeIn(scroller.current, page.current);
    setLang(next);
  };
  return { scroller, page, onLang };
}

/** This part, told by whoever brought them here. */
function useNextTelling(story: string, part: number, from?: string) {
  const [view, setView] = useState<TellingView>();

  useEffect(() => {
    // It is only an offer: without it the page is complete.
    if (from) api.telling(from).then(setView, () => undefined);
  }, [from]);

  if (!view?.next || view.mine) return;
  const { telling, teller, next } = view;
  return telling.story === story && telling.part + 1 === part ? { id: next, name: teller.name } : undefined;
}
