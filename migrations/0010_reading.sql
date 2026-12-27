-- Reading the books of the shelf aloud: Rs 80 a day and Rs 250 in all, at Rs 2 for 1,000 letters. Each sentence is paid
-- for once and kept for everyone.
INSERT INTO pots (id, enabled, day_cap, total_cap)
  SELECT 'sarvam:reading', max(enabled), 8000, 25000 FROM pots;
