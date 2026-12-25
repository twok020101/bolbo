/**
 * Cuts a text into so many pieces of about the same length, at the ends of paragraphs. A paragraph that is longer than a
 * piece is cut between two sentences. A very short text gives fewer.
 */
export function piecesOf(paragraphs: string[][], count: number): string[] {
  const letters = paragraphs.flat().join('').length;
  const units = paragraphs
    .flatMap((sentences) => (sentences.join('').length > letters / count ? sentences : [sentences.join('')]))
    .map((unit) => unit.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const all = units.join('').length;
  const pieces = new Map<number, string[]>();
  let before = 0;
  for (const unit of units) {
    // It goes where its middle is.
    const piece = Math.floor(((before + unit.length / 2) / all) * count);
    pieces.set(piece, [...(pieces.get(piece) ?? []), unit]);
    before += unit.length;
  }
  return [...pieces.values()].map((piece) => piece.join(' '));
}
