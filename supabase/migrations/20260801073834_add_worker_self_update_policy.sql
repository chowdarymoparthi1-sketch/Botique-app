/*
# Allow workers to update their own row

1. Security Changes
- Adds UPDATE policy on `workers` so a worker (identified by `auth_user_id = auth.uid()`)
  can update their own profile row.
- The existing owner-scoped UPDATE policy remains unchanged.
- This is required so workers can enter their bank details (holder name, bank name,
  account number, IFSC, UPI ID) from their Profile screen.
2. Important Notes
- Non-destructive: uses DROP IF EXISTS before CREATE.
- Owner update access is preserved by the existing `workers_update_own` policy.
- Workers can only update rows where they are the linked auth user.
*/

DROP POLICY IF EXISTS "workers_update_self" ON workers;
CREATE POLICY "workers_update_self" ON workers FOR UPDATE
  TO authenticated
  USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid());
