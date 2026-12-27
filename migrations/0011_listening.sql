-- One long chapter read aloud costs up to Rs 90, and a day had Rs 80 for all who listen.
UPDATE pots SET day_cap=max(day_cap, 15000), total_cap=max(total_cap, 40000) WHERE id='sarvam:reading' AND total_cap>0;
