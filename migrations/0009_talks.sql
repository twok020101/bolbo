-- Talking with someone from a book has a pot of its own, like translations and voices: Rs 150 a day, Rs 400 in all.
INSERT INTO pots (id, enabled, day_cap, total_cap)
  SELECT 'sarvam:talks', max(enabled), 15000, 40000 FROM pots;
