-- Reading the books of the shelf aloud: Rs 80 a day and Rs 250 in all, at Rs 2 for 1,000 letters. Each sentence is paid
-- for once and kept for everyone.
INSERT INTO pots (id, enabled, day_cap, total_cap)
  SELECT 'sarvam:reading', max(enabled), 8000, 25000 FROM pots;
-- A day's money for voices in other languages was used up by noon, and then everyone hears a video as it was told.
UPDATE pots SET day_cap=max(day_cap, 20000), total_cap=max(total_cap, 45000) WHERE id='sarvam:voices' AND total_cap>0;
