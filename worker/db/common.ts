import type { Audience, Review } from '../../shared/api.ts';

/**
 * What the queries share. Every query of the server lives in this folder.
 * The ones in capitals are explained in docs/contracts.md and must not be reworded.
 */

export type TellingRow = {
  id: string;
  person_id: string;
  reply_to: string | null;
  space_id: string;
  story: string;
  part: number;
  /** Which version of the words in shared/consent.ts its teller agreed to. */
  consent: number;
  /** The same for a voice like theirs. 0 when they haven't allowed it. */
  likeness: number;
  audience: Audience;
  review: Review;
  /** 1 when anyone may see it. */
  public: number;
  ms: number | null;
  shared_at: number | null;
};

/** May ?1 see telling t? (?1 is '' without a cookie.) */
export const SEE = `(t.person_id=?1 OR t.public=1 OR (t.audience='family' AND t.review<>'removed'
  AND (t.space_id=?1 OR EXISTS (SELECT 1 FROM members m WHERE m.teller_id=t.space_id AND m.person_id=?1))
  AND (t.reply_to IS NULL OR EXISTS (SELECT 1 FROM tellings p WHERE p.id=t.reply_to AND p.audience<>'me' AND p.review<>'removed'))))`;

/** Days start at midnight in India. */
export const today = (now = Date.now()) => new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);

export const startOfToday = () => Date.parse(`${today()}T00:00:00+05:30`);

export const ids = async (query: D1PreparedStatement) =>
  (await query.all<{ id: string }>()).results.map((row) => row.id);

/** SQLite has no lists, so a list of ids goes in as JSON. */
export const ID_LIST = 'SELECT value FROM json_each(?1)';
