# Third-party work in this repo

| What | Where | Licence |
| --- | --- | --- |
| [Anek Devanagari](https://github.com/EkType/Anek), © 2021 The Anek Project Authors | `web/design/fonts/` | [SIL Open Font License 1.1](web/design/fonts/AnekDevanagari-OFL.txt) |
| [Tiro Devanagari Hindi](https://github.com/TiroTypeworks/Indigo), © 2020 The Indigo Project Authors | `web/design/fonts/` | [SIL Open Font License 1.1](web/design/fonts/TiroDevanagariHindi-OFL.txt) |
| [simple-rnnoise-wasm](https://github.com/JSmith01/simple-rnnoise-wasm) and [RNNoise](https://github.com/xiph/rnnoise), which it contains | Installed from npm, used in `web/audio/noise.ts` | MIT, BSD 3-Clause |
| [wasm-media-encoders](https://github.com/arseneyr/wasm-media-encoders) and [LAME](https://lame.sourceforge.io), which it contains | Installed from npm, used unchanged in `web/audio/mp3.ts` | MIT, LGPL |

The font files are cut down to the letters Bolbo needs.

## Books

The writers died long ago, and their works are in the public domain in India. Each book in the app links to the page it comes from.

| Book | Text from |
| --- | --- |
| Alice's Adventures in Wonderland, The Adventures of Sherlock Holmes, The Time Machine, The Jungle Book, Indian Fairy Tales, The Hungry Stones and Other Stories | [Project Gutenberg](https://www.gutenberg.org), without its name and notes, as [its licence](https://www.gutenberg.org/policy/license.html) asks of changed copies. Of the last two we took some of the tales |
| Bade Bhai Sahab, Shatranj ke Khiladi, Do Bailon ki Katha, Poos ki Raat and Nasha, the whole stories | [Hindi Wikisource](https://hi.wikisource.org), which offers its pages under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). We corrected 381 misprints: `scripts/misprints.ts` lists them |
| Bade Bhai Sahab and Kabuliwala, retold | Written for Bolbo, under this repo's licence |
