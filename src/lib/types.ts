export type Role = 'owner' | 'worker';

export type OrderStatus = 'pending' | 'assigned' | 'in_progress' | 'completed' | 'delivered';
export type AssignmentStatus = 'assigned' | 'accepted' | 'in_progress' | 'completed';
export type AttendanceStatus = 'present' | 'absent' | 'half_day' | 'holiday';
export type WorkerRole = 'stitching' | 'maggam' | 'both';
export type WorkRole = 'stitching' | 'maggam' | 'cutting';
export type MediaType = 'image' | 'pdf' | 'voice';

export interface Profile {
  id: string;
  role: Role;
  name: string;
  mobile: string;
  email: string;
  photo_url: string;
  shop_name: string;
  shop_address: string;
  business_logo: string;
  worker_id: string | null;
  created_at: string;
}

export interface Customer {
  id: string;
  owner_id: string;
  name: string;
  mobile: string;
  alt_mobile: string;
  address: string;
  notes: string;
  created_at: string;
}

export interface Worker {
  id: string;
  owner_id: string;
  name: string;
  mobile: string;
  address: string;
  role: WorkerRole;
  photo_url: string;
  joining_date: string;
  daily_wage: number;
  overtime_rate: number;
  bank_holder_name: string;
  bank_name: string;
  bank_account: string;
  ifsc: string;
  upi_id: string;
  auth_user_id: string | null;
  status: 'active' | 'inactive';
  created_at: string;
}

export interface Order {
  id: string;
  owner_id: string;
  customer_id: string;
  order_no: string;
  order_date: string;
  delivery_date: string | null;
  order_type: string;
  total_amount: number;
  advance_amount: number;
  balance_amount: number;
  order_notes: string;
  status: OrderStatus;
  work_sections: string | null;
  created_at: string;
  customer?: Customer;
}

export interface Measurement {
  id: string;
  order_id: string;
  bust: string;
  waist: string;
  hip: string;
  shoulder: string;
  sleeve_length: string;
  blouse_length: string;
  neck_front: string;
  neck_back: string;
  arm_round: string;
  custom: Record<string, string>;
  created_at: string;
}

export interface OrderMedia {
  id: string;
  order_id: string;
  type: MediaType;
  storage_path: string;
  url: string;
  created_at: string;
}

export interface OrderAssignment {
  id: string;
  order_id: string;
  worker_id: string;
  work_role: WorkRole;
  status: AssignmentStatus;
  accepted_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  completed_photo_url: string;
  remarks: string;
  created_at: string;
  worker?: Worker;
}

export interface Attendance {
  id: string;
  worker_id: string;
  owner_id: string;
  date: string;
  status: AttendanceStatus;
  overtime_hours: number;
  created_at: string;
}

export interface Payment {
  id: string;
  worker_id: string;
  owner_id: string;
  amount: number;
  pay_date: string;
  from_date: string | null;
  to_date: string | null;
  notes: string;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: string;
  related_id: string | null;
  read: boolean;
  created_at: string;
}
