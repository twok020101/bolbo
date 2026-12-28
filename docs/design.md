# Design

Bolbo is read, tell, watch, read on. A person reads a book the way they read any book, tells a part of it their own way, answers one question about their own life, and gets a puppet video in their own voice. Whoever watches it can open the next page of the same book. The look is a kite-paper day outside and a lamp-lit puppet stage inside the video.

**See it.** In a clone of this repo, open these files in a browser. They need no server.

- `web/design/tap-through/index.html` to tap through the whole loop, reels included
- `web/design/index.html` for every colour, type style and part

In the samples, the tellers, their likes and the listening are made up, and there is no sound. None of that is in the app.

This page holds the rules. Each part has its own short page in [`web/design/components/`](../web/design/components), and [`web/design/README.md`](../web/design/README.md) says what the app uses and what is only the design.

## The five rules
1. **Every element has a job.** Before adding one, finish this sentence: "Without this, the person cannot ___." If you can't, leave it out.
2. **Pink means "do this next".** One `rani` fold per screen, never two. None on the choice between Everyone and Only family, and none inside a video.
3. **Yellow means "your voice".** `yellow` is for the talk button, the word being spoken, the part you are on, and word meanings. Nothing else.
4. **Move only when something happened.** A movement shows what changed, where it went, or that Bolbo heard you. Nothing moves beside words that are being read.
5. **The page is always near, and so are the videos.** A section ends in telling, or in reading on: neither is hidden behind the other. Every reel carries the fold into the book and ends on the next page. Books and Watch stand at the top of every screen, also of an open book. You swipe to the next reel; it never moves on by itself. Only a film does, because that is what they chose.

## Screens
| Screen | The one job | Filled button |
|---|---|---|
| Opening | Read on an `ink` strip what Bolbo is, choose a language (that tap also turns sound on), then Read a book or Watch | none, two equal buttons each time |
| Shelf | Go on with a book, or choose one | आगे पढ़िए / Read on. On a first visit: यहाँ से शुरू कीजिए / Start here |
| Read | Read | none on a page. At the end of a section: अब आप सुनाइए / Now you tell it |
| Tell | Talk | the yellow voice button |
| Talk with someone from the book | Say something to them | the yellow voice button |
| What you remember | Say it, or look at the meaning | the yellow voice button; for a word, the pink fold |
| Photograph pages | Take a photo of each page, then read | फ़ोटो लीजिए / Take a photo, and अब पढ़िए / Now read it once there is one |
| Question | Say one thing about yourself | the yellow voice button |
| Your video | Decide who sees it | none, two equal buttons |
| Watch | Swipe through tellings, want the next page | फिर क्या हुआ? / What happened next? Where the reel is of another story than the one that comes next: यह कहानी पढ़िए / Read this story |
| Film | Watch all that someone told of a book | चलाइए / Play the film. At the end: फिर क्या हुआ? / What happened next? |
| You | See what your telling did, read on | भाग 2 पढ़िए / Read Part 2 |
| Family | Send it, or answer too | परिवार को भेजिए / आप भी बताइए |

Left out on purpose: tab bar, splash screen, sign-up wall, settings, pop-up messages, badges, streaks, follower counts, comments, confetti, praise, progress bar, visible countdown, transcript.

## An open book
It must feel like a book, and everything that a reading app can do must be in sight. Nothing may need a gesture that nobody told you about.
- **The page.** `paper`, the words in `font-story`, nothing beside them. There is no scrolling down.
- **A page is a leaf of paper.** It folds over along a slanting line, with its own shadow, and what is printed on it shines through its back. It follows the finger, and falls back when you let go too early. A swipe, a tap on the outer eighth of either side, the arrows beside the book, the wheel or the keys all turn the same leaf, also into the next chapter. With reduced motion the next page is simply there.
- **On a laptop two pages lie open** on a `board`, with a gutter, and the leaf turns between them. From 960 x 620, or later when the letters are larger: a line needs 33 of them. On a large screen the letters grow by 2 or 4 px. A section always ends on the right page.
- **The line above** has a sign and a name for each: Books, Watch, Contents, Translate, Text, Bookmark. **The line below** has Listen, You read and Ask, then how far your turn is, in minutes, and the page of this section. Never a percentage of the book. On a phone it looks like the line above, a sign over each name, so that all three fit with their words.
- **The first time**, three lines say how: tap a word, hold and drag, swipe. With a mouse they speak of clicking. The first tap takes them away for good.
- **Tap a word** and a card stands at it with its meaning, asked for by itself. One tap below it chooses another of our 11 languages, and from then on every word is explained in that one too. **Hold and drag**, or drag with a mouse, and the words you pass are taken, one by one. The same card then highlights them, translates their sentence, or takes the whole sentence. It points at the words and never covers them.
- **A highlight** is a stroke behind the words in one of four colours: haldi, guava, parrot, monsoon. A tap on it opens the card, to change or remove it. All of them are in Contents, under My highlights, and the first three stand on the Tell screen as a reminder.
- **A bookmark** is a `ribbon` that drops out of the top of the page once, and from then on turns with its leaf. One tap on Bookmark brings it, another takes it back.
- **Translate** chooses the language of the page. **Text** has four sizes, day or night. Night is ink blue with white words, never black, and only the book is dark. Another size or language keeps the reader at the same sentence.
- **Listen**, and a voice reads from the top of the page. The sentence is `said` and the word in it `saying`, over the highlights, which shine through. The page turns when the voice leaves it, but never for someone who has turned to another page. A tap on a word stops the voice, and its card has Listen from here. While it reads, the button is yellow and says Pause, and beside it stands how fast: a tap takes the next speed. Where someone in the story talks, only what they say is `said`, and their name stands beside the speed.
- **You read**, and they read aloud from the top of the page. The word that comes next is `saying`, and what they have read of its sentence is `said`: the same two colours as when a voice reads, because it is the same thing the other way round. The button is yellow and says Done. The line below says where to begin until the first word is said, then nothing. At a word where they stop, the narrator says it once. No word is ever marked as wrong, and nothing is counted. A tap on a word stops it, and they go on from there with the next tap on You read.
- **The end of a section** is a page of its own, with a small kite, one line that says a telling becomes a puppet video, and three buttons of the same height: Now you tell it, Read on, and Talk with someone from the book. Telling is an offer, never a gate.
- Someone who comes from a video lands where it stopped. One slip says so and tells the book until there in two or three sentences, with the way to their own page in this book, or to its beginning. Any tap or turn takes it away. Their own page stays their place until they read on past this part.
- What Sarvam translated says "Translated by Bolbo" under the heading. The writer's own words are one tap away.
- An own book looks like every other book, and its sections end with the same turn. The first time its text has to leave the phone, to tell or to translate, a sheet comes up from below and asks: four short lines, and two equal buttons. No leaves them on their page.
- While a section of it is prepared for the first time there is only a title and one line. If it may only be read, or only the family may see the video, that is said before they talk.

**The shelf.** The book you are in lies open on top, with the fold Read on. Then the other books, the shortest first, with a line that says in how many languages they can be read, then Bring your own book and Photograph a paper book. A cover is one plain object from the story on a cloth of the lamp, with the title on `ink`. No pink or yellow. An own book has only a label.

## Colour
- Ground: `sky` for the app, `paper` for anything you read. Text is `ink` on both. Use `ink-soft` only for credits and small notes.
- `ink`, `paper` and `sky` change places at night, inside an open book only. Text on `rani` and `yellow` stays as it is by day: use `on-rani` and `on-yellow`.
- `rani` with `paper` text for the fold. `rani-shade`, `yellow-shade` and `crease` exist only as the shaded side of a fold.
- Inside a video: one lamp per teller (`lamp-haldi`, `lamp-guava`, `lamp-parrot`, `lamp-monsoon`, each with its `-edge`), `floor` below, `rod` for sticks and string. Families use parrot.
- Words over a video always sit on a solid `ink` plate. Never put text straight on a lamp.
- No other gradient, shadow, blur, glass or transparency anywhere, with one exception: the bend of a leaf that turns, and the gutter of the open book. Otherwise the lamp is the only gradient, and the only shadows are the ones baked into the puppets.
- The marker colours (`marker-*`) are only for highlights, `taken` for words under the finger, `said` and `saying` for what a voice reads, `ribbon` for a bookmark.

## Type
- `font-story` (Tiro Devanagari Hindi) carries only the book's words. `font-ui` (Anek Devanagari) carries everything Bolbo or a teller says. The change of letter tells you who is speaking.
- Hindi story text is `story-hi`, 21 on 36. English is `story-en`, 20 on 31. Both grow and shrink with the reader's choice of letters. The last line of a part is `story-last`. Nothing is smaller than 15, except the names above the page on a phone narrower than 350: 13.
- Set `lang` on every block. Split text only at spaces. Never cut, animate or colour single Devanagari letters. Give Hindi headings a line height of at least 1.3, so no matra is clipped.
- Line lengths stay under 38 Hindi or 60 English characters on a phone. On a laptop a column of words is at most `column` wide, 440 px.

## Shape and space
- Everything is paper: `radius-paper` on cards, buttons and plates. Only the voice button and the hint are round, because only they are not paper.
- Side margin 24. Steps are 4, 8, 12, 16, 24, 44. Touch targets are at least 48 high. On a laptop the side margin is `gutter`, and covers, tiles and columns stand `gap` apart.
- Phone first, 320 to 430 wide. Watch is full screen: one reel, edge to edge, under the nav line. A wide window is not a wide phone: see the next section.

## On a laptop
From 900 px wide and 500 px high. Below that, everything is the phone's, also a phone on its side. The idea: **the window is the table, and the book lies on it.** What a phone shows one after the other lies side by side here.

| Screen | Left | Right |
|---|---|---|
| Opening | The lamp fills the window, with a brother on either side | An `ink` plate between them says what Bolbo is. The question is on a sheet of paper below |
| Shelf | The book you are in, open: its cover and title | Its other page: the sentence where you stopped, and the fold. All covers lie below, in a grid |
| Tell, Question | The words | The kite or the one who asks, the voice button under it |
| Your video, Family | The video | A page of paper: who may see it, or whom to send it to |
| Watch | The video, with its buttons beside it and the edge of the next one below | The book. It is closed while the video tells what is in it, and opens where the telling ends |
| You | A band of paper with your news and the fold | Below it, your videos as tiles |

- **One line at the top, always the same**: `top-line` high, the name, Books, Watch, You, and the other language at the right. Only while someone tells is there just the name and Close.
- **Nothing gets wider because there is room.** What is on a screen ends at 1312 px. The fold is `fold-width`, never a banner. More room gives more margin, a larger video and larger letters (`w-hero` to `w-body`), not longer lines.
- **A video keeps its shape**, 2 by 3 and at most 640 px wide. Nothing lies on top of it that a phone needs there only for lack of room: the buttons stand on the rail.
- **Sheets become places.** What comes up from below on a phone lies under or beside the video here. A question that stops everything is still in the middle, on solid `sky`.
- **The pointer** only wakes what can be opened or pressed. A cover opens by 26 degrees in `t-hover`; a button gets the thicker line. Nothing appears only under the pointer, because a finger on a large tablet has none.
- **The keys.** Space starts and ends talking, and pauses a video. The arrows and Page Down go to the next video, or scroll the page if you opened it. Escape puts a sheet away. The same can always be done with a button you can see.
- **A file** can be dropped anywhere on the shelf. A dashed line around the window says so while it is held there.
- **The words** say computer, not phone, to whoever has a mouse.
- `useWide()` in `web/design/parts/wide.ts` is only for what is another element on a laptop. What merely looks different is at the end of the part's own stylesheet.

## Talking with someone from the book
- They stand in the middle, whole, without a rod, and what they say is on paper above them, with its tip to them. The words are `font-ui`: they are not the writer's.
- They lean in while you talk, look away while they think, and sway with their own voice. They stop talking when you begin.
- Only what was said last is on the screen. It is a talk, not a list of messages.
- They speak the language that you speak, and change with you. Typing is always one tap away.
- "An AI voice. This talk isn't kept." stands under the first greeting.
- They never praise you, never test you, and say goodbye by themselves after six turns. Then the page's own buttons are there again.

## The story so far
- One slip of paper over the page, once, when they come back on another day. Two equal buttons: hear it, or read on. A tap on the page puts it away as well.
- It never says how long they were gone, and nobody is reminded to come back.
- The words are `font-story` and stand there while the narrator reads them.

## Ask the book
- **Ask** stands beside Listen below every page, with its word. The slip leaves the top of the page in sight, because the question is about it.
- Two people who spoke on the last pages can be asked about with one tap. The microphone is the large yellow button, and typing is one tap away.
- The answer is in `font-story` and is read by the voice of the book. The writer's own line lies on white paper below, with the name of its chapter. In a language that they don't read, only the chapter is named.
- When the pages don't tell yet, it says only that. No hint that there is something to come.

## A film
- What someone told of a book, at least two parts that follow each other, one after the other. Nobody makes it: it is there as soon as the second part is told to everyone.
- Its poster has everyone who is in it side by side, with the one who is there most in the middle. The plate over their heads says what it is called and who tells it, and whether that is an AI storyteller.
- Before each part its name stands on a card, long enough to be read. If the voice is still being made in their language, the card says so and waits.
- While it plays, the page below has only the names of the parts. Language, Send it and Follow come back when it is paused. On a laptop all of it stays.
- One language holds for the whole film. A new one starts the part again.
- After the last word everyone comes out once more and bows, while the plate names the writer and the teller. It says The end only at the end of the book, otherwise The story so far, and the fold goes on where the film stopped.
- The screen of the phone stays on, because nobody touches it for minutes.

## What you remember
- One button on the shelf, only on a day when something comes back. No number on it, no reminder and no streak: missing a day costs nothing.
- Someone from the book asks as a friend would. They never say right or wrong. They tell it themselves, and the writer's sentence stands below in `font-story`.
- "You tell me" is always there. It is as good an answer as any other.
- A word comes back in the sentence where they met it, marked in yellow. They look at its meaning, then say themselves whether they knew it: two equal buttons.
- What is said about the result is only when it comes back.

## A paper book
- The photos stand in a row in the order they will be read, with their number, and a tap takes one away. The one that is being read has the yellow edge.
- The language of the book is one line with the phone's own list, set to the language of the app.
- Nothing leaves the phone before a sheet has said who reads the photos and how long they are kept, with two equal buttons.
- A page on which nothing was found is named by its number. The others are not read again.
- What comes out looks like every other own book.

## Motion
Three speeds of arrival and one way out: `t-tap` under a finger, `t-swap` for a change in place, `t-enter` for something arriving, `t-settle` for something with weight. `e-flick` starts fast and lands softly, `e-swing` is a thing hanging or walking, `e-leave` is a thing going away.
- **Snap, settle, hold.** Arrive, overshoot once, stop. Then stay still until something happens. The only things that breathe while nothing happens are the kite before you talk, the line around your word while the picture is drawn, and the pair on the opening screen.
- **One object, several lives.** The page folds into the kite, the kite carries the voice, the kite unfolds into the next page. Never cut between them.
- **Start from where it is.** A new movement begins at the pose the last one ended in.
- **The swipe belongs to your hand.** In the feed the reel follows your thumb and the puppets swing on their rods because you shook them. When the reel lands, they stand still.
- At most two things move at once, three at a scene change. Move `transform` and `opacity` only.
- With reduced motion on, arrivals become a 150 ms fade, the fold, the flights and the swing of a swiped reel are skipped, and the kite moves in five steps with the time. Every meaning stays.

## Puppets
- Characters are painted leather puppets with stitched edges, cut out whole, on a rod, with their own baked shadow. Things are plain bold cut-outs in their usual view. Those that any book can use are flat SVG with a firm dark outline, at least as tall as wide, with air above, or below for what flies. They also stand in for a drawing that couldn't be made. The test: at 60 px, without its name, would a stranger say what it is?
- A whole book's people have three poses: stand, act and low. All three are pictures of the same height on the same floor, so someone who sits stays the right size. They face right. Nobody wears light blue: it is the background that is cut away.
- A rod never stands without its puppet. The stage is never empty while someone talks: the teller's own thoughts are said over the scene before them, in larger words, and whoever comes first is there from the first word. Only when no picture can be shown do the words have the stage, large.
- Nobody's head is behind the plate with the teller's name. The more lines it has, the smaller the puppets are. AI storyteller stands beside the name, where that fits.
- The last thing on the stage is what the teller named: a picture on a paper card, or their word on a `yellow` one with a stitched edge. It hangs below the plate with the teller's name, however tall that is.
- A character looks the way this teller describes them, and stays the same person in every pose and in all of this teller's parts. Where they say nothing, the story's own puppet is the model. Change the pose by leaving and entering, never by fading one pose into another.
- The feeling of the telling changes the light, the weather, the music and how big someone is. It never changes the words or the scenes.
- Never draw a real person: not the teller, not family. Ask for a thing, draw the thing.
- `boy-down` is for a line in the story. It is never a reaction to a teller who has gone quiet.

## Words
- Sound like a friend leaning in. Eight words or fewer, one thought. In Hindi always आप, in words a grandmother uses.
- Don't guess gender: write "आपका मन कहाँ भागता था?", not "आप क्या करते थे?".
- Name the button after what the tap does: बोलिए, हो गया, दोबारा बोलिए. Never "submit", "next" or an icon alone.
- Never grade. No "great job", no scores. Never hurry. Never blame: say what to do now.
- Don't give away the end of a part above its last line. Credit the writer on every part and say it is retold.

## Honesty
- Show only hearts that exist. With none, say "भाग 1 सुना दिया।" and nothing about hearts.
- The number of hearts stays off the video until you have tapped the heart yourself.
- The feed says how it is ordered, in one line at its end. No views, ranks or badges.
- A video that tells more than you have read of that book says so on its plate: This goes past your page. It isn't hidden.
- The voice on a video is the teller's. If it speaks another language than the app, the words are translated by themselves, and the plate says who did that: Translated by computer. In a translation no word is yellow, because that means: this is being said now. One tap on Language gives the teller's own words back, for this video and all that follow.
- A voice like the teller's in another language is only for who asks for it under Language, and only where the teller allowed it. Every video begins with the real voice, also when they come back to it. While the other one speaks, the plate says "AI voice, like Meera's", before anything else, so that the smallest screen shows it too. The puppets, the words and the music stay as they are.
- A video never leads into the next one by itself. Its last page names who is next. A film says before it starts how many parts it has and how long it takes.
- Nothing is posted, sent or shared until the person taps who may see it. Neither choice is marked for them. A family answer can never be posted to everyone.

## Every phone
- Budget: 300 KB for the first screen, the first scene's pictures before the first word, the rest while it plays. In the feed only three reels exist at a time, the one on screen and its neighbours. Test at 4x CPU slowdown and on one real cheap Android phone.
- A box takes the focus only inside a tap, or an iPhone shows a ring and no keyboard. Otherwise it says: Tap here to type.
- Focus is a 3 px `ink` ring with a `paper` gap. On each new screen, move focus to its heading. Say nothing through a screen reader while the microphone is open.
- Text at 200% must still show every word and reach every button. Between the bars of a phone's browser that leaves 197 by 330 pixels. What has no room on a video there, Follow and Language, is on its page. At 150% that is true as well: a line of its own for Follow would make the puppets a third smaller.

## Not tested yet

No real phone, screen reader or microphone, and nobody outside the project has tried it. Swiping, turning a leaf and dragging over words were tested only with simulated touches. Check the pages of a book at every size of letters, the fold, the kite with a real voice, and sound carrying on from one reel to the next, on an iPhone and a cheap Android phone. The laptop screens were tested in Chromium only, from 900 by 600 to 2560 by 1300. Safari, Firefox and a trackpad are still to be tried.
