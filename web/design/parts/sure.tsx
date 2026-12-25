import { Button, Pair } from './buttons.tsx';
import { Notice } from './notice.tsx';

type Props = {
  what: string;
  /** What goes, and what stays. */
  now?: string;
  yes: string;
  no: string;
  /** Shown instead of the buttons while it happens. */
  wait?: string | false;
  onYes: () => void;
  onNo: () => void;
};

/** Asked once before something that can't be undone. Takes the place of the content. */
export const Sure = ({ what, now, yes, no, wait, onYes, onNo }: Props) => (
  <Notice what={what} now={now}>
    {wait ? (
      <p role="status">{wait}</p>
    ) : (
      <Pair>
        <Button onClick={onYes}>{yes}</Button>
        <Button onClick={onNo}>{no}</Button>
      </Pair>
    )}
  </Notice>
);
