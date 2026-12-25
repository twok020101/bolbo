Tellings you swipe through, one full screen at a time. The most-liked comes first.

- **One reel, top to bottom:** who is telling and Follow, the puppets on that teller's lamp, the caption, the heart, and the top edge of the page it was told from. Nothing else lies on the video.
- **Swipe** with a thumb, scroll, drag with a mouse, or press the down arrow. One push is one reel, however hard it was. Going back up starts that telling again.
- **It never arrives empty.** The first puppet already stands on stage when the reel comes in, and the voice starts as soon as the reel is more than half in view.
- **Your swipe swings the puppets.** They are on rods, so they lag, swing past and stand still. It lasts under a second and only follows your hand.
- **The first time, the next reel looks in** from below, 2.6 seconds after opening. That is the only swipe hint. Once you have swiped, it never comes back.
- **At the end nothing moves on by itself.** The page rises with the story's last line. फिर क्या हुआ? is the pink button; अगला वीडियो is a text link under it.
- **The feed ends.** After the last telling the big brother turns to you, and the button opens the book.
- **Order:** the next part from someone you follow, then most hearts first. The order is set when Watch opens and stays put while you are in it.
- Two neighbours never share a lamp, so you can see that the teller changed.
- With reduced motion on, reels change with a 150 ms fade, and the swing and the hint are gone.

```js
const feed = Bolbo.reels(el, tellings.length + 1, {
  label: 'Tellings', at: 0, nudge: 2600,
  fill(i, slot, first) {                      // called for the reel on screen and its two neighbours
    const v = Bolbo.stage(box, tellings[i], { lamp, audio: shared, src: url[i], posed: !first });
    return { play: v.play, pause: v.pause, reset: () => v.seek(0), get playing() { return v.playing; } };
  },
  onAt(i, was) {}                             // a new reel is on screen
});
feed.go(1); feed.at; feed.destroy();
```
Use one `<audio>` element for the whole feed and pass each telling's file as `src`. A phone that allowed sound for the first reel then usually allows the next. If it doesn't, the reel shows its play sign. [`tap-through/walk.js`](../../tap-through/walk.js) shows a whole reel put together.
