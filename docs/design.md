# Design

Bolbo is read, tell, watch, read on. A person reads two minutes of a story, tells it their own way, answers one question about their own life, and gets a puppet video in their own voice. Whoever watches it can open the next page of the same book. The look is a kite-paper day outside and a lamp-lit puppet stage inside the video.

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
5. **The page is always near.** Reading ends in telling. Every reel carries the fold into the book and ends on the next page. You swipe to the next reel; it never moves on by itself.

## Screens
| Screen | The one job | Filled button |
|---|---|---|
| Opening | Choose a language (that tap also turns sound on) | none, two equal buttons |
| Read | Read one part | अब आप सुनाइए / Now you tell it |
| Tell | Talk | the yellow voice button |
| Question | Say one thing about yourself | the yellow voice button |
| Your video | Decide who sees it | none, two equal buttons |
| Watch | Swipe through tellings, want the next page | फिर क्या हुआ? / Phir kya hua? |
| You | See what your telling did, read on | भाग 2 पढ़िए / Read Part 2 |
| Family | Send it, or answer too | परिवार को भेजिए / आप भी बताइए |

Left out on purpose: tab bar, splash screen, sign-up wall, settings, pop-up messages, badges, streaks, follower counts, comments, confetti, praise, progress bar, visible countdown, transcript.

## Colour
- Ground: `sky` for the app, `paper` for anything you read. Text is `ink` on both. Use `ink-soft` only for credits and small notes.
- `rani` with `paper` text for the fold. `rani-shade`, `yellow-shade` and `crease` exist only as the shaded side of a fold.
- Inside a video: one lamp per teller (`lamp-haldi`, `lamp-guava`, `lamp-parrot`, `lamp-monsoon`, each with its `-edge`), `floor` below, `rod` for sticks and string. Families use parrot.
- Words over a video always sit on a solid `ink` plate. Never put text straight on a lamp.
- No other gradient, shadow, blur, glass or transparency anywhere. The lamp is the only gradient, and the only shadows are the ones baked into the puppets.

## Type
- `font-story` (Tiro Devanagari Hindi) carries only the book's words. `font-ui` (Anek Devanagari) carries everything Bolbo or a teller says. The change of letter tells you who is speaking.
- Hindi story text is `story-hi`, 21 on 36. English is `story-en`, 20 on 31. The last line of a part is `story-last`. Nothing is smaller than 15.
- Set `lang` on every block. Split text only at spaces. Never cut, animate or colour single Devanagari letters. Give Hindi headings a line height of at least 1.3, so no matra is clipped.
- Line lengths stay under 38 Hindi or 60 English characters on a phone, 440 px on a laptop.

## Shape and space
- Everything is paper: `radius-paper` on cards, buttons and plates. Only the voice button and the hint are round, because only they are not paper.
- Side margin 24. Steps are 4, 8, 12, 16, 24, 44. Touch targets are at least 48 high.
- Phone first, 320 to 430 wide. Watch is full screen: one reel, edge to edge, under the nav line. From 900 px the reels keep the left and the page lies open on the right (see [Laptop](../web/design/components/Laptop/README.md)).

## Motion
Three speeds of arrival and one way out: `t-tap` under a finger, `t-swap` for a change in place, `t-enter` for something arriving, `t-settle` for something with weight. `e-flick` starts fast and lands softly, `e-swing` is a thing hanging or walking, `e-leave` is a thing going away.
- **Snap, settle, hold.** Arrive, overshoot once, stop. Then stay still until something happens. The only things that breathe while nothing happens are the kite before you talk, the line around your word while the picture is drawn, and the pair on the opening screen.
- **One object, several lives.** The page folds into the kite, the kite carries the voice, the kite unfolds into the next page. Never cut between them.
- **Start from where it is.** A new movement begins at the pose the last one ended in.
- **The swipe belongs to your hand.** In the feed the reel follows your thumb and the puppets swing on their rods because you shook them. When the reel lands, they stand still.
- At most two things move at once, three at a scene change. Move `transform` and `opacity` only.
- With reduced motion on, arrivals become a 150 ms fade, the fold, the flights and the swing of a swiped reel are skipped, and the kite moves in five steps with the time. Every meaning stays.

## Puppets
- Characters are painted leather puppets with stitched edges, cut out whole, on a rod, with their own baked shadow. Things are plain bold cut-outs in their usual view.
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
- Nothing is posted, sent or shared until the person taps who may see it. Neither choice is marked for them. A family answer can never be posted to everyone.

## Every phone
- Budget: 300 KB for the first screen, the first scene's pictures before the first word, the rest while it plays. In the feed only three reels exist at a time, the one on screen and its neighbours. Test at 4x CPU slowdown and on one real cheap Android phone.
- Focus is a 3 px `ink` ring with a `paper` gap. On each new screen, move focus to its heading. Say nothing through a screen reader while the microphone is open.
- Text at 200% must still show every word and reach every button.

## Not tested yet

No real phone, screen reader or microphone, and nobody outside the project has tried it. Swiping was tested only with simulated touches. Check the fold, the kite with a real voice, and sound carrying on from one reel to the next, on an iPhone and a cheap Android phone.
