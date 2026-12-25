import { exports } from 'cloudflare:workers';
import { expect, it } from 'vitest';

it('answers', async () => {
  const reply = await exports.default.fetch(new Request('https://bolbo.test/api/health'));
  expect(await reply.json()).toEqual({ ok: true, ai: 'fake' });
});
