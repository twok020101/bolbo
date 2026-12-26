The page's coloured back, folded over its edge. It is the one thing to do next.

- Use one per screen, full width on a phone and 360 px on a laptop, at the end of a page (`Bolbo.flap(label)`) or under a video (`{down: true}`).
- Label it with what the person wants, in up to four words: अब आप सुनाइए, फिर क्या हुआ?, भाग 2 पढ़िए.
- It folds in once, when it first comes into view (`arrive`, `t-enter`). It presses flat under the finger. It never pulses.
- Don't put it beside a second filled button, inside a video, or on the choice of who sees a video.

```js
page.append(Bolbo.flap('अब आप सुनाइए', { go: tell }));
```
