-- Where the forests of a game stand. Rooms from before there was a choice are in the canyon.
-- Older application versions ignore this column.
ALTER TABLE games ADD COLUMN IF NOT EXISTS environment TEXT NOT NULL DEFAULT 'canyon' CHECK (environment IN ('canyon', 'meadow'));

-- Rollback: ALTER TABLE games DROP COLUMN environment;
