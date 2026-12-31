-- A game starts by itself once everybody in its room is ready. Bots always are, whatever this says.
ALTER TABLE game_players ADD COLUMN IF NOT EXISTS is_ready BOOLEAN NOT NULL DEFAULT false;

-- The room in which the same players go on after a game. There is one for all of them, unless it was closed again.
-- Older application versions ignore both columns.
ALTER TABLE games ADD COLUMN IF NOT EXISTS rematch_of UUID REFERENCES games(id);
CREATE UNIQUE INDEX IF NOT EXISTS games_rematch_idx ON games (rematch_of) WHERE status <> 'abandoned';

-- Rollback: DROP INDEX games_rematch_idx;
--           ALTER TABLE games DROP COLUMN rematch_of;
--           ALTER TABLE game_players DROP COLUMN is_ready;
