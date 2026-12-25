/** Where someone is in a text: the block that has reached the top edge, and how much of it is past it, 0 to 1. */
export type Place = { block: number; past: number };

/** The blocks are the children of `page`, which are the same in both languages. */
export function placeIn(scroller: Element, page: Element): Place {
  const edge = scroller.getBoundingClientRect().top + 1;
  const boxes = [...page.children].map((block) => block.getBoundingClientRect());
  const block = Math.max(
    0,
    boxes.findLastIndex(({ top }) => top <= edge),
  );
  const box = boxes[block];
  return { block, past: box ? Math.max(0, edge - 1 - box.top) / box.height : 0 };
}

export function goToPlace(scroller: Element, page: Element, { block, past }: Place): void {
  const box = page.children[block]?.getBoundingClientRect();
  if (box) scroller.scrollTop += box.top + past * box.height - scroller.getBoundingClientRect().top;
}
