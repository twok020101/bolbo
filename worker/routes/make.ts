import { Hono } from 'hono';
import type { App } from '../env.ts';

export const make = new Hono<App>();
