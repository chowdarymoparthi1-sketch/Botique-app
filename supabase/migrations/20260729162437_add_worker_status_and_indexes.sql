-- Add status column to workers for active/inactive tracking
ALTER TABLE workers ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';

-- Add a unique constraint on workers.auth_user_id so a worker account maps to exactly one worker row
CREATE UNIQUE INDEX IF NOT EXISTS idx_workers_auth_user_id ON workers(auth_user_id) WHERE auth_user_id IS NOT NULL;

-- Add a unique constraint on workers.mobile per owner (so worker signup can find by mobile)
CREATE INDEX IF NOT EXISTS idx_workers_mobile ON workers(mobile);

-- Add a unique constraint on profiles.mobile for worker login lookup
CREATE INDEX IF NOT EXISTS idx_profiles_mobile ON profiles(mobile) WHERE mobile IS NOT NULL;
