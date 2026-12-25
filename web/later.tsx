import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { NotLoaded } from './design/parts/notice.tsx';

/** A screen whose code is fetched when it is first opened, so that the first page is quick. */
export function later<Props extends object>(load: () => Promise<ComponentType<Props>>): ComponentType<Props> {
  let Screen: ComponentType<Props> | undefined;
  return function Later(props: Props) {
    const [state, setState] = useState<'loading' | 'here' | 'failed'>('loading');
    useEffect(() => {
      if (Screen) return;
      load().then(
        (loaded) => {
          Screen = loaded;
          setState('here');
        },
        () => setState('failed'),
      );
    }, []);
    if (Screen) return <Screen {...props} />;
    return <section class="b-screen">{state === 'failed' && <NotLoaded />}</section>;
  };
}
