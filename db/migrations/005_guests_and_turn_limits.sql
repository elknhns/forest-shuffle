-- A guest is a user without an email address and password. Registering later fills them in,
-- so a guest keeps their rooms. Older application versions never see such a row by email.
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_credentials_check;
ALTER TABLE users ADD CONSTRAINT users_credentials_check CHECK ((email IS NULL) = (password_hash IS NULL));

-- Seconds per turn; NULL means that players take as long as they like.
ALTER TABLE games ADD COLUMN IF NOT EXISTS turn_seconds INTEGER CHECK (turn_seconds > 0);
ALTER TABLE games ADD COLUMN IF NOT EXISTS turn_ends_at TIMESTAMPTZ;

-- Rollback: ALTER TABLE games DROP COLUMN turn_ends_at, DROP COLUMN turn_seconds;
--           ALTER TABLE users DROP CONSTRAINT users_credentials_check;
--           Guests must be removed or given credentials before the columns can be NOT NULL again.
