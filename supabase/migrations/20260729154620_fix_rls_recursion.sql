/*
# Fix Infinite Recursion in RLS Policies

## Problem
The orders table has a SELECT policy `orders_select_assigned_worker` that queries
`order_assignments`, and `order_assignments` has SELECT policies that query `orders`
back. This creates infinite recursion — every order-related query fails silently,
causing dashboard zeros, empty worker profiles, and save failures.

## Fix
1. Add `owner_id` column to `order_assignments` (copied from the order's owner).
2. Rewrite all `order_assignments` policies to use `owner_id = auth.uid()` directly,
   removing ALL cross-references to the `orders` table.
3. The `orders` worker-SELECT policy still references `order_assignments`, but since
   `order_assignments` policies no longer reference `orders` back, the recursion is broken.
4. Backfill existing rows with owner_id from their parent orders.
5. Add a trigger to auto-populate owner_id on new assignments.

## Tables modified
- `order_assignments` — added `owner_id uuid NOT NULL DEFAULT auth.uid()`

## Security
- Owner: full CRUD via `owner_id = auth.uid()` (no cross-table lookups).
- Worker: SELECT own assignments via `auth_user_id = auth.uid()`; UPDATE own assignment status.
- Orders worker-SELECT still works (references order_assignments which no longer loops back).
*/

-- Step 1: Add owner_id column to order_assignments
ALTER TABLE order_assignments ADD COLUMN IF NOT EXISTS owner_id uuid;

-- Step 2: Backfill from parent orders
UPDATE order_assignments a
SET owner_id = o.owner_id
FROM orders o
WHERE a.order_id = o.id AND a.owner_id IS NULL;

-- Step 3: Make NOT NULL with default
ALTER TABLE order_assignments ALTER COLUMN owner_id SET DEFAULT auth.uid();
ALTER TABLE order_assignments ALTER COLUMN owner_id SET NOT NULL;

-- Step 4: Add index
CREATE INDEX IF NOT EXISTS idx_assignments_owner ON order_assignments(owner_id);

-- Step 5: Drop ALL existing order_assignments policies
DROP POLICY IF EXISTS "assignments_select_owner" ON order_assignments;
DROP POLICY IF EXISTS "assignments_select_worker" ON order_assignments;
DROP POLICY IF EXISTS "assignments_insert_owner" ON order_assignments;
DROP POLICY IF EXISTS "assignments_update_owner" ON order_assignments;
DROP POLICY IF EXISTS "assignments_update_worker" ON order_assignments;
DROP POLICY IF EXISTS "assignments_delete_owner" ON order_assignments;

-- Step 6: Recreate policies WITHOUT cross-referencing orders
-- Owner SELECT: direct owner_id check (no recursion)
CREATE POLICY "assignments_select_owner" ON order_assignments FOR SELECT
  TO authenticated USING (auth.uid() = owner_id);

-- Worker SELECT: via worker's auth_user_id (no recursion)
CREATE POLICY "assignments_select_worker" ON order_assignments FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM workers w WHERE w.id = order_assignments.worker_id AND w.auth_user_id = auth.uid())
  );

-- Owner INSERT
CREATE POLICY "assignments_insert_owner" ON order_assignments FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = owner_id);

-- Owner UPDATE
CREATE POLICY "assignments_update_owner" ON order_assignments FOR UPDATE
  TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

-- Worker UPDATE (accept/start/complete/upload photo/remarks)
CREATE POLICY "assignments_update_worker" ON order_assignments FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM workers w WHERE w.id = order_assignments.worker_id AND w.auth_user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM workers w WHERE w.id = order_assignments.worker_id AND w.auth_user_id = auth.uid()));

-- Owner DELETE
CREATE POLICY "assignments_delete_owner" ON order_assignments FOR DELETE
  TO authenticated USING (auth.uid() = owner_id);

-- Step 7: Trigger to auto-populate owner_id on insert
CREATE OR REPLACE FUNCTION set_assignment_owner_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF NEW.owner_id IS NULL THEN
    SELECT owner_id INTO NEW.owner_id FROM orders WHERE id = NEW.order_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_assignment_owner ON order_assignments;
CREATE TRIGGER trg_set_assignment_owner
  BEFORE INSERT ON order_assignments
  FOR EACH ROW
  EXECUTE FUNCTION set_assignment_owner_id();
