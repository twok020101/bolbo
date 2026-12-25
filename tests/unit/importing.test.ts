import { describe, expect, it } from 'vitest';
import { add, cut, newLine, tidy, whole } from '../../web/book/line.ts';
import { calm, isAboutTheBook, isPart, nameIn, numberIn } from '../../web/book/titles.ts';

// The whole importer needs a browser, so it is tested in tests/e2e/books.spec.ts.

describe('the name of a chapter', () => {
  it.each([
    ['CHAPTER I. Down the Rabbit-Hole', 'Down the Rabbit-Hole'],
    ['Chapter Twenty-One: The Boy', 'The Boy'],
    ['IV. Time Travelling', 'Time Travelling'],
    ['12 - The Sea', 'The Sea'],
    ['अध्याय ३: नमक', 'नमक'],
    ['CXXXV.', ''],
    ['Chapter 5', ''],
    ['I Am Born', 'I Am Born'],
    ['Civil War', 'Civil War'],
    ['1984', '1984'],
    ['Chapter and Verse', 'Chapter and Verse'],
  ])('in %j is %j', (title, name) => {
    expect(nameIn(title)).toBe(name);
  });

  it('is not shouted', () => {
    expect(calm('THE MAN WITH THE TWISTED LIP')).toBe('The Man with the Twisted Lip');
    expect(calm('THE ENGINEER’S RED-HEADED THUMB')).toBe('The Engineer’s Red-Headed Thumb');
    expect(calm('PART IV')).toBe('Part IV');
    expect(calm('Alice in the USA')).toBe('Alice in the USA');
  });
});

it('tells a part from a chapter', () => {
  expect(['PART I', 'Book Two: The Return', 'Volume the First', 'पहला भाग', 'भाग २'].every(isPart)).toBe(
    true,
  );
  expect(['Parting', 'Book of Tea', 'The Second Part of the Day', 'भाग गया वह आदमी'].some(isPart)).toBe(
    false,
  );
});

it('knows the pages that are not the book', () => {
  const pages = [
    'Contents.',
    'Table of Contents',
    'Copyright Page',
    'About',
    'About the Author',
    'Transcriber’s Notes',
  ];
  expect([...pages, 'THE FULL PROJECT GUTENBERG™ LICENSE', 'विषय-सूची'].every(isAboutTheBook)).toBe(true);
  expect(['About Nothing', 'Contentment', 'The Index Finger', 'A Cover Story'].some(isAboutTheBook)).toBe(
    false,
  );
});

it('reads a number that stands alone', () => {
  expect(['( २ )', 'II.', '3', '[14]', 'XL'].map(numberIn)).toEqual([2, 2, 3, 14, 40]);
  expect(['1984', '2 men', 'PART I', ''].map(numberIn)).toEqual([undefined, undefined, undefined, undefined]);
});

describe('a line of text', () => {
  const written = (...bits: string[]) => {
    const line = newLine();
    for (const bit of bits) add(line, bit);
    return line.t;
  };

  it('has one space where the file has many', () => {
    expect(written(' One\n   two ', '  three\u00a0four')).toBe('One two three four');
    expect(written('so\u00adme\u200bthing')).toBe('something');
    expect(written('Wait--what . . . no')).toBe('Wait—what … no');
  });

  it('loses the slips of a Hindi typist, and nothing else', () => {
    expect(written('बूॅद, करूंँ, गाङियाँ, दर्द़नाक')).toBe('बूँद, करूँ, गाड़ियाँ, दर्दनाक');
    expect(written('वह गया | वह आया।फिर हँसा !')).toBe('वह गया। वह आया। फिर हँसा!');
    const right = 'डॉक्टर ज़रा वाङ्मय पढ़ें, फिर क्‍या ऑफ़िस';
    expect(written(right)).toBe(right.normalize('NFC'));
  });

  it('has nothing in it that can’t be seen', () => {
    expect(written('a\u0000 \u0007b', '\u001bc\u007f\td')).toBe('a bc d');
    expect(tidy('it\x92s \x93late\x94\x85')).toBe('it’s “late”…');
  });

  it('is NFC, even when a letter and its sign were in two tags', () => {
    const line = newLine();
    add(line, 'the cafe');
    add(line, '\u0301', { italic: true });
    add(line, 's ');
    add(line, 'ne\u0301', { italic: true });
    add(line, 'e', { target: 'a' });
    add(line, '\u0301 today');
    expect(whole(line)).toEqual({
      t: 'the cafés néé today',
      em: [[10, 12]],
      links: [{ from: 12, to: 13, target: 'a' }],
    });
    const right = { t: 'fine', em: [[0, 2] as [number, number]], links: [] };
    expect(whole(right)).toEqual(right);
  });

  it('is quick, however many italics it has', () => {
    const line = newLine();
    for (let i = 0; i < 20_000; i++) add(line, 'word', { italic: i % 2 === 0 });
    add(line, '\u0301');
    const start = performance.now();
    expect(whole(line).em).toHaveLength(10_000);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it('keeps italics in place when a mark is taken out', () => {
    const line = newLine();
    add(line, 'She read');
    add(line, '[1]');
    add(line, ' it ');
    add(line, 'twice', { italic: true });
    expect(cut(line, 8, 11)).toMatchObject({ t: 'She read it twice', em: [[12, 17]] });
  });
});
