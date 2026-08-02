import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Phone, MapPin, Plus, Package, Pencil } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fmtMoney, fmtDate } from '@/lib/utils';
import type { Customer, Order } from '@/lib/types';
import { Card, StatusBadge, FullScreen, EmptyState, Button, Modal, Input, Textarea } from '@/components/ui';
import { useToast } from '@/components/Toast';

export default function CustomerProfile() {
  const { id } = useParams();
  const nav = useNavigate();
  const { show } = useToast();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEdit, setShowEdit] = useState(false);

  useEffect(() => {
    if (!id) return;
    async function load() {
      const [c, o] = await Promise.all([
        supabase.from('customers').select('*').eq('id', id!).maybeSingle(),
        supabase.from('orders').select('*').eq('customer_id', id!).order('created_at', { ascending: false }),
      ]);
      setCustomer(c.data as Customer);
      setOrders((o.data as Order[]) ?? []);
      setLoading(false);
    }
    load();
    const ch = supabase
      .channel(`cust-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `customer_id=eq.${id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers', filter: `id=eq.${id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id]);

  if (loading) return <FullScreen />;
  if (!customer) return <EmptyState title="Customer not found" />;

  const pending = orders.filter((o) => o.status === 'pending' || o.status === 'assigned' || o.status === 'in_progress');
  const completed = orders.filter((o) => o.status === 'completed');
  const delivered = orders.filter((o) => o.status === 'delivered');
  const balance = orders.reduce((sum, o) => sum + (Number(o.balance_amount) || 0), 0);

  async function saveEdit(data: Partial<Customer>) {
    if (!customer) return;
    const { error } = await supabase.from('customers').update(data).eq('id', customer.id);
    if (error) { show(error.message, 'error'); return; }
    setCustomer({ ...customer, ...data });
    show('Customer details updated', 'success');
    setShowEdit(false);
  }

  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto pb-10">
      <header className="sticky top-0 bg-dark-card border-b border-dark-border text-white z-40">
        <div className="px-4 py-3.5 flex items-center gap-3">
          <button onClick={() => nav(-1)} className="p-1.5 -ml-1.5 rounded-lg hover:bg-dark-card2"><ArrowLeft className="w-5 h-5 text-gold" /></button>
          <p className="font-semibold">Customer Details</p>
        </div>
      </header>

      <div className="px-4 mt-4 space-y-4">
        <Card className="p-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-dark-card2 flex items-center justify-center text-gold text-xl font-bold">
              {customer.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-lg font-bold text-white truncate">{customer.name}</p>
              <p className="text-sm text-dark-muted flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {customer.mobile}</p>
            </div>
            <button onClick={() => setShowEdit(true)} className="p-2 rounded-xl border border-dark-border hover:border-gold/40 transition-colors">
              <Pencil className="w-4 h-4 text-gold" />
            </button>
          </div>
          {customer.alt_mobile && <p className="mt-2 text-sm text-dark-muted">Alt: {customer.alt_mobile}</p>}
          {customer.address && (
            <p className="mt-3 pt-3 border-t border-dark-border text-sm text-white/80 flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-dark-muted" /> {customer.address}
            </p>
          )}
          {customer.notes && <p className="mt-2 text-sm text-dark-muted">{customer.notes}</p>}
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4">
            <p className="text-2xl font-bold text-white">{orders.length}</p>
            <p className="text-xs text-dark-muted mt-1">Total Orders</p>
          </Card>
          <Card className="p-4">
            <p className="text-2xl font-bold text-red-400">{fmtMoney(balance)}</p>
            <p className="text-xs text-dark-muted mt-1">Total Pending Amount</p>
          </Card>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Stat label="Pending" count={pending.length} color="text-amber-400" />
          <Stat label="Completed" count={completed.length} color="text-emerald-400" />
          <Stat label="Delivered" count={delivered.length} color="text-dark-muted" />
        </div>

        <Button className="w-full" onClick={() => nav(`/app/order/new?customer=${customer.id}`)}>
          <Plus className="w-4 h-4 inline mr-1.5" /> New Order for this Customer
        </Button>

        <div>
          <h3 className="font-semibold text-white mb-3">Order History</h3>
          {orders.length === 0 ? (
            <EmptyState icon={<Package className="w-10 h-10" />} title="No orders yet" />
          ) : (
            <div className="space-y-3">
              {orders.map((o) => (
                <Card key={o.id} className="p-4" onClick={() => nav(`/app/order/${o.id}`)}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-white">{o.order_no}</p>
                      <p className="text-xs text-dark-muted mt-0.5">Delivery {fmtDate(o.delivery_date)}</p>
                    </div>
                    <StatusBadge status={o.status} />
                  </div>
                  <div className="mt-2 pt-2 border-t border-dark-border flex justify-between text-xs">
                    <span className="text-dark-muted">{o.order_type || 'General'}</span>
                    <span className="font-semibold text-gold">Balance {fmtMoney(o.balance_amount)}</span>
 </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      <EditCustomerModal open={showEdit} onClose={() => setShowEdit(false)} customer={customer} onSave={saveEdit} />
    </div>
  );
}

function Stat({ label, count, color }: { label: string; count: number; color: string }) {
  return (
    <Card className="p-3 text-center">
      <p className={`text-xl font-bold ${color}`}>{count}</p>
      <p className="text-xs text-dark-muted mt-0.5">{label}</p>
    </Card>
  );
}

function EditCustomerModal({ open, onClose, customer, onSave }: {
  open: boolean;
  onClose: () => void;
  customer: Customer;
  onSave: (data: Partial<Customer>) => void;
}) {
  const [name, setName] = useState(customer.name);
  const [mobile, setMobile] = useState(customer.mobile);
  const [altMobile, setAltMobile] = useState(customer.alt_mobile);
  const [address, setAddress] = useState(customer.address);
  const [notes, setNotes] = useState(customer.notes);

  useEffect(() => {
    if (open) {
      setName(customer.name);
      setMobile(customer.mobile);
      setAltMobile(customer.alt_mobile);
      setAddress(customer.address);
      setNotes(customer.notes);
    }
  }, [open, customer]);

  return (
    <Modal open={open} onClose={onClose} title="Edit Customer">
      <div className="space-y-3">
        <Input label="Name" value={name} onChange={setName} required />
        <Input label="Mobile" value={mobile} onChange={setMobile} type="tel" required />
        <Input label="Alt Mobile" value={altMobile} onChange={setAltMobile} type="tel" />
        <Textarea label="Address" value={address} onChange={setAddress} rows={2} />
        <Textarea label="Notes" value={notes} onChange={setNotes} rows={2} />
        <div className="flex gap-2 pt-1">
          <Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button className="flex-1" onClick={() => onSave({ name, mobile, alt_mobile: altMobile, address, notes })} disabled={!name.trim() || !mobile.trim()}>
            Save Changes
          </Button>
        </div>
      </div>
    </Modal>
  );
}
