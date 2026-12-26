-- The version of the words in shared/consent.ts with which its teller let it speak other languages in a voice like
-- theirs. 0 means no.
ALTER TABLE tellings ADD COLUMN likeness INTEGER NOT NULL DEFAULT 0;

-- Those voices have a pot of their own, so that they can't use up what the captions need. The public one gives it.
INSERT INTO pots (id, enabled, day_cap, total_cap)
  SELECT 'sarvam:voices', max(enabled), 2000, 5000 FROM pots;
UPDATE pots SET total_cap=min(total_cap, max(30000, total_cap-5000)) WHERE id='sarvam:public';
