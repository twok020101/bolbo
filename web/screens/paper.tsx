import { useEffect, useRef, useState } from 'preact/hooks';
import type { PaperLine } from '../../shared/api.ts';
import type { Book } from '../../shared/book.ts';
import { isLanguage, LANGUAGES, type Language } from '../../shared/languages.ts';
import { PHOTOS } from '../../shared/limits.ts';
import { api } from '../api.ts';
import { putOnShelf } from '../book/library.ts';
import { paperBook } from '../book/paper.ts';
import { shrink } from '../book/photo.ts';
import { Button, Flap } from '../design/parts/buttons.tsx';
import { usePhotoConsent } from '../design/parts/consent.tsx';
import { Choice, Photos } from '../design/parts/paper.tsx';
import { Prompt } from '../design/parts/prompt.tsx';
import { Closer } from '../design/parts/top.tsx';
import { TryAgain } from '../design/parts/trouble.tsx';
import { asPerson } from '../person.ts';
import { go, leave } from '../route.ts';
import { useLang } from '../session.ts';
import { useWork } from '../wait.ts';
import { words } from '../words.ts';

/** `lines` once it was read, in `lang`, so that no page is paid for twice. */
type Photo = { url: string; file: Blob; lang?: Language; lines?: PaperLine[] };

const languages = Object.entries(LANGUAGES).map(([id, { own }]) => ({ id, name: own }));

/** The pages of a paper book, one photo each. Sarvam reads them, and then it is a book like any other. */
export function Paper() {
  const lang = useLang();
  const { paper } = words[lang];
  const input = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [language, setLanguage] = useState<Language>(lang);
  const [note, setNote] = useState<string>();
  /** The page that is being read, counted from 1. */
  const [now, setNow] = useState(0);
  // It stands above the photos, and they may have gone down past it.
  useEffect(() => {
    if (note) scroll.current?.scrollTo({ top: 0 });
  }, [note]);
  const adding = useWork();
  const reading = useWork();
  const consent = usePhotoConsent();

  const latest = useRef(photos);
  latest.current = photos;
  useEffect(
    () => () => {
      for (const { url } of latest.current) URL.revokeObjectURL(url);
    },
    [],
  );

  const add = (files: File[]) => {
    setNote(undefined);
    void adding.run(async () => {
      for (const file of files.slice(0, PHOTOS - latest.current.length)) {
        try {
          const small = await shrink(file);
          setPhotos((all) => [...all, { url: URL.createObjectURL(small), file: small }]);
        } catch (error) {
          console.warn(error);
          setNote(paper.noPhoto);
        }
      }
    });
  };
  const remove = (gone: Photo) => {
    URL.revokeObjectURL(gone.url);
    setNote(undefined);
    setPhotos((all) => all.filter((photo) => photo !== gone));
  };

  /** Undefined when a page has no words. */
  async function read(): Promise<Book | undefined> {
    const pages: PaperLine[][] = [];
    for (const [i, photo] of photos.entries()) {
      setNow(i + 1);
      if (photo.lang !== language || !photo.lines) {
        photo.lines = (await api.readPhoto(language, photo.file)).lines;
        photo.lang = language;
      }
      if (!photo.lines.length) {
        setNote(paper.noWords(i + 1));
        return;
      }
      pages.push(photo.lines);
    }
    const day = new Date().toLocaleDateString(`${lang}-IN`, { day: 'numeric', month: 'long' });
    return putOnShelf(paperBook(pages, language, paper.named(day)));
  }
  const start = () => {
    setNote(undefined);
    void reading.run(
      () => asPerson(read),
      (book) => {
        const [first] = book?.sections ?? [];
        if (book && first) go({ at: 'read', story: book.id, part: first.n }, { replace: true });
      },
    );
  };

  const take = () => input.current?.click();
  const isBusy = adding.busy || reading.busy;
  const asking = <Prompt sub={note ? <span role="alert">{note}</span> : paper.how}>{paper.ask}</Prompt>;
  return (
    <section class="b-screen b-paper-pages">
      <Closer onClose={() => leave({ at: 'books' })} />
      {reading.why ? (
        <>
          {asking}
          <TryAgain why={reading.why} onAgain={start} />
        </>
      ) : (
        <div class="b-scroll" ref={scroll}>
          {asking}
          <Choice
            label={paper.language}
            options={languages}
            value={language}
            off={isBusy}
            onChoose={(id) => isLanguage(id) && setLanguage(id)}
          />
          <Photos
            photos={photos.map((photo, i) => ({
              url: photo.url,
              name: paper.page(i + 1),
              remove: paper.remove(i + 1),
              onRemove: isBusy ? undefined : () => remove(photo),
            }))}
            now={reading.busy ? now - 1 : undefined}
          />
          {photos.length > 0 && photos.length < PHOTOS && !isBusy && (
            <Button onClick={take}>{paper.more}</Button>
          )}
        </div>
      )}
      {isBusy ? (
        <p class="b-wait" role="status">
          {adding.busy ? paper.adding : paper.reading(now, photos.length)}
        </p>
      ) : (
        !reading.why && (
          <Flap onClick={() => (photos.length ? consent.first(start) : take())}>
            {photos.length ? paper.read : paper.take}
          </Flap>
        )
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        aria-label={paper.take}
        hidden
        onChange={({ currentTarget }) => {
          add([...(currentTarget.files ?? [])]);
          // So that the same photo can be chosen again.
          currentTarget.value = '';
        }}
      />
      {consent.sheet}
    </section>
  );
}
