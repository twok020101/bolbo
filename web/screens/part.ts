import { useEffect, useState } from 'preact/hooks';
import type { Part, Stage } from '../../shared/story.ts';
import { loadStage } from '../stage/files.ts';
import { loadPart } from '../stories.ts';

/** The words and pictures of a part. Undefined until they are here. */
export function usePart(story: string, part: number) {
  const [loaded, setLoaded] = useState<{ text: Part; art: Stage['art'] }>();
  useEffect(() => {
    let left = false;
    setLoaded(undefined);
    Promise.all([loadPart(story, part), loadStage(story, part)]).then(
      ([text, { art }]) => text && !left && setLoaded({ text, art }),
      () => undefined, // The video is whole without them.
    );
    return () => {
      left = true;
    };
  }, [story, part]);
  return loaded;
}
