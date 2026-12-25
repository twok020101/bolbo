import { describe, expect, it } from 'vitest';
import { sentenceStarts } from '../../shared/sentences.ts';

const cut = (text: string, lang: string) => {
  const starts = sentenceStarts(text, lang);
  return starts.map((from, i) => text.slice(from, starts[i + 1]).trimEnd());
};

describe('sentenceStarts', () => {
  it.each([
    [['“Oh!” she said.', '“Go!”', 'He went.']],
    [['"Stop!" he cried.', '"No," she said.']],
    [['He met Mr. Holmes and J. H. Watson at No. 5 today.', 'No.', 'He left.']],
    [['She is taller than I.', 'You know it.', '’Tis true.']],
    [['He came at 5 p.m. on Monday.', 'It was 3.45 by my watch.']],
    [['“Yes.”—“No.”', 'They went on.']],
    [['डॉ. राय आए।', 'वह बोले-“मैं नहीं आता।”', 'फिर चले गये।', 'क्या?', 'हाँ!']],
  ])('cuts %j', (sentences) => {
    expect(cut(sentences.join(' '), /[\u0900-\u097f]/.test(sentences[0] ?? '') ? 'hi' : 'en')).toEqual(
      sentences,
    );
  });

  it('keeps the empty line between two verses with the line before it', () => {
    expect(sentenceStarts('The road is long,\nThe sea is wide.\n\nI am going.', 'en')).toEqual([0, 18, 36]);
  });

  it('starts at 0, even when there is nothing', () => {
    expect(sentenceStarts('', 'en')).toEqual([0]);
  });
});
