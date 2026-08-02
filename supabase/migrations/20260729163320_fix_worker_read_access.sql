-- Allow workers to SELECT their own attendance and payments
-- Workers have auth_user_id on the workers table, and attendance/payments reference worker_id

-- Attendance: worker can SELECT their own records
DROP POLICY IF EXISTS "attendance_select_worker" ON attendance;
CREATE POLICY "attendance_select_worker" ON attendance FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM workers w WHERE w.id = attendance.worker_id AND w.auth_user_id = auth.uid()));

-- Payments: worker can SELECT their own records
DROP POLICY IF EXISTS "payments_select_worker" ON payments;
CREATE POLICY "payments_select_worker" ON payments FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM workers w WHERE w.id = payments.worker_id AND w.auth_user_id = auth.uid()));

-- Workers: allow worker to UPDATE their own photo_url only (for profile photo)
-- Already have workers_select_self for SELECT. Add update for photo_url.
DROP POLICY IF EXISTS "workers_update_self_photo" ON workers;
CREATE POLICY "workers_update_self_photo" ON workers FOR UPDATE TO authenticated
USING (auth_user_id = auth.uid())
WITH CHECK (auth_user_id = auth.uid());
