import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { validator } from 'hono/validator';
import type { z } from 'zod';
import type { Refusal } from '../shared/api.ts';
import type { Person } from './env.ts';

const STATUS = { bad: 400, gone: 404, day: 429, full: 429, busy: 409, failed: 502 } as const;

export const refuse = (c: Context, why: Refusal) => c.json({ error: why }, STATUS[why]);

/** Reads the body as JSON of this shape. Anything else is refused. */
export const json = <T extends z.ZodType>(shape: T) =>
  validator('json', (value, c) => {
    const read = shape.safeParse(value);
    return read.success ? read.data : refuse(c, 'bad');
  });

/** For routes that need the cookie. After it, `c.var.me` is never null. */
export const known = createMiddleware<{ Variables: { me: Person } }>(async (c, next) =>
  c.var.me ? next() : refuse(c, 'gone'),
);
