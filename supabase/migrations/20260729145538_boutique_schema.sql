/*
# Boutique Management App — Core Schema

Tables: profiles, customers, orders, measurements, order_media, workers,
order_assignments, attendance, payments, notifications, order_counter.
Storage buckets: order-media, worker-photos, profile-photos.
RLS per-CRUD-verb. Workers see only assigned orders.
*/

-- ===== TABLES FIRST =====

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','worker')),
  name text NOT NULL DEFAULT '',
  mobile text DEFAULT '',
  email text DEFAULT '',
  photo_url text DEFAULT '',
  shop_name text DEFAULT '',
  shop_address text DEFAULT '',
  business_logo text DEFAULT '',
  worker_id uuid DEFAULT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  mobile text NOT NULL,
  alt_mobile text DEFAULT '',
  address text DEFAULT '',
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  UNIQUE (owner_id, mobile)
);

CREATE TABLE IF NOT EXISTS workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  mobile text NOT NULL,
  address text DEFAULT '',
  role text DEFAULT 'stitching' CHECK (role IN ('stitching','maggam','both')),
  photo_url text DEFAULT '',
  joining_date date DEFAULT CURRENT_DATE,
  daily_wage numeric(12,2) DEFAULT 0,
  overtime_rate numeric(12,2) DEFAULT 0,
  bank_account text DEFAULT '',
  ifsc text DEFAULT '',
  upi_id text DEFAULT '',
  auth_user_id uuid DEFAULT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  order_no text NOT NULL,
  order_date date NOT NULL DEFAULT CURRENT_DATE,
  delivery_date date,
  order_type text DEFAULT '',
  total_amount numeric(12,2) DEFAULT 0,
  advance_amount numeric(12,2) DEFAULT 0,
  balance_amount numeric(12,2) DEFAULT 0,
  order_notes text DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','assigned','in_progress','completed','delivered')),
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS measurements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  bust text DEFAULT '', waist text DEFAULT '', hip text DEFAULT '',
  shoulder text DEFAULT '', sleeve_length text DEFAULT '', blouse_length text DEFAULT '',
  neck_front text DEFAULT '', neck_back text DEFAULT '', arm_round text DEFAULT '',
  custom jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('image','pdf','voice')),
  storage_path text NOT NULL,
  url text NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  work_role text NOT NULL CHECK (work_role IN ('stitching','maggam')),
  status text NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned','accepted','in_progress','completed')),
  accepted_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  completed_photo_url text DEFAULT '',
  remarks text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id uuid NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'present' CHECK (status IN ('present','absent','half_day','holiday')),
  overtime_hours numeric(5,2) DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  UNIQUE (worker_id, date)
);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id uuid NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL DEFAULT 0,
  pay_date date NOT NULL DEFAULT CURRENT_DATE,
  from_date date,
  to_date date,
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text DEFAULT '',
  type text DEFAULT 'info',
  related_id uuid DEFAULT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_counter (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  next_seq integer NOT NULL DEFAULT 1
);

-- ===== INDEXES =====
CREATE INDEX IF NOT EXISTS idx_customers_owner ON customers(owner_id);
CREATE INDEX IF NOT EXISTS idx_customers_mobile ON customers(owner_id, mobile);
CREATE INDEX IF NOT EXISTS idx_orders_owner ON orders(owner_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(owner_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_delivery ON orders(owner_id, delivery_date);
CREATE INDEX IF NOT EXISTS idx_measurements_order ON measurements(order_id);
CREATE INDEX IF NOT EXISTS idx_order_media_order ON order_media(order_id);
CREATE INDEX IF NOT EXISTS idx_workers_owner ON workers(owner_id);
CREATE INDEX IF NOT EXISTS idx_workers_auth ON workers(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_assignments_order ON order_assignments(order_id);
CREATE INDEX IF NOT EXISTS idx_assignments_worker ON order_assignments(worker_id);
CREATE INDEX IF NOT EXISTS idx_attendance_worker ON attendance(worker_id);
CREATE INDEX IF NOT EXISTS idx_attendance_owner_date ON attendance(owner_id, date);
CREATE INDEX IF NOT EXISTS idx_payments_worker ON payments(worker_id);
CREATE INDEX IF NOT EXISTS idx_payments_owner ON payments(owner_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);

-- ===== RLS ENABLE =====
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_counter ENABLE ROW LEVEL SECURITY;

-- ===== POLICIES: profiles =====
DROP POLICY IF EXISTS "profiles_select_own" ON profiles;
CREATE POLICY "profiles_select_own" ON profiles FOR SELECT TO authenticated USING (auth.uid() = id);
DROP POLICY IF EXISTS "profiles_insert_own" ON profiles;
CREATE POLICY "profiles_insert_own" ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- ===== POLICIES: customers =====
DROP POLICY IF EXISTS "customers_select_own" ON customers;
CREATE POLICY "customers_select_own" ON customers FOR SELECT TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "customers_insert_own" ON customers;
CREATE POLICY "customers_insert_own" ON customers FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "customers_update_own" ON customers;
CREATE POLICY "customers_update_own" ON customers FOR UPDATE TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "customers_delete_own" ON customers;
CREATE POLICY "customers_delete_own" ON customers FOR DELETE TO authenticated USING (auth.uid() = owner_id);

-- ===== POLICIES: workers =====
DROP POLICY IF EXISTS "workers_select_own" ON workers;
CREATE POLICY "workers_select_own" ON workers FOR SELECT TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "workers_select_self" ON workers;
CREATE POLICY "workers_select_self" ON workers FOR SELECT TO authenticated USING (auth_user_id = auth.uid());
DROP POLICY IF EXISTS "workers_insert_own" ON workers;
CREATE POLICY "workers_insert_own" ON workers FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "workers_update_own" ON workers;
CREATE POLICY "workers_update_own" ON workers FOR UPDATE TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "workers_delete_own" ON workers;
CREATE POLICY "workers_delete_own" ON workers FOR DELETE TO authenticated USING (auth.uid() = owner_id);

-- ===== POLICIES: orders =====
DROP POLICY IF EXISTS "orders_select_own" ON orders;
CREATE POLICY "orders_select_own" ON orders FOR SELECT TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "orders_select_assigned_worker" ON orders;
CREATE POLICY "orders_select_assigned_worker" ON orders FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM order_assignments oa JOIN workers w ON w.id = oa.worker_id WHERE oa.order_id = orders.id AND w.auth_user_id = auth.uid()));
DROP POLICY IF EXISTS "orders_insert_own" ON orders;
CREATE POLICY "orders_insert_own" ON orders FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "orders_update_own" ON orders;
CREATE POLICY "orders_update_own" ON orders FOR UPDATE TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "orders_delete_own" ON orders;
CREATE POLICY "orders_delete_own" ON orders FOR DELETE TO authenticated USING (auth.uid() = owner_id);

-- ===== POLICIES: measurements =====
DROP POLICY IF EXISTS "measurements_select_owner" ON measurements;
CREATE POLICY "measurements_select_owner" ON measurements FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = measurements.order_id AND o.owner_id = auth.uid()));
DROP POLICY IF EXISTS "measurements_select_worker" ON measurements;
CREATE POLICY "measurements_select_worker" ON measurements FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM order_assignments oa JOIN workers w ON w.id = oa.worker_id WHERE oa.order_id = measurements.order_id AND w.auth_user_id = auth.uid()));
DROP POLICY IF EXISTS "measurements_insert_owner" ON measurements;
CREATE POLICY "measurements_insert_owner" ON measurements FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM orders o WHERE o.id = measurements.order_id AND o.owner_id = auth.uid()));
DROP POLICY IF EXISTS "measurements_update_owner" ON measurements;
CREATE POLICY "measurements_update_owner" ON measurements FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = measurements.order_id AND o.owner_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM orders o WHERE o.id = measurements.order_id AND o.owner_id = auth.uid()));
DROP POLICY IF EXISTS "measurements_delete_owner" ON measurements;
CREATE POLICY "measurements_delete_owner" ON measurements FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = measurements.order_id AND o.owner_id = auth.uid()));

-- ===== POLICIES: order_media =====
DROP POLICY IF EXISTS "order_media_select_owner" ON order_media;
CREATE POLICY "order_media_select_owner" ON order_media FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_media.order_id AND o.owner_id = auth.uid()));
DROP POLICY IF EXISTS "order_media_select_worker" ON order_media;
CREATE POLICY "order_media_select_worker" ON order_media FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM order_assignments oa JOIN workers w ON w.id = oa.worker_id WHERE oa.order_id = order_media.order_id AND w.auth_user_id = auth.uid()));
DROP POLICY IF EXISTS "order_media_insert_owner" ON order_media;
CREATE POLICY "order_media_insert_owner" ON order_media FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_media.order_id AND o.owner_id = auth.uid()));
DROP POLICY IF EXISTS "order_media_delete_owner" ON order_media;
CREATE POLICY "order_media_delete_owner" ON order_media FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_media.order_id AND o.owner_id = auth.uid()));

-- ===== POLICIES: order_assignments =====
DROP POLICY IF EXISTS "assignments_select_owner" ON order_assignments;
CREATE POLICY "assignments_select_owner" ON order_assignments FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_assignments.order_id AND o.owner_id = auth.uid()));
DROP POLICY IF EXISTS "assignments_select_worker" ON order_assignments;
CREATE POLICY "assignments_select_worker" ON order_assignments FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM workers w WHERE w.id = order_assignments.worker_id AND w.auth_user_id = auth.uid()));
DROP POLICY IF EXISTS "assignments_insert_owner" ON order_assignments;
CREATE POLICY "assignments_insert_owner" ON order_assignments FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_assignments.order_id AND o.owner_id = auth.uid()));
DROP POLICY IF EXISTS "assignments_update_owner" ON order_assignments;
CREATE POLICY "assignments_update_owner" ON order_assignments FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_assignments.order_id AND o.owner_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_assignments.order_id AND o.owner_id = auth.uid()));
DROP POLICY IF EXISTS "assignments_update_worker" ON order_assignments;
CREATE POLICY "assignments_update_worker" ON order_assignments FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM workers w WHERE w.id = order_assignments.worker_id AND w.auth_user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM workers w WHERE w.id = order_assignments.worker_id AND w.auth_user_id = auth.uid()));
DROP POLICY IF EXISTS "assignments_delete_owner" ON order_assignments;
CREATE POLICY "assignments_delete_owner" ON order_assignments FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_assignments.order_id AND o.owner_id = auth.uid()));

-- ===== POLICIES: attendance =====
DROP POLICY IF EXISTS "attendance_select_own" ON attendance;
CREATE POLICY "attendance_select_own" ON attendance FOR SELECT TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "attendance_insert_own" ON attendance;
CREATE POLICY "attendance_insert_own" ON attendance FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "attendance_update_own" ON attendance;
CREATE POLICY "attendance_update_own" ON attendance FOR UPDATE TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "attendance_delete_own" ON attendance;
CREATE POLICY "attendance_delete_own" ON attendance FOR DELETE TO authenticated USING (auth.uid() = owner_id);

-- ===== POLICIES: payments =====
DROP POLICY IF EXISTS "payments_select_own" ON payments;
CREATE POLICY "payments_select_own" ON payments FOR SELECT TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "payments_insert_own" ON payments;
CREATE POLICY "payments_insert_own" ON payments FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "payments_update_own" ON payments;
CREATE POLICY "payments_update_own" ON payments FOR UPDATE TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "payments_delete_own" ON payments;
CREATE POLICY "payments_delete_own" ON payments FOR DELETE TO authenticated USING (auth.uid() = owner_id);

-- ===== POLICIES: notifications =====
DROP POLICY IF EXISTS "notif_select_own" ON notifications;
CREATE POLICY "notif_select_own" ON notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "notif_insert_own" ON notifications;
CREATE POLICY "notif_insert_own" ON notifications FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "notif_update_own" ON notifications;
CREATE POLICY "notif_update_own" ON notifications FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "notif_delete_own" ON notifications;
CREATE POLICY "notif_delete_own" ON notifications FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ===== POLICIES: order_counter =====
DROP POLICY IF EXISTS "counter_select_own" ON order_counter;
CREATE POLICY "counter_select_own" ON order_counter FOR SELECT TO authenticated USING (auth.uid() = owner_id);
DROP POLICY IF EXISTS "counter_insert_own" ON order_counter;
CREATE POLICY "counter_insert_own" ON order_counter FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);
DROP POLICY IF EXISTS "counter_update_own" ON order_counter;
CREATE POLICY "counter_update_own" ON order_counter FOR UPDATE TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

-- ===== FUNCTION: next_order_no =====
CREATE OR REPLACE FUNCTION next_order_no(p_owner uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE v_seq integer;
BEGIN
  INSERT INTO order_counter (owner_id, next_seq) VALUES (p_owner, 2)
  ON CONFLICT (owner_id) DO UPDATE SET next_seq = order_counter.next_seq + 1
  RETURNING next_seq INTO v_seq;
  RETURN 'ORD-' || lpad(v_seq::text, 4, '0');
END;
$$;

-- ===== STORAGE BUCKETS =====
INSERT INTO storage.buckets (id, name, public) VALUES
  ('order-media', 'order-media', true),
  ('worker-photos', 'worker-photos', true),
  ('profile-photos', 'profile-photos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "order_media_bucket_read" ON storage.objects;
CREATE POLICY "order_media_bucket_read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id IN ('order-media','worker-photos','profile-photos'));
DROP POLICY IF EXISTS "order_media_bucket_insert" ON storage.objects;
CREATE POLICY "order_media_bucket_insert" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id IN ('order-media','worker-photos','profile-photos'));
DROP POLICY IF EXISTS "order_media_bucket_update" ON storage.objects;
CREATE POLICY "order_media_bucket_update" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id IN ('order-media','worker-photos','profile-photos'));
DROP POLICY IF EXISTS "order_media_bucket_delete" ON storage.objects;
CREATE POLICY "order_media_bucket_delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id IN ('order-media','worker-photos','profile-photos'));
