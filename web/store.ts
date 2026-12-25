import { useEffect, useState } from 'preact/hooks';

/** One value that several screens share. */
export function newStore<T>(value: T) {
  const listeners = new Set<(value: T) => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      for (const listener of listeners) listener(next);
    },
    use(): T {
      const [seen, setSeen] = useState<T>(() => value);
      useEffect(() => {
        const listener = (next: T) => setSeen(() => next);
        listener(value); // it may have changed between the first drawing and now
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      }, []);
      return seen;
    },
  };
}
