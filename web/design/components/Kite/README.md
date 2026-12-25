Proof that Bolbo is listening, without a meter, a timer or a transcript.

- **String = voice.** Tight while you speak, slack in a pause. Feed it a level from 0 to 1 every frame.
- **Height = time.** It counts speech only, up to `max` seconds. It never comes down.
- **Thicker string = nearly full**, for the last sixth. The line under the heading changes to बात पूरी कर लीजिए.
- After four quiet seconds one object from the story appears beside the string, once. It leaves when the voice returns.
- Pass real speech detection as `talk`, or a fan counts as a voice.

```js
const f = Bolbo.flight(screen, { max: 45, level: () => meter.level, talk: () => vad.speaking, onFull: finish });
f.start(); f.stop(); f.destroy();
```
The fold itself is `Bolbo.kite(false).fold()`, and `.fold(true)` opens it again.
