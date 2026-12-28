/** The few signs that stand beside a word on the line above an open book. Drawn on 24 by 24, in the colour of the text. */

const SHAPES = {
  books:
    'M4 5.5h5.5A2.5 2.5 0 0 1 12 8v11a2 2 0 0 0-2-2H4zM20 5.5h-5.5A2.5 2.5 0 0 0 12 8v11a2 2 0 0 1 2-2h6z',
  watch: 'M5 4.5h14v15H5zM10.2 9v6l5-3z',
  contents: 'M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4 6.5h.6M4 12h.6M4 17.5h.6',
  translate:
    'M3.5 6h9M8 3.8V6M11 6c-.6 3.8-3.2 6.8-7 8.4M5.6 8.8c1.2 2.4 3.2 4.2 5.6 5.2M12.5 20.2l4-10 4 10M13.9 16.8h5.2',
  letters: 'M2.8 18.5 7.6 6h.8l4.8 12.5M4.4 14.4h7.2M21 11.4v7.1M21 15a3 3.5 0 1 1-6 0 3 3.5 0 0 1 6 0z',
  listen: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.2a8.2 8.2 0 0 1 0 11.6',
  pause: 'M7.5 5h3v14h-3zM13.5 5h3v14h-3z',
  talk: 'M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6',
  ask: 'M4 5h16v11h-8.5L7 20v-4H4zM9.8 9.2a2.2 2.2 0 1 1 3.2 2c-.7.4-1 .7-1 1.4M12 14.2v.1',
  bookmark: 'M6.5 4h11v16.4L12 15.8l-5.5 4.6z',
} as const;

export type IconName = keyof typeof SHAPES;

export const Icon = ({ is, isFull }: { is: IconName; isFull?: boolean }) => (
  <svg class="b-icon" viewBox="0 0 24 24" aria-hidden="true" data-full={isFull}>
    <path d={SHAPES[is]} />
  </svg>
);
