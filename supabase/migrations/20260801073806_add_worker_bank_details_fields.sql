/*
# Add bank holder name and bank name to workers

1. Modified Tables
- `workers` — adds two new nullable text columns:
  - `bank_holder_name` (text, default '') — the bank account holder's name
  - `bank_name` (text, default '') — the bank name
- These complement the existing `bank_account`, `ifsc`, and `upi_id` columns.
- No security changes needed — the existing RLS policies on `workers` already cover UPDATE.
2. Important Notes
- Non-destructive: uses `IF NOT EXISTS` conditional adds.
- Existing rows get '' defaults, so no data is lost.
- The worker can now enter bank holder name and bank name from their profile,
  and the owner can view all bank details from the worker profile page.
*/

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'workers' AND column_name = 'bank_holder_name') THEN
    ALTER TABLE workers ADD COLUMN bank_holder_name text DEFAULT '';
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'workers' AND column_name = 'bank_name') THEN
    ALTER TABLE workers ADD COLUMN bank_name text DEFAULT '';
  END IF;
END $$;
