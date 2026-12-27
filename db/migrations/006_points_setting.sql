-- Whether players see everybody's points during the game. Games from before this setting showed them.
ALTER TABLE games ADD COLUMN IF NOT EXISTS show_points BOOLEAN NOT NULL DEFAULT true;

-- Rollback: ALTER TABLE games DROP COLUMN show_points;
