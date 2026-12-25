# The design system

The rules are in [`docs/design.md`](../../docs/design.md). This folder holds the working parts: plain HTML, CSS and JavaScript, with no build step.

| Here | What it is |
| --- | --- |
| `index.html` | Every colour, type style and part on one page |
| `tap-through/` | The whole loop, working, in Hindi and English. `walk.js` joins the parts, `data.js` holds the words and sample tellings |
| `tokens.css` | Colours, sizes, times and type styles, each with what it is for |
| `bundle.css`, `bundle.js` | Every part and the puppet player, as `window.Bolbo`. `bundle.d.ts` lists the calls |
| `components/<Name>/` | The rules for one part, and a page that shows it |
| `brand/`, `fonts/` | The name and icon, and the two typefaces with their licences |
| `../../stories/bade-bhai-sahab/pictures/` | The puppets and things, each with its shadow. `icon-*` are samples of what a teller might name |

## Moving it into the app

| From | To |
| --- | --- |
| `tokens.css`, `fonts/` | Stay here |
| `bundle.css` | `screens.css` and `motion.css` here, and `web/stage/stage.css` for the puppets |
| `stage`, `cues`, `actor`, `move` in `bundle.js` | `web/stage/`, behind `mount()` |
| The other parts in `bundle.js` | `ui.tsx` |
| Scenes in `data.js` | `stories/bade-bhai-sahab/stage-1.json` |

`tap-through/` stays as the example of how the parts join, including what happens when someone leaves in the middle of a movement.

**The player doesn't do these yet**, and `docs/contracts.md` needs them:

- Take a `Telling` and work out the cues from its words and `stage-N.json`.
- `answerAt`, and `setThing`, so a late picture can turn the card.
- Loudness as a string of digits, one for every 0.1 s, and `unlock()`.
- The cut-out and shadow of the live drawing, in `web/stage/cutout.ts`. If under 20% or over 95% of the picture is removed, show the paper card.

## The reel feed

Watch is a feed: one full-screen reel at a time, swipe for the next. So `watch` and `feed` in `docs/decisions.md` are one screen. [Reels](components/Reels/README.md) has the rules.

- **Only three reels exist at once.** `fill` runs again when an old one comes back, so keep likes and follows outside it.
- **Data.** `GET /api/feed` gives the order and the first 5 tellings. When a reel lands, fetch the telling two ahead. Put unheard next parts from `/api/feed/following` first. Set the order when Watch opens and keep it while the person is there.
- **Next voice.** When a reel lands, fetch the next one's MP3 and its first scene's pictures, so the voice can start as the reel arrives.
- **Sound on iPhone.** Safari starts sound only from a tap, and a swipe is not a tap ([WebKit](https://webkit.org/blog/6784/new-video-policies-for-ios/)). Use one `<audio>` for the whole feed, start it inside a tap, then only change its `src`. If the phone still refuses, `onBlocked` runs and the play sign shows. It works in desktop Chrome with test sounds. **[phone]**
- **`mount()` needs two more options for this:** the shared `<audio>`, and `posed`, which puts the first puppet on stage before the reel arrives.
- **Music** carries on across reels of the same story, quieter under the voice, and stops when a reel is paused.
- **Back button.** Use `history.replaceState` as reels change, so one press leaves the feed and coming back opens the same reel.
- **A shared link** opens the feed at that telling, with the rest below it.
