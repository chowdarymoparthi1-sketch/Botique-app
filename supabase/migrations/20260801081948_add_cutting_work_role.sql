/*
# Add 'cutting' as a valid work_role for order_assignments

1. Modified Tables
- `order_assignments` — relaxes the `work_role` CHECK constraint to allow
  'cutting' in addition to 'stitching' and 'maggam'.
  This enables assigning a separate Cutting worker for Stitching orders.
2. Important Notes
- Non-destructive: drops only the named CHECK constraint and recreates it
  with the expanded value list. Existing rows (all 'stitching' or 'maggam')
  remain valid under the new constraint.
- Backward compatible: all existing assignment logic continues to work
  unchanged. The new 'cutting' value is only used when the owner chooses
  to assign a dedicated cutting worker.
*/

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'order_assignments_work_role_check'
      AND conrelid = 'order_assignments'::regclass
  ) THEN
    ALTER TABLE order_assignments DROP CONSTRAINT order_assignments_work_role_check;
  END IF;
END $$;

ALTER TABLE order_assignments
  ADD CONSTRAINT order_assignments_work_role_check
  CHECK (work_role IN ('stitching','maggam','cutting'));
