/**
 * The quotation marks of a printed book. 105B answers with straight ones, whatever the writer used. Each is judged by
 * what stands around it, as a sentence may hold only one of a pair.
 */
export const withQuotes = (text: string): string =>
  text.replace(/["']/g, (mark, at: number) => {
    const [before = '', after = ''] = [text[at - 1], text[at + 1]];
    const isWord = /[\p{L}\p{M}\p{N}]/u.test(after);
    // Some write no space after a comma: बोली,"हाँ
    const opens = /^$|[\s([{“‘"'–—-]/.test(before) ? /\S/.test(after) : /[,:;]/.test(before) && isWord;
    if (mark === '"') return opens ? '“' : '”';
    return opens ? '‘' : '’';
  });
