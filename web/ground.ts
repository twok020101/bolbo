import { useLayoutEffect } from 'preact/hooks';

export type Ground = 'sky' | 'night' | 'ink';

/**
 * What lies under the whole page. A phone takes it for the strip behind its clock, and shows it past the ends of a
 * scroll. Some take the colour of the page itself, and others only the one named in its head, so both are the same.
 */
export function useGround(ground: Ground): void {
  useLayoutEffect(() => {
    const { documentElement: page, body } = document;
    page.dataset.theme = ground === 'night' ? 'night' : 'light';
    body.dataset.ground = ground;
    const strip = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (strip) strip.content = getComputedStyle(body).backgroundColor;
  }, [ground]);
}
