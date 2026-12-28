# Formats, addresses and tables

The details behind [decisions.md](decisions.md). They change only in a `both:` pull request. The formats themselves are in `shared/`: `telling.ts`, `book.ts` and `story.ts` (the files in `stories/`) and `api.ts` (what the addresses below take and return).

## `Telling`: what the server makes and the stage plays

It follows the shape the finished player already takes. All times are **seconds in the final voice file**, after pauses are cut.

```ts
// shared/telling.ts
export type Word = { w: string; s: number; e: number };
export type Telling = {
  v: 1; id: string; story: string; part: number;
  lang: string;                                   // 'hi-IN': caption font and screen readers
  by: string;                                     // nickname, '' if none yet
  audio: { url: string; secs: number; voice: 'own' | 'bolbo' | 'none'; loud?: string };
                                                  // loud: one digit 0-9 for every 0.1 s
  words: Word[];                                  // captions
  lines: { from: number; to: number; scene: string }[];   // word numbers; 'teller' = big words
  answerAt?: number;                              // when the answer starts; missing if skipped
  thing?: { said: string; name?: string; state: 'drawing' | 'ready' | 'word'; picture?: string };
                                                  // name: what it is in English, to find our own drawing of it
  look?: {                                        // missing in older videos and family answers: as before
    mood: 'funny' | 'scary' | 'tender' | 'sad' | 'exciting' | 'plain';   // light, weather and music
    size: { [character: string]: 'towering' | 'small' };
    cast?: { [character: string]: string };       // the teller's own puppets: one picture with every pose
  };
};
export type Subtitles = { lang: Language; words: Word[]; lines: Telling['lines'] };
                                                  // the same lines in another language, at the same times
export type Film = Telling[];                     // one entry, or a family video with the teller first
```

- The Worker writes `telling.json` once. The drawing arrives later in `thing.json`, and the teller's own characters in `cast.json`. The API adds both.
- **A teller's own characters** are drawn over the story's picture `cast-<id>.jpg`, so every pose stays where `cast.json` in the story's folder says it is. The browser cuts them out. A pose that can't be cut out, or a picture that takes over 4 s to arrive, is played by the story's own puppet.
- **When a puppet or prop appears is not stored.** The stage works it out from the words and `stage-N.json`, so moving a prop also fixes videos already made.
- **Who the teller names is on stage.** `cast` in `stage-N.json` has the people of a section with the words for them. Someone who is named in a scene without them comes on there too. Two people fit, so someone who wasn't named makes room. The teller's own thoughts (`teller`) have no scene: they are said over the one before.
- **In another language** a telling has a `subtitles-<lang>.json` beside it. Only the plate reads it. The puppets go on following the teller's own words, so a translation never changes what happens on the stage. A sentence that has no translation is in there as it was said.
- **In another language aloud** it also has a `voice-<lang>.mp3`, as long as `voice.mp3`. It says those subtitles, 8 s or more at a time, each at the time of the original, so everything else about the telling holds for it too. Sarvam lets a clip be [as long as its sample](https://docs.sarvam.ai/api-reference/voice-cloning/clone), whatever the limit we send, so the sample is never longer than the time there is. Saaras listens to each clip: words that are not in the text are cut out, and a clip that says something else is made again, three times at most. Only while `tellings.likeness` is over 0. An AI storyteller says them with the Sarvam voice in `people.voice`, and once more and faster when a stretch takes longer than its time.
- If Saaras fails, `words` holds one empty word per scene, spread over the voice, so the player needs no second path.
- The final voice file ends with 4 s of silence when there was an answer, so the drawing has time on screen.
- `web/stage/` offers `mount(el, film, { onEnd })`, which returns `{ play, pause, seek, setThing(i, thing), setSubtitles(subtitles), destroy }`, and `unlock()`. Call `unlock()` inside the tap on Done or Skip, or an iPhone may refuse the sound. If it refuses anyway, the stage shows its play sign.

## A book

`shared/book.ts` has the types. What other code relies on:

- **A chapter is a list of blocks, and a block a list of sentences.** A place in a book is `[block, sentence]`, and that is what a page, a highlight, a bookmark and a translation are tied to. A highlight can begin and end at a letter: it also has `letter` and `to`, which is `[block, sentence, letter]`, and a `colour`. Without them it is the whole sentence, in the first colour. Page numbers are never kept. A block with speech in it can have `who`: a name from `shared/casts.ts` for each piece that `speechIn` finds, in order, and `''` for the narrator. If the number is another one, the whole block is the narrator's. `part-N.json` has them in `who`, by the number of the paragraph, where one name can stand for all its pieces.
- **A section's number is chapter x 100 + 1, 2, 3.** What we retold has 1, 2, 3. It is `part` in addresses and in D1. A section that someone has told is never given another number or another end.
- **Only `sections` says what comes next**, what is last and what can be told. Never count on `part + 1`.
- A section can be told when its `tellable` is true. Then `cue-N.json` exists (or `part-N.json`, for what we retold), and `stage-N.json` may.
- **`people.json`** gives everyone in a whole book an id, `p1`, `p2`, for all chapters. `h` is how tall they are, in percent of the stage, where their shape has another height, and `wide` how wide their own drawings are, as a part of that. The stages are made from both, so change them before the stages. An actor's picture is looked for in this order: the teller's own puppet, `pictures/p1-stand` in the book's folder, the plain `girl-stand` in `web/stage/puppets/`, then nobody. A second and third girl of a book are `girl_b-stand` and `girl_c-stand`, with the shadow of the first.
- **`guests.json`** names who can be talked with at the end of a section: `Guest` in `shared/story.ts`. `chapters` and `sections` say where they are there, and without them it is everywhere. `voice` holds two speakers of Bulbul: one for English, one for every other language. `toldBy` says who tells the story as "I", where that is somebody else, or the guest answers as if they were the teller. `lived` goes further, for a guest who is at the middle of such a story: what they lived through in each section, written by hand and told to them as "you". They then get this instead of the text.
- **`tales`** in `book.json` marks a book in which each chapter is a story of its own. A reel then leads to the start of its own story, never into the next one, and a film ends with its story. `short` is the title where a long one is in the way, such as on a video, and `hi` in a chapter is what it is called in Hindi, where the book is in another language. `teller` in a chapter is who says "I" there. The story so far then calls them by that name, and it begins with the story they are in, never with the one before.
- An uploaded book's id is `u_` and 32 hexadecimal digits. The phone makes it when the book is brought, and the server keeps the book under the same one. Books on the shelf have short names.
- **On the phone:** `bolbo-book-<id>` in localStorage holds the section, place, the day they last read it, page language, `marks` (highlights) and `folds` (bookmarks), and for an own book `sent`: missing until they say yes, `some` while it is on its way, then `all`. `learnt` has the words whose meaning they read, each with its sentence, and `ends` the sections whose end they saw. `again: {times, day}` says when each comes back, the day counted from 1970. An `end` that doesn't come back any more is `null`. `bolbo-letters` has the size and night; `bolbo-hint` is there once they have seen how a page works; `bolbo-reading` the last book; `bolbo-talk-consent` is there once they agreed to talk with someone from a book, `bolbo-read-consent` once they agreed to be heard while they read aloud; `bolbo-captions` the language of the words on reels, or `told` for the teller's own, missing until they choose. Own books are in IndexedDB, `bolbo`, with `readOnly`: the sections that the server found to be only for reading, or `all`.
- **`closed`** marks a book that is known only from a video: the title, the author, and the sections up to the one that was told. `nextSection` finds nothing in it.

## Addresses

`me` = has the cookie. `see` = passes the `SEE` rule below. Not allowed is always 404. Every write checks the owner first.

| Address | Who | What |
| --- | --- | --- |
| `POST /api/me` | anyone | Makes the cookie. `{judge?}` puts this person on the judges' pot |
| `GET`, `PATCH /api/me` | me | My tellings, who is waiting, my name. `GET` says `null` to someone without the cookie, so that a newcomer's browser logs no error. The name can't change once a telling is shared with everyone, or is being checked for that |
| `DELETE /api/me` | me | Everything: every telling with its answers, and every book |
| `POST /api/tellings` | me | `{id, story, part, consent}`. Counts towards 5 a day. An older `consent` is kept as it is: that page was open when the words changed |
| `PUT /api/tellings/:id/pieces/:n` | owner | n is 0 to 6. MP3 under 28 s, 1 MB at most. Returns `{words, fillers}` |
| `PUT /api/tellings/:id/pieces/:n/words` | AI storyteller | `{words}`: what the script says, at the times when it was heard. Before the scenes |
| `PUT /api/tellings/:id/words` | AI storyteller | `{words}`: the same for a finished telling. Its scenes stay where they are, and its other languages are deleted, so that they are made again |
| `PUT /api/tellings/:id/subtitles/:lang` | AI storyteller | `{changes: [{now, better}]}`: other words for some of a translation, in the same time. `now` is what stands there, within one scene. The voice in that language is deleted, so that it is made again. 400 when `now` isn't there |
| `POST /api/tellings/:id/speak` | owner | `{text}`, 300 characters at most. Returns Bulbul's MP3. The browser then joins it like a recording |
| `POST /api/tellings/:id/scenes` | owner | Called during the question. A scene for each sentence, and the mood |
| `POST /api/tellings/:id/cast` | owner | `{pieces}`. Called during the question. The addresses of the teller's own characters, copied from their last telling of this story or drawn now. `{}` when there are none. Not for family answers |
| `POST /api/tellings/:id/make` | owner | `{cuts, secs, loud, answerAt?, answerText?}`. Returns the `Telling`. The phone plays its own copy at once |
| `PUT /api/tellings/:id/voice` | owner | The final MP3, 1.25 MB at most. Written once, never replaced |
| `POST /api/tellings/:id/draw` | owner | Draws the object, or returns the one already drawn |
| `POST /api/books/:id/sections/:n/:lang` | me | The section in another language, `{lang, from, blocks}`: the sentences of each block. Made once for everyone, then read from R2 |
| `POST /api/books/:id/sections/:n/word` | me | `{block, sentence, word, lang, page?}`. What the word means there, in a few words of `lang`. `page` is the language of the page it was tapped on, needed when that isn't the book's own. Kept like a translation |
| `POST /api/books/:id/sections/:n/aloud` | me | `{block, sentence, letter?, lang, isWord?}`. The breath that begins there on a page in `lang`, as an MP3. 404 when none begins there: `shared/breaths.ts` says where they do. With `isWord` only the word that begins there. Made once for everyone, then read from R2 |
| `GET /api/books/:id/sections/:n/follow/:lang` | me | A WebSocket, only from our own pages. Someone reads a page in `lang` aloud. The phone sends their voice in pieces of 0.2 s: 16 kHz, one channel, 16-bit whole numbers. Back comes `{text, isLast}`, what was heard since they last paused; the first one is empty and says that Saaras listens. When it can't go on, the line closes with 4000 and a reason: `full`, `failed` or `bad`. Kept nowhere |
| `POST /api/books` | me | Starts an upload, or goes on with it: id, title, author, language, chapters and sections, 300 KB at most. Returns the book and `has`, the chapters that are there. `books` when they have three already |
| `PUT /api/books/:id/chapters/:n` | book's owner | One chapter as blocks, 1 MB at most. With the last one the book waits for approval |
| `POST /api/books/:id/sections/:n/so-far` | me | `{at, lang}`: what happened in the book until paragraph `at` of section n, only from what stands before it. Returns `{says, lang, sound?}`. `sound` is an MP3 in base64, missing when Bulbul fails. Made once for everyone who stopped there, and kept in R2. 404 when there is nothing to tell yet, and in a holy text |
| `PUT /api/books/:id/sections/:n/hear?page=` | me | A question to the book, asked in section n. MP3 of at most 28 s. Returns `{text, lang?}`: what they meant to say, without “umm”. `page` is the language of a story we retold. Kept nowhere |
| `POST /api/books/:id/sections/:n/ask` | me | `{at, lang, page?, asked}`: the answer in `lang`, only from what stands before paragraph `at` of section n. Returns `{says?, lang, sound?, where?, isCare?}`. No `says`: the pages until there don't tell. `where` is the line that shows it, `{chapter, at, line, lang}`. `sound` is an MP3 in base64, missing when Bulbul fails. `isCare` as in a talk. Kept nowhere. 404 in a holy text |
| `POST /api/books/:id/sections/:n` | book's owner | Makes the section tellable. Returns `{tellable: true, start, question, stage, onlyFamily}`, or `{tellable: false, all}` for a holy text. Needs only the chapter it is in. Made once, then read from R2 |
| `GET /api/books`, `/api/books/:id`, `/api/books/:id/chapters/:n` | me, book's owner | My uploads, and what is in one |
| `DELETE /api/books/:id` | book's owner | Removes the text. Its title stays while there are videos of it |
| `POST /api/meet/:id/:n` | me | Who can be talked with after section n: `{guests: [{id, name, picture, h}], never}`. In an uploaded book Sarvam finds them the first time, up to two, and they are kept in R2. Nobody in a holy text, in one that is not for everyone, or in a book without made-up people. `never`: that is so in the whole book |
| `PUT /api/meet/:id/:n/hear` | me | What a reader says to someone from the book, at the end of section n. MP3 of at most 28 s. Returns `{text, lang?}`. Kept nowhere |
| `POST /api/meet/:id/:n/:guest` | me | `{lang, page?, talk}`: everything said until now, the reader last, or `[]` for the greeting. `page` is the language of a story we retold. Returns `{says, lang, sound?, isOver, isCare?}`. `sound` is an MP3 in base64, missing when Bulbul fails. `isCare`: Bolbo itself speaks, because the reader seems to be in danger. Only the greeting is kept, in R2, for everyone |
| `POST /api/meet/:id/:n/recall/:lang/:i` | me | The first or second question (`i` is 1 or 2) about section n, for someone who read it some days ago. The first guest of that section asks. Returns `{asks, tells, line, sound?: {asks, tells}}`: what they ask, what they say once it is answered, and the writer's sentence with the answer. Made once for everyone and kept in R2. 404 where nobody can be met |
| `POST /api/meet/:id/:n/recall/:lang/:i/check` | me | `{said}`, up to 200 characters. Returns `{knew, care?}`: whether they still knew it, by its meaning. `care` is a reply of Bolbo itself, as in a talk. What they said is kept nowhere |
| `POST /api/paper/:lang` | me | A photo of one page of a paper book in that language, a JPEG of 3 MB at most. Returns `{lines: [{k, t}]}` in the order they are read, `k` being `h2`, `p` or `quote`, or no lines when there are no words on it. Kept nowhere |
| `GET /api/tellings/:id` | see | `{telling, hearted, asked, hasNext, mine, audience, review}`, and the heart count only if this person has hearted it |
| `GET /api/tellings/:id/subtitles/:lang` | see | What it says in another language, if that was made already |
| `POST /api/tellings/:id/subtitles/:lang` | see | The same, made now if it has to be. Not for the language it was told in, and only when the telling is `readable`: it has words, and its teller agreed to version 2 of `shared/consent.ts` or a later one |
| `PUT /api/tellings/:id/likeness` | owner | `{version}`: that of `LIKENESS` in `shared/consent.ts` when they allow a voice like theirs, 0 when they take it back, which deletes those voices. Only for a `readable` telling with at least 5.5 s of their own voice, or one of an AI storyteller |
| `POST /api/tellings/:id/voices/:lang` | see | Makes that voice now if it has to be. Then it is at `/api/media/:id/voice-<lang>`. 404 when its teller hasn't allowed it |
| `PATCH /api/tellings/:id` | owner | `{audience: 'family' \| 'everyone'}`. Never everyone for a section that is `onlyFamily` |
| `DELETE /api/tellings/:id` | owner, or the teller for an answer | Removes everything |
| `PUT /api/tellings/:id/heart`, `/ask`, `/report` | see, not your own | Once each. `DELETE` takes back a heart |
| `POST /api/tellings/:id/answers` | family | `{id, consent}`. A family answer is a telling with `reply_to` |
| `GET /api/tellings/:id/answers` | see | The family video, and what is known of its book when someone uploaded that |
| `GET /api/media/:id/voice`, `/voice-<lang>`, `/picture`, `/cast-<character>` | see | Supports byte ranges: 206, or 416 past the end |
| `PUT /api/tellings/:id/watched` | anyone | `{heard, followed}`: the furthest they got, in milliseconds. Sent when a video leaves the screen. Not counted for their own, for a family's, or without a cookie |
| `GET /api/feed`, `/api/feed/following` | anyone | The whole order, and the first 5 tellings. What this person has told, watched or tapped comes last. The app itself opens once with what they have just told everyone |
| `GET /api/people/:id`, `PUT`, `DELETE .../follow` | anyone, me | Public tellings only |
| `GET /api/people/:id/films/:story` | anyone | The same, with only the tellings of that book that follow each other, in the order of the book. 404 when there are no two |
| `GET /api/feed/films` | anyone | Up to 24 of those, `[{teller, story, parts}]`, the most liked first, and a book again only after all the others. Only of books on the shelf |
| `POST /api/family/open` | me | `{token}`, sent by the page `/f#token` when it opens. The token stays in the address, or a reload would lose the family |
| `POST /api/family/link` | me | A new link. Removes everyone who joined with the old one |
| `PUT /api/admin/tellers/:ai` | admin key | `{name, voice}`. Gives the cookie of one of our AI storytellers, who is added the first time. For `scripts/ai-tellers.ts` |
| `/api/admin/*` | admin key, in the header `x-admin-key` | Approve or refuse a book or a telling, hide, limits, stop all spending, move this browser to the testing pot. What it sends is in `shared/admin.ts`. Not built yet: the closing clean-up |
| `GET /api/health` | anyone | Version, real or fake AI, no counts |

## Limits

| What | Limit |
| --- | --- |
| Talking | 45 s of speech, 2 minutes in all; answer 10 s, 20 s in all. After that much speech, up to 4 s more to finish the sentence |
| A talk with someone from a book | 6 turns. 20 s of speech each, 27 s in all, or 200 characters typed. An answer of 700 characters at most |
| Cost reserved before a call | 50 paise a piece (two Saaras calls), 5 a 105B or Prism call, 60 for Bulbul, 12 for a piece of a page or for a whole telling in another language, 60 for a photo of a page, 2 for what a word means, a quarter of a paisa for each letter that a book is read aloud with, twice that for an AI storyteller, a whole one for a copied voice, 1 cent a picture. For a section of an uploaded book by its length: 13 to 34 in all for sections like those on the shelf. A teller's first video of a story draws two characters and the answer: 3 cents. Later ones only the answer. Check 105B's price on 1 January: its docs call today's price introductory |
| New people; uploads, photos of pages among them; hearts, asks and reports; videos watched | 30; 120; 60; 600 each minute from one network |
| Translations of books and tellings, voices in another language, and word meanings; new books; their chapters | 30; 10; 600 each minute from one network |
| Turns of talks with someone from a book, heard or answered | 60 each minute from one network |
| Pieces of a book read aloud | 120 each minute from one network. The shelf has a pot of its own for it, `sarvam:reading`: Rs 150 a day and Rs 400 in all |
| Reading aloud to Bolbo | 10 minutes at a time, 58 paise for each minute that begins, from the pot for talks. It opens as often as turns of talks |
| A paper book | 10 photos |
| An uploaded book | 3 for each person, 250,000 words, 1,000 chapters, 9 MB of text |
| A file someone brings | 30 MB, 250,000 words, 3,000 files inside, 12 MB of text after unpacking. Refused as `not-epub`, `locked`, `no-words`, `too-big` or `broken` |
| Reports | 3 per person a day |
| Time limits | Saaras 6 s, 105B 3 s, a piece of a page or a telling in another language 20 s, its voice 35 s, a photo of a page 38 s, Bulbul 6 s, or 12 s for a piece of a book, FLUX 20 s, and 35 s for a character in every pose. The video waits at most 12 s for the characters |
| Cookie | `__Host-bolbo; HttpOnly; Secure; SameSite=Lax`, 30 days |

**Content policy:** `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`. Also `nosniff`, and `Permissions-Policy: microphone=(self), camera=(), geolocation=()`. Set it in `public/_headers` and in the Worker: each covers only its own responses.

## Recording on phones

- Record `audio/webm;codecs=opus` if the browser can, otherwise `audio/mp4`. iOS 26.0 and 26.1 [lose the end of MP4 recordings](https://bugs.webkit.org/show_bug.cgi?id=299164). If the decoded sound is over 1 s shorter than the time recorded, say so and offer to tell it again.
- Stop every microphone track, then set `navigator.audioSession.type = 'playback'`, before any sound plays. iOS 27 [crackles while the microphone is open](https://bugs.webkit.org/show_bug.cgi?id=326286).
- Send Saaras the sound **before** noise removal. Take 69 ms off its times, because MP3 pieces start that much late (measured on a computer).
- Time noise removal on the first 5 s. If the whole clip would take over 10 s, skip it.
- Never point `<audio>` at a file shipped with the app: Cloudflare's static files [ignore byte ranges](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), which iPhones need. Local testing hides this.

## Versions that ran together

Node 22.24, cf 1.4.0, @cloudflare/vite-plugin 2.2.3, vite 8.4.6, vitest 5.1.2, @cloudflare/vitest-plugin 1.13.2, hono 5.0.5, preact 11.3.0, @preact/preset-vite 2.10.6, zod 4.6.7, typescript 7.1.2, @biomejs/biome 2.6.12, @playwright/test 1.63.0.

- Run `cf build` before `tsc`, because it makes the types.
- Keep `vitest.config.ts` separate from `vite.config.ts`.
- Playwright should start `npx vite`, not `cf dev`, or it never exits.
- `.npmrc` has `ignore-scripts=true`, so `npm run setup` installs the pre-commit hook.
- The four keys are declared in `cloudflare.config.ts` only while `AI` is `'real'`, because Cloudflare refuses a deploy without a declared one. `cf deploy --secrets-file` uploads every line of the file, declared or not, and later deploys keep what is there. README.md has the steps.
- `/assets/*` is kept for a year, so a missing file there has to be a 404. With `notFoundHandling: 'single-page-application'` it was the page, and a phone would have kept that instead of the script.

## Database

Nine tables. Only ever add columns: rebuilding `tellings` silently erased every heart in our test.

```sql
-- Nothing anyone said is stored here. Words, timings, voices and pictures are files in R2 under t/<telling id>/.
CREATE TABLE people (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,                     -- SHA-256 of the cookie
  name TEXT CHECK (length(name) BETWEEN 1 AND 24),     -- NULL until they share
  family_token TEXT UNIQUE,                            -- 128 random bits, returned only to this person
  pot TEXT NOT NULL DEFAULT 'public' CHECK (pot IN ('public','judge','testing')),
  day TEXT NOT NULL DEFAULT '', made INTEGER NOT NULL DEFAULT 0,   -- tellings started today; survives Delete
  created_at INTEGER NOT NULL
) STRICT;
CREATE TABLE members (                                 -- who has opened whose family link
  teller_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (teller_id, person_id), CHECK (teller_id <> person_id)
) STRICT, WITHOUT ROWID;
CREATE TABLE tellings (                                -- tellings, and family answers to them
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,   -- whose voice
  reply_to TEXT REFERENCES tellings(id) ON DELETE CASCADE,           -- set = a family answer
  space_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,    -- whose family may see it
  story TEXT NOT NULL, part INTEGER NOT NULL,
  consent INTEGER NOT NULL CHECK (consent > 0),        -- version of the words they agreed to
  audience TEXT NOT NULL DEFAULT 'me' CHECK (audience IN ('me','family','everyone')),
  review TEXT NOT NULL DEFAULT 'held' CHECK (review IN ('held','passed','approved','removed')),
  ms INTEGER,                                          -- length of the final voice; NULL = not finished
  created_at INTEGER NOT NULL, shared_at INTEGER,
  public INTEGER NOT NULL GENERATED ALWAYS AS (audience='everyone' AND review IN ('passed','approved')) VIRTUAL,
  CHECK (reply_to IS NULL OR audience <> 'everyone'),  -- a family answer can never be public
  CHECK (reply_to IS NOT NULL OR space_id = person_id),
  CHECK (audience = 'me' OR (ms IS NOT NULL AND shared_at IS NOT NULL))
) STRICT;
CREATE INDEX tellings_feed ON tellings (public, part, shared_at);
CREATE INDEX tellings_person ON tellings (person_id, story, part);
CREATE UNIQUE INDEX tellings_reply ON tellings (reply_to, person_id);  -- one answer each
CREATE TABLE taps (                                    -- kind: heart, ask, report
  telling_id TEXT NOT NULL REFERENCES tellings(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (telling_id, kind, person_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX taps_person ON taps (person_id, telling_id);
CREATE TABLE follows (
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  teller_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (person_id, teller_id), CHECK (person_id <> teller_id)
) STRICT, WITHOUT ROWID;
CREATE TABLE watched (                                 -- how far each person got in a public telling. Never a history
  telling_id TEXT NOT NULL REFERENCES tellings(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  heard INTEGER NOT NULL,                              -- in milliseconds
  followed INTEGER NOT NULL DEFAULT 0,                 -- 1 when they followed its teller from here
  at INTEGER NOT NULL,                                 -- the first time
  PRIMARY KEY (telling_id, person_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX watched_person ON watched (person_id, telling_id);
CREATE TABLE jobs (                                    -- one row per paid step, e.g. 'piece:0:codemix'
  telling_id TEXT NOT NULL REFERENCES tellings(id) ON DELETE CASCADE,
  step TEXT NOT NULL, lease INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 1, done INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (telling_id, step)
) STRICT, WITHOUT ROWID;
CREATE TABLE pots (                                    -- 'sarvam:public' in paise, 'draw:judge' in cents
  id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1,
  day TEXT NOT NULL DEFAULT '', day_used INTEGER NOT NULL DEFAULT 0, day_cap INTEGER NOT NULL,
  total_used INTEGER NOT NULL DEFAULT 0, total_cap INTEGER NOT NULL
) STRICT;
CREATE TABLE book_jobs (                               -- one row per paid step of a book, such as one piece in Tamil
  book_id TEXT NOT NULL,                               -- a book on the shelf is a file, so there is no table to refer to
  step TEXT NOT NULL, lease INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 1, done INTEGER NOT NULL DEFAULT 0,
  day TEXT NOT NULL,                                   -- of the tries: they start again each day
  PRIMARY KEY (book_id, step)
) STRICT, WITHOUT ROWID;
CREATE TABLE books (                                   -- uploaded. The text is in R2, and only its owner can open it
  id TEXT PRIMARY KEY,                                 -- 'u_' and 128 random bits
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  author TEXT NOT NULL CHECK (length(author) <= 200),
  lang TEXT NOT NULL, words INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'sending' CHECK (state IN ('sending','waiting','approved','refused')),
  gone INTEGER NOT NULL DEFAULT 0,                     -- deleted. The title stays while there are videos of it
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX books_person ON books (person_id);
ALTER TABLE tellings ADD COLUMN waits INTEGER NOT NULL DEFAULT 0;   -- held only until the owner approves its book
ALTER TABLE tellings ADD COLUMN likeness INTEGER NOT NULL DEFAULT 0;  -- version of the words with which its teller allowed a voice like theirs
ALTER TABLE people ADD COLUMN ai TEXT CHECK (length(ai) BETWEEN 1 AND 40);   -- one of our AI storytellers. NULL for people
CREATE UNIQUE INDEX people_ai ON people (ai) WHERE ai IS NOT NULL;
ALTER TABLE people ADD COLUMN voice TEXT CHECK (length(voice) BETWEEN 1 AND 60);   -- the Sarvam voice of an AI storyteller
```

In R2: a telling is in `t/<telling id>/`. What was translated, explained or read aloud of any book is in `b/<book id>/`. An uploaded book also has there `book.json`, `chapter-N.json`, and once someone wanted to tell a section: `kind.json` and `people.json` (in `people.json` also the chapters that were looked through), `check-N.json` (what Prism said), `stage-N.json` and `cue-N.json`. `guests-N.json` has who can be talked with there, or an empty list. `vectors-N-<edition>-<hash of the text>` has what each passage of chapter N is about, as 768 signed bytes each in base64: made once, when someone first asks this book something. The cue is written last: with it the section can be told. Each answer of 105B is kept as `said-<step>-<hash of what was asked>.json`, so it is never paid for twice.

## The queries that must not be reworded

Each one closes a hole that a reviewer opened. 17 checks passed on SQLite, not yet on live D1.

```sql
-- SEE: may ?1 see telling t? (?1 is '' without a cookie.) Every read and write uses this.
(t.person_id=?1 OR t.public=1 OR (t.audience='family' AND t.review<>'removed'
  AND (t.space_id=?1 OR EXISTS (SELECT 1 FROM members m WHERE m.teller_id=t.space_id AND m.person_id=?1))
  AND (t.reply_to IS NULL OR EXISTS (SELECT 1 FROM tellings p WHERE p.id=t.reply_to AND p.audience<>'me' AND p.review<>'removed'))))

-- SHARE: ?1 person ?2 telling ?3 'family' or 'everyone' ?4 'passed' or 'held' ?5 now. Sharing again never undoes a report.
UPDATE tellings SET audience=?3, shared_at=coalesce(shared_at,?5),
  review=CASE WHEN review IN ('approved','removed')
    OR EXISTS (SELECT 1 FROM taps r WHERE r.telling_id=tellings.id AND r.kind='report') THEN review ELSE ?4 END
WHERE id=?2 AND person_id=?1 AND ms IS NOT NULL AND ?3 IN ('family','everyone')
  AND NOT (?3='everyone' AND (audience='family' OR reply_to IS NOT NULL)) RETURNING id;

-- OPEN_LINK: ?1 person ?2 family token. At most 60 people; anyone already in can always reopen it.
INSERT INTO members SELECT id, ?1 FROM people WHERE family_token=?2 AND id<>?1
  AND ((SELECT count(*) FROM members WHERE teller_id=people.id)<60
    OR EXISTS (SELECT 1 FROM members WHERE teller_id=people.id AND person_id=?1))
ON CONFLICT DO UPDATE SET person_id=person_id RETURNING teller_id;

-- START: ?1 person ?2 today. 5 tellings a day, except on the testing pot.
UPDATE people SET made=(CASE WHEN day=?2 THEN made ELSE 0 END)+1, day=?2
WHERE id=?1 AND (pot='testing' OR (CASE WHEN day=?2 THEN made ELSE 0 END)<5) RETURNING pot;

-- LEASE: ?1 telling ?2 step ?3 now ?4 most tries. No row back = don't pay, return what is saved.
INSERT INTO jobs (telling_id,step,lease) VALUES (?1,?2,?3+40000)
ON CONFLICT DO UPDATE SET lease=?3+40000, tries=tries+1 WHERE done=0 AND lease<?3 AND tries<?4 RETURNING tries;

-- RESERVE: ?1 pot ?2 today ?3 most it can cost. No row back = the pot is empty.
UPDATE pots SET day_used=(CASE WHEN day=?2 THEN day_used ELSE 0 END)+?3, day=?2, total_used=total_used+?3
WHERE id=?1 AND enabled=1 AND total_used+?3<=total_cap
  AND (CASE WHEN day=?2 THEN day_used ELSE 0 END)+?3<=day_cap RETURNING total_used;

-- FEED is in worker/db/lists.ts: every public telling, the newest 500, with what people did with it. A viewer who left
-- within 3 seconds gives nothing. Any other gives the share they heard (0 to 1), 1 for reaching 85%, 2 for a
-- heart, 3 for following from there, 3 for "Phir kya hua?". A view from n days ago weighs 1/(1+n).
-- worker/trending.ts makes the order of it.
```
