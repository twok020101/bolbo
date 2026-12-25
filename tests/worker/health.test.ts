import { expect, it } from 'vitest';
import { Browser } from './helpers.ts';

it('answers', async () => {
  const health = await new Browser().read('/api/health');
  expect(health).toEqual({ ok: true, ai: 'fake', version: expect.any(String) });
});
