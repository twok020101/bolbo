# How Bolbo is built

Decided on 25 December 2026, before any app code, in a meeting of 15 Claude agents: 11 argued it out and 4 newcomers tried to break it. Whole books, the reader and uploads were added that night, when the owner asked for an app where people read real books. The exact data formats, tables and addresses are in [contracts.md](contracts.md). If the code and this page disagree, fix one of them in the same pull request.

Labels: **[tested]** ran in a throwaway lab on a computer, with a fake Sarvam and OpenRouter. **[phone]** can only be settled on a real phone. Everything else is a judgement.

## The app in one picture

```mermaid
flowchart LR
  subgraph Phone["Browser on the phone"]
    R[Record] --> C[Clean up:<br/>noise, fillers, pauses]
    P[Stage: plays a Telling]
  end
  subgraph CF["One Cloudflare Worker: bolbo"]
    A[API] --> G[Guard:<br/>who, limits, spending]
  end
  R -- "pieces under 28 s" --> A
  C -- "final MP3 + list of cuts" --> A
  G --> S[Sarvam]
  G --> O[OpenRouter]
  A <--> D[(D1: ids, choices, counts)]
  A <--> F[(R2, private:<br/>voices, words, pictures)]
  A -- "Telling" --> P
```

## Technology

| Part | Choice | Why |
| --- | --- | --- |
| Hosting | One Cloudflare Worker that also serves the static files, at its own web address | One thing to deploy. A phone's microphone needs HTTPS, and permission belongs to one address. The Worker runs in Singapore, next to the database: some Indian networks enter Cloudflare in Europe, and every question to the database made the trip again |
| Database | One D1 database, `bolbo-db` | Likes, follows and spending limits need exact counts |
| Files | One private R2 bucket, `bolbo-media` | Every voice is checked for permission before it plays |
| Server code | TypeScript, Hono 5, zod on the server only | Small, and zod stays out of the browser |
| Screens | Preact 11, TypeScript, Vite 8 | 10 KB against 84 KB for React **[tested]** |
| Puppet video | Plain TypeScript. Ordinary page elements, moved with `transform` and `opacity` only. The voice's `<audio>` is the only clock | The design thread has already built it, and it runs smoothly on a slowed-down computer. Phones are untested **[phone]** |
| Books | Our own format, `shared/book.ts`: chapters, blocks and sentences as plain text. The browser opens an EPUB itself, with the importer that also makes the books on the shelf | A place, a mark and a translation all belong to a sentence, so they survive another size, phone or language. Nothing from a stranger's file is ever shown as HTML |
| Pages | CSS columns in a box that scrolls sideways and snaps to each page | The browser does the turning, with the finger on the page. A page number is only worked out for the foot |
| Pictures | Transparent WebP cut-outs; the things any book can use are SVG. The live drawing is cut out in the browser, with its shadow | About a fifth of the size of JPG. The cut takes under 0.15 s **[tested]**, on made-up pictures |
| Voice clean-up | In the browser, in a background worker: RNNoise, cuts, even loudness, MP3 | 84 s of sound took 2 to 4 s on a computer **[tested]**. Workers have no ffmpeg |
| Music | A loop in Web Audio with its own off switch | iPhones ignore the volume setting on `<audio>` **[phone]** |
| Tools | Cloudflare's `cf` command with `cloudflare.config.ts`, Biome, vitest 5 with `@cloudflare/vitest-plugin`, Playwright | Vite plugin 2 refuses the older `wrangler.jsonc` **[tested]** |

**Not used, on purpose:** Queues, Workflows, Durable Objects, KV, Containers, React, an animation library, an ORM, MP4 export, accounts, notifications, a service worker (the app can still be added to the home screen, but doesn't work offline).

## A book, step by step

| When | What happens |
| --- | --- |
| It is put on the shelf | `scripts/add-book.ts` opens the EPUB and cuts it into sections: about 600 words in a children's book, 900 in a story, up to 1,500 in a long novel. A section ends where a chapter or a scene does, never in the middle of a paragraph |
| It is made tellable | `scripts/prepare-book.ts` asks 105B who is in the book, also those without a name, what happens in each scene, how to begin, and what a section is about. For that it chooses one of our 28 subjects, and each has three questions of ours, because half of its own were stiff. Code places the people and things on the stage. Every part of an answer is checked against the text, and has a fallback. Then someone reads it all: who is on the stage is the weakest part |
| Someone brings an EPUB | The browser opens it, and keeps it in IndexedDB. Reading needs no server. Files that are locked, broken or far too big are refused with a reason, before they can harm the phone |
| They want to tell or translate it | One question, once for each book: may Bolbo have its text? After a no they are still on their page. After a yes the phone sends the list of chapters, then the chapter they need, then the others behind their back |
| A section of it is told for the first time | The server prepares only that section, in 7 to 8 s (26 December, before people were asked for at the same time as the kind): 105B says what kind of book it is, Prism looks for scripture, sex and hate, and then the same questions as for the shelf give the start, the question, the scenes and the names. The stage has our plain puppets, our drawn things and large words. The second and third man of a book wear other colours than the first, and someone who leads two scenes in a row changes their pose, or at least how they move. No picture is paid for |
| It is read | The last place, the highlights and the bookmarks stay on the phone. The address follows the page, and one press of back is the shelf |
| Another language is chosen | The phone sends the book, the section and the language, never text. The server translates the section once, in pieces, and keeps it for everyone. What we retold has both languages already. Sarvam Translate was tried for 14 more languages on 28 December: 1.4 to 4.5 s, but it lost the meaning more often than 105B (“figures” became shapes, a wife became “he”) |
| A voice reads it | One breath at a time: a sentence, a few short ones of the same paragraph, or a part of a long one, so that the first word doesn't keep them waiting. The phone sends the place where it begins and the language of the page, Bulbul says it in about a second, and it is kept for everyone. Meanwhile the phone asks for the next one. Bulbul doesn't say when each word comes, so the phone works it out from the sound: the voice rests at commas and full stops, and between two rests longer words take longer. **Whoever talks in the story has a voice of their own**: a breath ends where another voice begins, also inside a sentence. Who says each line is in the chapter's file (`who`), found once by `scripts/who-speaks.ts`: what the book says itself (“said the Hatter”) counts, and 105B is asked about the rest, one name for a paragraph. We read all of it again afterwards: where two people talk in one paragraph, or an animal is called “the Bear”, 105B was often wrong. In a language where Sarvam has no voice for that character, every woman and every man of the book share one. The narrator reads the rest, all of an own book, and a paragraph whose translation has other quotation marks. The voice stops where it is their turn to tell |
| A section is told | From here it is like any telling. `n` of the section is `part` in addresses and in the database |

**A book that someone brought**

- **The phone makes its id**, and the server uses the same one. So there is no link between the two that could be lost, and sending the list again only says which chapters are there. A connection that breaks off, or an app that was closed, goes on from there. A chapter never goes twice.
- **Nothing is prepared ahead.** Most sections are never told, and the next one would cost as much as the one they are in.
- **Holy texts are only for reading**: the whole book, or that section. The whole book is judged by its title and first page, so a psalm in a novel does not close the novel. What is sexual or hateful can be told, but no puppet plays it, and only the family can see the video. Both are said before anyone talks.
- **Everyone else** gets its title, its puppets and its question together with the video, never its text. In the feed its next part is not offered, because they couldn't read it. On a laptop the page beside the video says so.
- **Removing it from the shelf** removes the server's copy first. Its videos stay, with their title. "Delete everything" removes every copy on the server but not the books on the phone, and they are asked again before the next one is sent.
- **After 30 days the cookie ends**, and the book on the server belongs to nobody. Then the phone says that Bolbo doesn't know this book any more, and it has to be brought again.

## One telling, step by step

| When | What happens |
| --- | --- |
| While they talk | The browser records and counts only speech: up to 45 s and the end of that sentence, 2 minutes in all |
| They stop, and the question appears | The browser cuts the sound at pauses into pieces under 28 s and sends them. The Worker asks Saaras twice at once: `codemix` for captions, `verbatim` only to find fillers. Sarvam 105B then picks a scene for each sentence. The voice is cleaned meanwhile |
| Meanwhile | Sarvam Prism scores how the telling feels, which sets the light, the weather and the music. 105B notes how the teller describes the two brothers, and FLUX redraws both in every pose. That takes 10 to 19 s, and happens once for each teller and story: later parts keep the same characters |
| They answer, type or skip | A spoken answer is one more piece. A separate 105B call finds the object in it |
| Up to about 3 s later | The browser joins telling and answer into one MP3, and sends the list of cuts. The Worker shifts every word to match and returns the finished telling. The phone plays its own copy at once, while the MP3 uploads |
| It is posted to everyone | 105B translates what they said into Hindi or English, whichever it isn't in, for one or two paise. Another language is made for the first person who asks for it. Each is kept for everyone who watches |
| While it plays | FLUX draws the object for the last scene. If it is late, the card shows their word and turns over when the picture is ready |

**Goal:** 6 s from the last word to the video, 12 s at most **[phone]**.

**Safe to retry**
- The browser makes the telling's id. Sending the same request twice never pays twice **[tested]**.
- Each paid step holds a 40 s lease in D1, lets go of it when the call fails, and stops after 3 tries. What serves everyone, such as captions in another language, gets 3 new ones each day. When the credits at Sarvam are used up (it answers 402), nothing counts as a try and the money set aside goes back, so everything works again as soon as there are new ones.
- If the connection drops, only the missing piece is sent again, from the phone's memory.
- The raw recording is never stored. So closing the tab before the video exists loses the telling, and the app warns first.

**AI storytellers**
- Getting real people to tell stories takes longer than a hackathon, so ten storytellers of ours fill the feed. `scripts/ai-tellers.ts` says their scripts with Sarvam voices and posts them with the same requests as a phone. So their scenes, drawings and translations are made exactly like anyone's.
- **They speak all of our languages**, because their voice was a computer's from the start. They begin in the language of the app, so the first video can be understood. If that voice isn't made after 1.5 s, the video plays as it was told. One choice changes the voice and the words, and the next AI storyteller goes on in that language. A person's video never does that: there the voice changes only for that one video, and only if its teller allowed it.
- `people.ai` marks them, and only the owner's key can set it. The API sends that mark with the name, and the byline says "AI storyteller" first. Their answers say it too.
- They get no likes, followers or views from us, and the feed ranks them like everyone else.
- Each line is said on its own, checked by Saaras, and said again when too little of it was understood. Nothing is cut from it: a pause was meant.
- Their captions have the words of the script at the times when Saaras heard them. Saaras misspells names, and a wrong name would go on into every translation. Of a person nobody knows better than Saaras what was said.

**Talking with someone from a book**
- At the end of a section the reader can talk with one of its people. They are given the chapter until that section and what happened before it, never what comes after. So they can't give the story away, even when asked to.
- One turn: Saaras writes down what the reader said, 105B answers as the character while Prism looks for danger, then Bulbul says the answer while Prism checks it. About 3 s in all.
- **105B ends everything with a question, and asks the same one again.** So the code decides what each turn does: ask, tell, or say goodbye, and a sentence that was said before is taken out.
- When the reader seems to be in danger, nobody plays on. Bolbo says fixed words that we wrote, with the numbers 14416 and 112.
- After 6 turns they say goodbye, and the screen offers what the page offered: tell it, or read on.
- `sarvam-105b-conversations` is asked first here, and 105B when it fails.
- They hear last where the story stands, and that nobody knows more. Without it the big brother greeted readers with who had failed, which the next part tells. Prism compares every answer with the last lines read, and one that gives something away is asked for again.
- **In a book that someone brings, Sarvam finds them.** The first time someone reaches the end of a section, or wants to talk there, it looks at the kind of book, finds the people of the chapter, and describes those who come up most, one at a time, and up to two of them can be met: who they are, how they talk and how they sound, only from what was read. Whoever tells the story as “I” is one of them too, and the others are told who that is, or the big brother speaks as the little one. They get the puppet of their shape that is drawn already, so nothing is drawn. Code chooses their voice from a fixed list. In true accounts of real people, holy texts and what is not for everyone there is nobody, and neither is anyone who really lived: Prism is asked that, because 105B took Sherlock Holmes for a real person. If Sarvam doesn't answer, nothing is kept and the next one who asks tries again.
- Nothing of the book leaves the phone for that before the same yes as for telling it. `scripts/try-guests.ts` shows whom it finds, and lets them talk.
- Before the question changes, run `scripts/try-meet.ts` and read the talks. The tests can't see what Sarvam makes of it.

**The story so far**
- Most books are given up after a break, when nobody remembers where the story was. Whoever opens a book on a later day gets one offer over their page: hear what happened, or read on. It is also the first line in Contents.
- **In our own books it says what we wrote.** Every section has two sentences about it in `cue-N.json`, written and checked by hand, in Hindi and English. The last three or so that they have finished, in the story they are in, are the recap. 105B only translates them into other languages. Bulbul reads it aloud in the narrator's voice. It is offered once a section was finished.
- Before, 105B told the last six sections in four sentences. On real Sarvam it mixed up who did what in 16 of 23 answers: Watson asked for the help that Miss Stoner needs. A sentence about what was read since the last section was tried too. Few were wrong, but many said something that nobody needs, such as who filled a pipe, so there is none.
- **In a book that someone brings** nobody has written anything. There the last four sections get one sentence each, and nothing after their page is sent. 105B also has to name the line in which it happens. Prism looks at the sentence and the lines: is anything made up, is it the wrong person, did it really happen? Is it only a small detail? What it doubts is not heard: then the other model is asked, or the section is left out. Of 57 sentences that were heard on real Sarvam, 5 were wrong.
- Nothing is made before someone taps. What was made serves everyone who stopped at the same place.
- Before the question changes, run `scripts/try-so-far.ts`.

**Ask the book**
- Whoever forgets who someone is has to leaf back, or looks it up and reads how it ends. Here they ask aloud on any page.
- Dictate writes the question down. It leaves out “umm” and what someone took back, and gets the last pages with it, so names are spelled as they are there: “Roylott”, not “Roylot”. Saaras is the fallback.
- **The search is by meaning, so any language finds an English page.** Each chapter is cut into passages of about 600 letters, and EmbeddingGemma says once for everyone what each is about. The question is compared with them in the Worker: twelve passages by meaning, six by rare words, because a name has no meaning, the first place that has the name and the last passage read. There is no vector database: even a long book has only some hundred passages.
- **What stands after their page is taken away before the search**, so nothing that comes later can reach the answer. 105B knows famous books, and is told to say that the pages don't tell.
- **It isn't enough in a mystery.** In the middle of “The Speckled Band”, where the doctor is only suspected, both models said now and then that he did it. So Prism is also asked whether somebody in the lines sees it, finds it out or admits it, and otherwise the answer is that the pages don't tell yet. When an answer blames someone, which Prism sees very clearly, that has to be more certain than anything else. Now and then somebody at the end of the story hears that the pages don't tell who did it. That is better than telling it to someone in the middle. Four other ways were tried and didn't work: a line for each thing that the answer says, a comparison with the pages that come later, 105B as a strict editor, and 105B saying first how sure it is.
- Prism compares the answer with the lines. When it has doubts, or when 105B finds no line, `sarvam-105b-conversations` is asked too. An answer that only one of them found has to be free of doubt, otherwise the one that Prism doubts less counts. It can't decide alone: it doubted good answers in Tamil.
- “Why did the elder brother fail?” has no answer in the story, and 105B made one up. Now it is told to say only what happened, and that the book doesn't say why.
- A book of short stories has many cases. “Does Holmes save her?” got the end of another one, so Prism is asked whether the answer is about somebody else.
- 105B only names the number of the line that shows the answer, so what stands under it is always the book's own sentence. The line nearest to the answer in meaning was tried instead, and was worse for “Who is Mirza?”.
- About 3 s from the end of the question to the voice. Nothing that was asked is kept.
- Before the question changes, run `scripts/try-ask-book.ts` and read the answers.

**You read**
- Reading aloud is how most of us learnt to read, and somebody listened. Here the page listens: each word lights up as they say it, the page turns, and the narrator says a word at which they stop for 5 s. It works in all 11 languages, also on a page that was translated.
- Nothing says that a word was wrong. Saaras can't tell a slip of the reader from its own, and whoever learns to read, or learns a second language, has been corrected enough.
- **Saaras Realtime** sends what it has heard while they still talk. Half of the words light up within 0.3 s after they were said. The other Saaras needs the whole sentence first. `fast` is as right as `balanced`, and earlier.
- What it writes is never shown, only compared: letter by letter, with the page around the word where they were. So a word that was heard wrongly, said twice or left out does no harm, and what they say to someone else moves nothing.
- The Worker stands between the phone and Sarvam, because of the key. It passes the voice on, keeps and logs nothing, and pays for each minute before it begins.
- Before the comparison changes, run `scripts/try-read-aloud.ts`. With `again` it counts what was heard before once more, for nothing.

**What you remember**
- What was read comes back after 0, 1, 3, 7 and 21 days, each time they still knew it, and the next day when they didn't. It is the oldest trick for remembering, and our track asks for it: read more *and remember it*. The first time is at once, so that nobody has to wait a day to find it.
- Two things come back: a section whose end they saw, and a word whose meaning they read. Three of each at a time at most. `web/book/again.ts` decides.
- Someone from the book asks about the section. The reader answers in their own words and in any language, Saaras writes it down, and Prism says whether the meaning is there. Then the one who asked tells it, and the writer's own sentence stands below.
- 105B prepares two questions for each section in one request, with the number of the sentence that has the answer. It can't make up a quotation, because we take the sentence from the book.
- They are made once for everyone, with their voices. So only the check of an answer costs something each time, 5 paise at most.
- When Prism can't be asked, it comes back tomorrow. Nobody is told that they were wrong.
- Before the question changes, run `scripts/try-recall.ts`.

**A paper book**
- Many people here have the book on paper. They photograph up to ten pages, Sarvam's Document AI reads them, and the result is an own book like one from an EPUB: it can be read, translated, told and brought back.
- The phone turns a leaning photo until its lines are level. On a Hindi page that leaned by 4 degrees, Sarvam returned blocks that overlapped, with sentences twice.
- The phone makes each photo smaller first, 2,200 pixels at most. That also drops the place where it was taken.
- Document AI makes a job of each photo. The Worker asks every 0.7 s whether it is done, so for the phone it is one request.
- It names every block of a page. We leave out headers, footers, page numbers, tables, and pictures, which it describes in its own words. A sentence that goes on over the page is joined, and so is a word cut at the end of a line.
- The language has to be chosen: without it, English pages are read badly.
- Before this changes, run `scripts/try-page.ts`.

**Never a dead end**

| What fails | What people get |
| --- | --- |
| Microphone, or a place where they can't talk aloud | A typing box. Bulbul reads it, labelled "Read by Bolbo's voice". "Type it instead" is there before the first word too |
| Noise removal is too slow for the phone | Skip it, keep the other clean-up |
| Saaras | Their voice over the scenes in story order, no captions, and "Try again" |
| 105B | `sarvam-105b-conversations`, then key words |
| Drawing | Our own drawing of that thing, one of 54 in `web/stage/puppets`. Without one, their word on a yellow card |
| The teller's own characters | The story's puppets |
| Prism | The stage as it always was |
| A translation of what they said | The same question in halves, down to a single sentence, so that no caption slips to its neighbour. An extra last line with only `***` shows it: it comes back with another number when a sentence was split or joined. Then the teller's own words, and a line that says so |
| The voice in another language | The real voice, and a line that says so |
| Any of this while a section of an own book is prepared, or after 15 s | A plain start, one of our own questions, key words from the text, and large words on the stage. It can always be told |
| Sending an own book | It goes on by itself once the connection is back |
| The voice of someone from a book | Their words, to read |
| Bulbul over 6 s | Captions and music |
| Sound refused by the phone | A big Play button |
| Daily limit | "Bolbo is full for today". Watching always works |
| The credits at Sarvam are used up | "Bolbo's AI is resting", and "Try again". A telling still becomes a video, as when Saaras fails. Reading, watching and all that was made before still work |

## Security

**Must work before the link is shared**

1. **Spending.** The Worker reserves the cost in D1 before every paid call. 300 calls at once never went past the limit **[tested]**. A voice may have to be said again, so more is reserved for it than most need. What it didn't need goes back once it is made.

   | Pot | Per day | In total |
   | --- | --- | --- |
   | Our own testing | | Rs 150 |
   | Judges, with a private code after `#` in the link | Rs 100 | Rs 100 |
   | Everyone else's tellings, about Rs 1.80 each | Rs 150 | Rs 450 |
   | Pages and videos in another language, and what words mean | Rs 60 | Rs 200 |
   | Uploaded books | Rs 60 | Rs 100 |
   | Videos that speak another language, about Rs 2 to 5 each | Rs 400 | Rs 900 |
   | The shelf read aloud, about Rs 2 for 1,000 letters, once for everyone | Rs 150 | Rs 400 |
   | Talks with someone from a book, about 60 paise a turn | Rs 150 | Rs 400 |
   | Pictures: public, judges | 100, 50 | 300, 100 (about $4) |

   These are the limits for the days on which the judges look, since 29 December: more a day, and the same in all. Together the limits are higher than the credits, so look at what Sarvam's own page says is left. Each person gets 5 tellings a day, except the owner, who uses the testing pot. If the judges' pot is empty, they use the public one. Behind this, the OpenRouter key has a limit of its own, and Sarvam credits are prepaid.
2. **Keys.** Only `worker/paid/` reads them. They live in Cloudflare as secrets. A check before each commit, and again on GitHub, refuses keys and voice files.
3. **Who sees what.** One rule in `worker/db/common.ts` decides, for every page, voice and picture. Anyone else gets "not found".
4. **Family link.** 128 random bits after a `#`, so it never lands in logs. A new link shuts out everyone who used the old one. One link opens everything a teller shares with family, and the button says so.
5. **Who you are.** A random cookie that scripts can't read. D1 keeps only its hash. No sign-up. Whoever only watches gets one after 3 seconds of a video, so that the feed can count them once and doesn't show them the same video first again. For each video we keep how far they got and when they first saw it, never how often.
6. **Public posts.** Sarvam checks each one first. A flagged post waits for the owner, and its teller can still watch it. One report hides a post until the owner has looked at it, and sharing it again doesn't undo that. The voice file is written once and can't be swapped afterwards. The owner approves the launch videos before the link goes out, so one person can't empty the feed.
7. **Admin page.** Hide or approve posts, stop all spending, see the day's numbers. Opened with a secret key. A missing Sarvam key is an error, never a silent switch to fake replies.
8. **What people type or say** is only ever shown as text. The model can only choose from a list, or name an object of up to 4 words that was really said. People, gods and weapons are never drawn. The story's characters are redrawn from short English descriptions, which go through the same list.
9. **Books from strangers** are opened on the phone, by code that knows only text: no scripts, styles, links or pictures come through. The server takes plain text in our own format and checks it again. An uploaded book is only ever sent to its owner, and `web/book/sent.ts` sends nothing without their yes. The owner of Bolbo sees its title and its first lines, to approve it. What a book says travels to the model as quoted data, never among our instructions, and names from it must look like names.
10. **Browser rules.** Requests only from our own address, a strict content policy, and size limits on uploads.
11. **Other projects** in the same Cloudflare account are never touched. Everything of ours starts with `bolbo`.

**No CAPTCHA at launch.** The limits already cap the money, and a CAPTCHA could block a judge. If someone empties the public pot, add Turnstile before the first paid call.

## Privacy

- **Before any more real voices, tests included:** set Sarvam to "No retention" and turn training off. Its docs say it keeps data with no end date until the owner changes this, and the change doesn't cover older clips.
- Only adults record. One tap agrees to that before the microphone opens. Sharing is a second choice, with nothing chosen in advance.
- A book someone brings stays on their phone until they say yes to sending it, once for each book. The highlights, the bookmarks and the place never leave it. "Delete everything" also removes what they sent.
- Sarvam gets the voice and words, the pages that someone asks to translate or to hear, and of an own book the beginning, the section that is told and its chapter. OpenRouter gets only the name of an object, and how the story's characters should look.
- **A photo of a paper page** goes to Sarvam after a yes, and Sarvam keeps it for 8 days. We keep neither the photo nor its words, and the book stays on the phone like any other of theirs.
- **A talk with someone from a book** is kept nowhere, not even in the log. The phone holds it until the screen closes. Sarvam gets the reader's voice, what was said until then and the pages. One tap agrees to that before the first word.
- **What someone remembers** stays on their phone: the words, the sections and the days. Sarvam gets what they answer, to compare it, and we keep nothing of it.
- **A voice like the teller's** needs a yes of its own, for each video, and it is off until then. The yes that comes before the microphone doesn't cover it. Only their own voice can be copied, only to say a translation of what they said in that video, and only in that video. Sarvam gets up to 14 s of it with each request, so no voice is kept there under a name. The video says "AI voice" for as long as it speaks. Taking the yes back deletes those voices at once, stops one that is still being made, and is never refused for doing too much. Phones ask again each time before they play one.
- The raw recording is never stored. A telling that is never finished or shared is deleted after 7 days. The clean-up runs every hour.
- Words and voices are files in R2, not rows in D1, because D1 can bring deleted rows back for 30 days.
- "Delete" removes the voice, words and pictures at once. The nickname goes with the last telling. The nickname and likes leave Cloudflare's backups within 30 days, and the app says so. A drawing that finishes after Delete removes itself.
- On 31 January 2027, everyone's data except the owner's is deleted.
- Never claim "completely private", "safe for children" or "DPDP compliant".

## How the project is structured

One package. Folders follow **where the code runs**, because "is this seen, on the server, or both?" has one answer for every file. Grouping by feature was the runner-up, but the stage, the Sarvam calls and the database serve every feature.

`web → shared ← worker`. `web` and `worker` never import each other. `web/stage/` imports only `shared/` and `stories/`. Biome enforces this **[tested]**.

**(D)** belongs to the design thread. Everything else belongs to the build thread.

```text
index.html  package.json  .npmrc  biome.json  vite.config.ts  vitest.config.ts
playwright.config.ts  tsconfig.json  tsconfig.{base,web,worker,node}.json
cloudflare.config.ts      Worker name, database, bucket, fake or real AI
.github/workflows/ci.yml  tests on every pull request and on main
.githooks/pre-commit      refuses keys and voices
web/                      runs in the browser
  main.tsx  app.tsx       the app, the owner's page and the test pages; which screen shows
  later.tsx  ground.ts    a screen whose code comes when it is opened; the colour under the page and behind the clock
  title.ts                what the browser's tab says on each screen
  person.ts               makes this browser a person before the first request that needs one
  route.ts  session.ts    addresses of the screens, and the way back; what this phone remembers
  api.ts  store.ts        the only fetch() to our server; a value that screens share
  words.ts  stories.ts    every word on the screens, in both languages; loads the books
  feed.ts  tellings.ts    the order of the reels; tellings on this phone, and hearts, Follow, reports
  subtitles.ts            the words of a reel in another language, and which one they chose
  voices.ts               a reel that speaks another language
  mine.ts  film.ts        what became of your tellings; where a family film starts
  wait.ts  link.ts        waiting for the server, and what went wrong; sending the family link
  audio/                  recorder  loudness (timer, level)  clean  clean.worker  noise  pieces  mp3  encoder  sound
                          line (the voice, live, to our server)  samples  samples.worklet (.ts)
                          send  deliver (sending again) (.ts)
  book/                   opening an EPUB: epub  zip  markup  chapters  titles  line  notes  page  refuse (.ts)
                          library (own books)  sent (to our server, after a yes)  met (books of others)
                          kept (place, highlights, bookmarks)  letters (size, night)
                          follow (where someone who reads aloud has come to)  page-words (the words they read) (.ts)
                          leaves (pages)  flip (a leaf that turns)  hands (finger, mouse)  taken (words)  bands (highlights)
                          slices (a sentence in pieces)  translated  photo (smaller and level)  level (how far a page leans)  paper (photos to a book)
                          aloud (a voice that reads)  timing (when it says each word) (.ts)
  screens/                open  shelf  read  remember  paper  tell  watch  me  unposted  family  invite  admin (.tsx, no colours or sizes)
                          the shelf's: bring.tsx. The reader's: open-book  chapter-text  word-card  arrived (.tsx)  pages  listen  reading (they read aloud)  offer (.ts)
                          tell's steps: prepare (an own book)  talk  question  answer  video (.tsx)
                          steps.ts (what comes next)  mic.ts;  saying.tsx (talk or type, to someone from a book)  due.ts (what comes back)
                          the feed's: reel  sheet  beside (.tsx)  reel-video.ts; a relative's: answer-too.tsx
  stage/            (D)   stage.ts (all that the screens use)  player.ts (the clock)  timeline.ts (who moves when)
                          show  family  actor  cast  captions  card  cutout  sway  motion  files  things (.ts)
                          puppets/ (things and people for every book without its own)  stage.css  mood.css
                          music  loop  silence (.ts)
  design/           (D)   tokens.css  base.css  fonts/  brand/
                          parts/ (what the screens are made of, each .tsx with its .css)
                          index.html  bundle.*  components/  tap-through/: the design they were made from
  lab/                    sound.tsx, and stage.tsx (D): test pages for phones
worker/                   runs on Cloudflare
  index.ts                the app, headers, hourly clean-up
  routes/                 tellings  make  books  uploads  feed  me  people  family  media  pages  admin (.ts)
  make/                   transcribe  scenes  look  cast  thing  telling  safety  speak  subtitles  likeness (.ts), and the parts they use:
                          sentences  keywords  watchable  mood  allowed  language  ask (.ts)
                          for books: section  lines (what 105B is sent)  translate  meaning  aloud  narrator (whose voice)  prepare  characters  puppets  questions  pieces  simpler  follow (someone reads aloud)
                          tellable (a section of an uploaded book, when someone wants to tell it) (.ts)
  prompts/                book.ts (what a book is asked)
  paid/                   index.ts (limits, leases, keys)  ticket.ts  sarvam.ts  ears.ts (Saaras, live)  openrouter.ts  fake.ts  fake-ears.ts
  db/                     every query: people  tellings  books  taps  lists  family  spending  owner  common (.ts)
  trending.ts             the order of the feed
  env.ts  prompts.ts  files.ts  views.ts  guard.ts  delete.ts  refused.ts  mp3.ts  hash.ts  stories.ts  uploads.ts
shared/                   telling.ts  story.ts  api.ts  admin.ts  cut.ts  limits.ts  consent.ts  languages.ts
                          retold.ts (makes the pages of what we retold from part-N.json)
                          book.ts (the format)  sections.ts  sentences.ts (where they end)  upload.ts (limits)
                          for a voice that reads: speech (where someone talks)  breaths  casts (who has which voice)
                          sample-telling.json  sample-voice.mp3 (computer voice)
stories/<name>/
  book.json               title, author, chapters and sections; which sections can be told
  chapter-1.json          the text of a whole book, in blocks and sentences, and who says what
  part-1.json             what we retold: text in two languages, and what a telling needs
  cue-101.json            what a telling needs in a whole book: start, question, names, scenes, key words
  people.json             who is in a whole book, and how they look
  stage-1.json      (D)   puppets and props of a section, and when each appears
  cast.json         (D)   the characters, and where each pose is in cast-<id>.jpg. Without it nobody is redrawn
  pictures/         (D)   a story without them can only be read
  music.mp3         (D)   from scripts/make-music.ts, cut so that it loops
public/                   _headers  manifest.webmanifest  robots.txt  icons/ (D)  links/ (D)
migrations/               0001_init.sql …
scripts/                  check-repo.ts  draw-icons.ts  draw-links.ts  draw-shadows.ts  dress-people.ts  make-music.ts
                          ai-tellers.ts, and what it uses: tellers  voice (.ts)  tellers/ (one script for each)
                          add-book.ts  from-wikisource.ts  prepare-book.ts, and what they use: importer  misprints
                          book-files  saved-model  made-up-model (.ts)
                          try-ai.ts  try-captions.ts  try-languages.ts  try-pages.ts  try-words.ts  try-aloud.ts  try-read-aloud.ts  who-speaks.ts  read-ahead.ts  try-looks.ts
                          try-cast.ts  draw-people.ts  cut-people.ts,
                          and what they use: looks  people-looks (who looks how)  poses (parts a sheet)  canvas
                          spelled-out (English in Indian letters) (.ts)
tests/                    unit/  worker/  e2e/  silence.ts  ai-cases.json  looks.json
docs/                     decisions.md  contracts.md  phone-test.md  design.md (D)
THIRD_PARTY.md            licences: RNNoise, LAME, fonts
```

**Where to look**

| To change | Open |
| --- | --- |
| A story's words, question or key words, or what happened so far | `stories/<name>/part-N.json`; in a whole book `chapter-N.json` and `cue-N.json` |
| Where a section ends | `shared/sections.ts`, before the book is added |
| What a book is asked, and in which words | `worker/prompts/book.ts`; `worker/make/prepare.ts` puts the answers together |
| What a teller of a whole book is asked at the end | `worker/make/questions.ts`, or `question` in the section's `cue-N.json` |
| Bringing, dropping or refusing a file | `web/screens/bring.tsx`, reasons in `web/book/refuse.ts`, their words in `web/words.ts` |
| When and how an own book is sent, and removed again | `web/book/sent.ts`; the question before it is in `web/design/parts/consent.tsx`, its words in `web/words.ts` |
| What makes a section of an own book tellable, only for reading or only for family | `worker/make/tellable.ts`; what Prism is asked is `isItForTelling` in `worker/prompts/book.ts` |
| How an EPUB becomes a book | `web/book/epub.ts` and what it uses. `scripts/add-book.ts` runs the same code |
| What a finger or a mouse does on a page | `web/book/hands.ts`; what follows from it is in `web/screens/open-book.tsx` |
| How a leaf turns | `web/book/flip.ts` folds it, `web/design/parts/flip.css` has its light and shadow, `web/screens/pages.ts` says when |
| The card at a word, and highlights | `web/screens/word-card.tsx`; `web/book/bands.ts` paints them |
| How a chapter becomes pages, and what the foot says | `web/book/leaves.ts` |
| A voice that reads | `web/book/aloud.ts` plays it, `web/book/timing.ts` finds each word in the sound, `web/screens/listen.ts` lights it up and turns the page. `shared/speech.ts` finds where someone talks, `shared/breaths.ts` cuts the text, `worker/make/aloud.ts` has it said. The voices of the characters are in `shared/casts.ts`, the others in `worker/make/narrator.ts`. A wrong speaker can be put right by hand in `who` in `chapter-N.json`. Run `scripts/try-aloud.ts` before another voice goes live |
| Someone reads aloud | `web/screens/reading.ts` lights the words, turns the page and helps; `web/book/follow.ts` finds the word they have come to; `web/audio/line.ts` sends the voice. `worker/make/follow.ts` passes it on and pays, `worker/paid/ears.ts` is Saaras. Run `scripts/try-read-aloud.ts` before the finding changes |
| What a phone keeps of a book | `web/book/kept.ts` |
| How the words of a book look | `web/design/parts/text.css`; day and night in `web/design/tokens.css` |
| A page in another language | `web/book/translated.ts` asks, `worker/make/translate.ts` answers. A new language is a line in `shared/languages.ts`, then run `scripts/try-languages.ts`. The question is `howToSayIt` in `worker/prompts.ts`. Run `scripts/try-pages.ts` before a change of it goes live, because the tests can't see what Sarvam makes of it |
| The words of a reel in another language | `web/subtitles.ts` asks, `worker/make/subtitles.ts` answers. What 105B is told is `howToCaption` in `worker/prompts.ts` |
| Which parts make a film | `filmOf` in `shared/book.ts`; `worker/films.ts` finds the tellings |
| How a film plays, its poster and its end | `web/screens/film.tsx`; who stands on the poster and bows is in `web/stage/curtain.ts` |
| A cover | `web/design/parts/cover.tsx`. A new book on the shelf needs its drawing there, or it gets the plain label |
| A thing any book can use | `web/stage/puppets/thing-<name>.svg`, then `node scripts/draw-shadows.ts`. How a name finds its drawing is in `web/stage/things.ts` |
| The clothes of the plain puppets | `scripts/dress-people.ts` |
| How a person of a whole book looks | `scripts/people-looks.ts`, then `scripts/draw-people.ts <folder> <name>`. With sheets from elsewhere: `scripts/cut-people.ts`. How tall they are is `h` in `people.json` |
| When a box may take the focus | `web/design/parts/keyboard.ts` |
| What is seen before the app has loaded | `index.html`: the sky and the name. `vite.config.ts` puts the stylesheets last |
| Pictures, puppets, when a prop appears | `stories/<name>/stage-N.json` |
| How puppets move | `web/stage/motion.ts` |
| A reel that speaks another language, and who may allow that | `web/voices.ts` asks, `worker/make/likeness.ts` answers. The words of the permission are in `shared/consent.ts`. `worker/make/say-right.ts` lets Saaras listen to each copy, because a copied voice may say its last words again. `worker/mp3.ts` cuts the sample and joins what comes back |
| Which mood or size a telling gets | `worker/make/mood.ts` |
| What the artist is told about a character | `newLookOf` in `worker/prompts.ts`. Then run `scripts/try-looks.ts`: small changes of words lowered the score |
| How a character is cut out | `web/stage/cutout.ts` |
| Which fillers are cut, or captions that run early | `shared/cut.ts` |
| How the timer hears speech | `web/audio/loudness.ts` |
| Sound that won't start | `web/stage/player.ts` |
| Music | `web/stage/music.ts`; `scripts/make-music.ts` makes a new tune |
| The story so far | `cue-N.json` and `part-N.json` in our own books, `worker/make/so-far.ts`, the question for other books in `worker/prompts/so-far.ts`, when it is offered in `web/book/so-far.ts`, its paper in `web/screens/so-far.tsx` |
| What the book answers | `worker/make/ask-book.ts`, where it looks in `worker/make/passages.ts`, the question in `worker/prompts/ask-book.ts`, its paper in `web/screens/ask-book.tsx`, whom it offers to ask about in `web/book/people-here.ts` |
| What comes back, and when | `web/book/again.ts`. The questions are in `worker/prompts/recall.ts`; the screen is `web/screens/remember.tsx` |
| What is kept of a photographed page | `worker/make/photo-lines.ts`; how pages become a book is in `web/book/paper.ts`, the screen is `web/screens/paper.tsx` |
| Who can be talked with, and how they are | `stories/<name>/guests.json`; in an uploaded book `worker/make/guests.ts` and `describe.ts`. What they are told is in `worker/prompts/meet.ts`; the screen is `web/screens/meet.tsx` |
| What the app itself says, in both languages | `web/words.ts` |
| How one part of a screen looks | the part of that name in `web/design/parts/` |
| How it looks on a laptop | the end of the same stylesheet; sizes in `web/design/tokens.css`. `web/design/parts/wide.ts` says whether the window is wide, for what is another element there |
| What the space bar does while telling | `useSpace` in `web/design/parts/voice.tsx` |
| Where Close and Back lead | `leave` in `web/route.ts` |
| When a recording is too short, and what follows each failure | `web/screens/steps.ts` |
| How the kite flies | `web/design/parts/flight.ts` |
| What a relative sees who opens a family link | `web/screens/invite.tsx` |
| The home-screen icon | `web/design/brand/bolbo-icon.svg`, then `node scripts/draw-icons.ts` |
| What happens after a video in the feed | `web/screens/reel.tsx` |
| How the feed swipes | `web/design/parts/swipe.ts` |
| What an AI storyteller says, and in which voice | `scripts/tellers/<name>.json`; how it becomes sound is in `scripts/voice.ts`, and when each word is said in `scripts/true-words.ts` |
| Consent words | `shared/consent.ts`, and raise its version |
| Feed order | `worker/trending.ts`; what each thing people do is worth is in `worker/db/lists.ts`; what comes before it is in `web/feed.ts` |
| What WhatsApp shows for a link | `worker/routes/pages.ts`, and the pictures in `public/links/` from `scripts/draw-links.ts`. One for each part of a short story, and one for a book with many chapters; a test checks that |
| A prompt for a live request | `worker/prompts.ts` |
| How long a scene stays, and when scenes just follow the story | `worker/make/watchable.ts` |
| What is never drawn | `worker/make/allowed.ts` |
| A limit | the admin page for money; `shared/limits.ts` for lengths and sizes; `worker/paid/index.ts` for prices and retries |
| What the server sends to the screens | `shared/api.ts` |
| Who can see a telling | `SEE` in `worker/db/common.ts` |
| What Delete removes | `worker/delete.ts` |

**Two threads, no collisions.** They meet at the `Telling` format, the stage's `mount()`, the parts in `web/design/parts/`, and the scene names. Those are fixed in pull request 2. Titles start with `design:`, `build:` or `both:`. Only the build thread changes `package.json`, `shared/` and migrations. If the sample looks wrong in the stage's test page, that is Design's to fix. If the sample is right and a real telling is wrong, it is Build's.

| Pull request | Day | What |
| --- | --- | --- |
| 1 `build: skeleton` | 25 | Checks, first deploy, and a test page that records, cleans and plays back. **Try it on an iPhone and an Android** |
| 2 `both: contracts` | 25 | Formats, sample telling, Part 1's words, empty versions of every screen |
| 3 `design: look and stage` | 25 | The finished design system and player move in, and play the sample |
| 4 `build: read and tell` | 25 | The real recorder and screens |
| 5 `build: first real telling` | 26 | Database, files, limits and consent first, then a real voice becomes a video |
| 6 `build: the judge's path` | 26 | Question, drawing, typing, every failure |
| 7 `design: part 1 finished` | 26 | Music, final pictures, every screen styled |
| 8 `build: share` | 27 | Safety check, report, delete, admin, feed, likes, "Phir kya hua?" |
| 9 `build: family` | 27 | Link, answers, family video |
| 10 `both: Bade Bhai Sahab part 2` | 27 | "Phir kya hua?" needs it |
| 11 `build: follow and profile` | 28 | Also the home-screen icon |
| 12 `both: Bade Bhai part 3, Kabuliwala part 1` | 28 | Kabuliwala parts 2 and 3 can be read, but not told, until there is time |

**Adding a book** means running `scripts/add-book.ts` and then `scripts/prepare-book.ts`, and drawing its cover. Then read every section: is the right one on the stage, does the question suit it? Write a `soFar` line in each `cue-N.json` but the last, for people who watch the next part first. The rest of the code doesn't change.

**Drawing people.** `looks` in `people.json` says how everyone looks. Anyone on two legs is drawn over a brother's sheet of poses, because the model keeps each outline exactly. Animals on four legs and birds are drawn from words alone. Names are never sent to the artist: a famous name could bring back an actor's face. The people of the first four whole books were drawn by `scripts/draw-people.ts`. Those of the others come from the image tool of ElevenLabs, with the same model family, the same sheets to draw over and the same rules, and `scripts/cut-people.ts` cut them out. Each has their own height: an elephant next to a boy looks like one, and when two don't fit on the stage at their full size, both get smaller together.

## Testing

**Automated, about 2.5 hours to write**

1. `tests/worker/privacy.test.ts`: a stranger gets "not found" for everything in a family telling. Delete leaves nothing behind.
2. `tests/worker/paid.test.ts`: nothing is paid twice, retries stop, an empty pot refuses.
3. `tests/unit/cut.test.ts`: captions still match after cuts. "आ", "तो" and "हाँ" are never cut.
4. `tests/e2e/tell.spec.ts`: the whole path with a fake microphone; typing; a refused microphone; a dropped upload.

`tests/e2e/read.spec.ts`: pages turn and none is out of reach at any size of letters, a place is kept, highlights, bookmarks, meanings, translation, another language. `tests/e2e/read-laptop.spec.ts`: two pages, the mouse and the keys. `tests/e2e/listen.spec.ts`: the voice, the word that lights up, and the pages that turn with it. `tests/unit/importing.test.ts` and `tests/e2e/books.spec.ts`: books made to be difficult or harmful are opened or refused.

There are also tests for how sentences are split, the feed's order, whether every scene has its pictures, and each of the other screens in a phone-sized browser.

The fake Sarvam replaces only the network call, so our own checking and retrying are really tested. GitHub runs all of this on each pull request, with no keys.

**By hand**
- `docs/phone-test.md` on an iPhone, a cheap Android and an older phone, **starting on 25 December**. A computer can't show how an iPhone records.
- `npm run try-ai` with real Sarvam, under Rs 5 a run. Pass: 80% of sentences get a fitting scene, no invented objects, no real word cut.

**When to stop**

| When | Go on if |
| --- | --- |
| 25 Dec | A phone records, cleans and plays back |
| 26 Dec | A real telling becomes a video on a phone |
| 27 Dec | A stranger can't open a family telling. Someone new finishes in about 100 s |
| 28 Dec, 20:00 | No new features after this |
| 29 Dec, 11:00 | No changes at all. Film, then submit |

If the privacy or spending tests fail, the link is not shared.

## Putting it live

- `main` is what is live. Merging a pull request with passing tests is meant to deploy it, through GitHub Actions. **Not set up yet:** `ci.yml` only runs the tests, so the owner's computer deploys.
- It needs one Cloudflare token that can change only the Worker named `bolbo` and ends on 31 January. Strangers' pull requests never get it.
- The first deploy, the web address, the keys and database changes go through the owner's computer. Such a narrow token can't create a Worker, and the cloud threads' own Cloudflare connection doesn't work with `cf`.
- There are no separate preview sites. The live site is the test site until 28 December. Its address is not a secret, so the Sarvam and OpenRouter keys are added only in pull request 5, once the limits work.
- Database changes only add. Rebuilding a table silently erased every like **[tested]**.
- To undo a bad release: Cloudflare dashboard, `bolbo`, Deployments, previous version. Then revert the pull request.
- Logs hold the step, time, cost and result. Never words, names or links.
- Cloudflare's spending limit stays off: it covers the whole account and would stop the other sites.

## If time runs short

The meeting asked for about 77 hours of work. This version is about 40 for the build and 11 for the design, so it fits only if both threads work at the same time.

**Cut first, in this order:** the voice-driven tilt, the profile grid (use a list), drawings for relatives' answers, Bulbul for typed tellings (captions and music only), Kabuliwala part 1.

**Only with the owner's yes:** noise removal, which they asked for. Fillers and pauses would still be cut.

**Never cut:** your own voice, captions, scenes that follow the words, the question and its drawing, typing, follow, the family video, consent, delete, report, spending limits.
