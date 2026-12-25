import type { Pot } from './db/spending.ts';

/** `Env` is made by `cf build` from cloudflare.config.ts. The keys are secrets, set once from the owner's computer. */
export type Bindings = Omit<Env, 'AI'> & {
  AI: 'fake' | 'real';
  SARVAM_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  ADMIN_KEY?: string;
  JUDGE_CODE?: string;
};

export type Person = { id: string; name: string; pot: Pot };

/** What every Hono route is typed with. `me` is null for someone without the cookie. */
export type App = { Bindings: Bindings; Variables: { me: Person | null } };
