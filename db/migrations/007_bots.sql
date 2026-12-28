-- A bot sits at the table as a guest whom nobody can sign in as. The server plays for it.
-- Older application versions ignore this column and never make a bot.
ALTER TABLE game_players ADD COLUMN IF NOT EXISTS is_bot BOOLEAN NOT NULL DEFAULT false;

-- Rollback: ALTER TABLE game_players DROP COLUMN is_bot;
--           Games with bots then wait for them forever.
