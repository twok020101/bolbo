import './paper.css';

type ChoiceProps = {
  label: string;
  options: { id: string; name: string }[];
  value: string;
  off: boolean;
  onChoose: (id: string) => void;
};

/** One of many. The phone's own list opens for it. */
export const Choice = ({ label, options, value, off, onChoose }: ChoiceProps) => (
  <label class="b-choice">
    {label}
    <select value={value} disabled={off} onChange={({ currentTarget }) => onChoose(currentTarget.value)}>
      {options.map(({ id, name }) => (
        <option key={id} value={id} lang={id}>
          {name}
        </option>
      ))}
    </select>
  </label>
);

type Photo = {
  url: string;
  name: string;
  /** For a screen reader. */
  remove: string;
  onRemove?: () => void;
};

/** The pages in the order they will be read. `now` is the one that is being read. */
export const Photos = ({ photos, now }: { photos: Photo[]; now?: number }) =>
  photos.length > 0 ? (
    <ol class="b-photos">
      {photos.map(({ url, name, remove, onRemove }, i) => (
        <li key={url} data-now={i === now}>
          <img src={url} alt={name} />
          <button type="button" class="b-text" onClick={onRemove} aria-label={remove} disabled={!onRemove}>
            {i + 1} ✕
          </button>
        </li>
      ))}
    </ol>
  ) : null;
