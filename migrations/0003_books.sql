-- Paid steps of a book, such as one piece of a page in another language. Each is paid for once, for everyone who reads it.
CREATE TABLE book_jobs (
  book_id TEXT NOT NULL,                               -- the books on the shelf are files, so there is no table to refer to
  step TEXT NOT NULL, lease INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 1, done INTEGER NOT NULL DEFAULT 0,
  day TEXT NOT NULL,                                   -- of the tries: they start again each day
  PRIMARY KEY (book_id, step)
) STRICT, WITHOUT ROWID;

-- Rs 20 a day and Rs 100 in all. Stopped from the start if the owner has stopped all spending.
INSERT INTO pots (id, enabled, day_cap, total_cap)
  SELECT 'sarvam:translation', max(enabled), 2000, 10000 FROM pots;

-- That money, and what uploads will need, comes from public tellings: Rs 350 instead of Rs 500. An owner who raised the
-- limit keeps the extra, and one who lowered it further keeps that. A pot that has already used more than this is just
-- empty: it refuses until the owner raises it.
UPDATE pots SET total_cap=min(total_cap, max(35000, total_cap-15000)) WHERE id='sarvam:public';
