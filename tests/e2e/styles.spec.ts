import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const FOLDER = 'web/design/parts/';

// Most stylesheets come only with their screen, so two that share a name spoil each other a few seconds later.
test('every part has a name of its own', () => {
  const homes = new Map<string, Set<string>>();
  for (const file of readdirSync(FOLDER).filter((name) => name.endsWith('.css')))
    for (const [, name = ''] of readFileSync(FOLDER + file, 'utf8').matchAll(/^(\.b-[\w-]+) \{/gm))
      homes.set(name, (homes.get(name) ?? new Set()).add(file));
  expect(homes.size).toBeGreaterThan(50);
  expect([...homes].filter(([, files]) => files.size > 1).map(([name, files]) => [name, ...files])).toEqual(
    [],
  );
});
