import { useLang } from '../../session.ts';
import { words } from '../../words.ts';
import { Icon } from './icons.tsx';
import './listen.css';

type Props = {
  /** A voice reads, or gets ready to. */
  isOn: boolean;
  isBusy: boolean;
  /** Undefined while nobody listens. */
  pace?: number;
  /** Whose voice it is, in the story. */
  who?: string;
  onStart: () => void;
  onPause: () => void;
  onPace: () => void;
};

/** Below the page: a voice reads it aloud. */
export function ListenButton({ isOn, isBusy, pace, who, onStart, onPause, onPace }: Props) {
  const { read } = words[useLang()];
  return (
    <div class="b-listen" data-on={isOn}>
      <button type="button" aria-busy={isBusy} onClick={isOn ? onPause : onStart}>
        <Icon is={isOn ? 'pause' : 'listen'} isFull />
        {isOn ? read.pause : read.listen}
      </button>
      {pace && (
        <button type="button" class="pace" aria-label={read.pace(pace)} onClick={onPace}>
          {pace}×
        </button>
      )}
      {who && <span class="who">{who}</span>}
    </div>
  );
}
