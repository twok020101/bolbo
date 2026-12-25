# The design system

The rules are in [`docs/design.md`](../../docs/design.md). This folder holds what the app uses, and the design it was made from: plain HTML, CSS and JavaScript that opens in a browser with no build step.

**In the app**

| Here | What it is |
| --- | --- |
| `tokens.css` | Colours, sizes, times and type styles, each with what it is for |
| `base.css` | What every screen stands on |
| `parts/` | What the screens are made of. Each part has its shape beside it, such as `tile.tsx` and `tile.css` |
| `brand/`, `fonts/` | The name and icon, and the two typefaces with their licences |

The puppets are in `web/stage/`, behind `mount()`, and their pictures are in `stories/bade-bhai-sahab/pictures/`, each with its shadow. `icon-*` are samples of what a teller might name.

**The design it was made from.** The app doesn't load these. Where they and the app differ, the app is right.

| Here | What it is |
| --- | --- |
| `index.html` | Every colour, type style and part on one page |
| `tap-through/` | The whole loop, working, in Hindi and English. `walk.js` joins the parts, `data.js` holds the words and sample tellings |
| `bundle.css`, `bundle.js` | Every part and the puppet player, as `window.Bolbo`. `bundle.d.ts` lists the calls |
| `components/<Name>/` | The rules for one part, and a page that shows it |

## The reel feed

Watch is a feed: one full-screen reel at a time, swipe for the next. So `watch` and `feed` in `docs/decisions.md` are one screen. [Reels](components/Reels/README.md) has the rules.

- **Only three reels exist at once.** An old one that comes back is built again, so likes and follows are kept outside it, in `web/tellings.ts`.
- **Data.** `GET /api/feed` gives the order and the first 5 tellings. When a reel lands, the telling two ahead is fetched. Unheard next parts from `/api/feed/following` come first. The order is set when Watch opens and stays while the person is there.
- **Next voice.** When a reel lands, the next one's MP3 and its first scene's pictures are fetched, so the voice can start as the reel arrives.
- **Sound on iPhone.** Safari starts sound only from a tap, and a swipe is not a tap ([WebKit](https://webkit.org/blog/6784/new-video-policies-for-ios/)). So the whole feed has one `<audio>`, which starts inside a tap and then only changes its `src`. If the phone still refuses, as after opening a shared link, a puppet waits with the play sign. **[phone]**
- **Music** carries on across reels of the same story, quieter under the voice, and stops when a reel is paused.
- **Back button.** The address follows the reel without a new step in the history, so one press leaves the feed and coming back opens the same reel.
- **A shared link** opens the feed at that telling, with the rest below it.
