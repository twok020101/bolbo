Plays a telling. Puppets walk in on the words that name them.

- `floor` is where captions, the heart and the rods live. Puppets stand on it, never behind a caption.
- One caption line at a time, up to about nine words, split at a comma or a breath. The word being spoken is yellow and underlined.
- The one being talked about sways with the voice. Everyone else holds still.
- The last scene is always the teller's own answer, with the big brother wagging at it.
- Tap or press Space to stop, tap again to go on. A paused video shows a play sign.
- With real sound, pass the `<audio>` element. It is the only clock. In a feed, pass the same element to every stage together with that telling's `src`; whichever stage plays holds it.
- Things placed from the top start below the teller's name: `--tl` is that line, 76 px in a reel.
- `posed: true` puts whoever opens the first scene on stage before the voice starts. Use it for every reel someone swipes to.

```js
const v = Bolbo.stage(el, {
  words: [{ w: 'कहाँ', s: 4.1, e: 4.4 }],   // from speech to text, in seconds
  lines: [[0, 6], [7, 12]],                  // first and last word of each sentence
  scenes: [{ line: 0, actors: [{ id: 'boy', img: 'boy-run', x: 22, y: 20, h: 52,
    enter: 'left', voice: 1, acts: [{ act: 'hop', on: ['मैदान', 'field'], by: 1.6 }] }] }],
  end: 32.9
}, { lamp: 'monsoon', audio, level: t => loudness[Math.round(t * 20)], label, onEnd, onBlocked });
v.ready.then(v.play);
```
`x`, `h` and `top` are percent of the stage; `y` is 18 to 20 for feet on the floor. `on` lists the words that trigger a move, `by` is the fallback in seconds after the scene starts.
