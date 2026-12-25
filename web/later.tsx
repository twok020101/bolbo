import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { NotLoaded } from './design/parts/trouble.tsx';

/** Long enough for the first page to be read, and too short to have finished it. In milliseconds. */
const HEAD_START = 3000;

/**
 * A screen whose code is fetched after the first page is there, so that this page is quick. Whoever opens the
 * screen sooner waits a moment.
 */
export function later<Props extends object>(load: () => Promise<ComponentType<Props>>): ComponentType<Props> {
  let Screen: ComponentType<Props> | undefined;
  const fetchIt = async () => {
    Screen ??= await load();
  };
  // When this fails, opening the screen tries again.
  setTimeout(() => fetchIt().catch(() => undefined), HEAD_START);

  return function Later(props: Props) {
    const [state, setState] = useState<'loading' | 'here' | 'failed'>(Screen ? 'here' : 'loading');
    useEffect(() => {
      if (state === 'loading')
        fetchIt().then(
          () => setState('here'),
          () => setState('failed'),
        );
    }, []);
    if (Screen) return <Screen {...props} />;
    return <section class="b-screen">{state === 'failed' && <NotLoaded />}</section>;
  };
}
