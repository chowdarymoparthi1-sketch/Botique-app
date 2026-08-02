import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtMoney, fmtDate, todayISO } from '@/lib/utils';
import type { Order, Customer } from '@/lib/types';
import { Card, StatusBadge, FullScreen, EmptyState } from '@/components/ui';

interface OrderRow extends Omit<Order, 'customer'> {
  customer: Customer | null;
}

const FILTER_LABELS: Record<string, string> = {
  all: 'All Orders',
  pending: 'Pending Orders',
  completed: 'Completed Orders',
  delivered: 'Delivered Orders',
  inprogress: 'In Progress Orders',
  delayed: 'Delayed Orders',
  assigned: 'Assigned Orders',
  unassigned: 'Unassigned Orders',
};

export default function OrderListPage() {
  const { filter } = useParams();
  const { profile } = useAuth();
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<OrderRow[]>([]);

  useEffect(() => {
    if (!profile) return;
    async function load() {
      const { data } = await supabase
        .from('orders')
        .select('*, customer:customers(*)')
        .eq('owner_id', profile!.id)
        .order('created_at', { ascending: false });
      setOrders((data as unknown as OrderRow[]) ?? []);
      setLoading(false);
    }
    load();
    const ch = supabase.channel('order-list-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `owner_id=eq.${profile!.id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile]);

  const today = todayISO();
  const isNotDone = (o: { status: string }) => o.status !== 'delivered' && o.status !== 'completed';

  let filtered = orders;
  switch (filter) {
    case 'pending':
      filtered = orders.filter((o) => o.status === 'pending');
      break;
    case 'completed':
      filtered = orders.filter((o) => o.status === 'completed');
      break;
    case 'delivered':
      filtered = orders.filter((o) => o.status === 'delivered');
      break;
    case 'inprogress':
      filtered = orders.filter((o) => o.status === 'in_progress');
      break;
    case 'delayed':
      filtered = orders.filter((o) => (o.delivery_date ?? '') < today && (o.delivery_date ?? '') !== '' && isNotDone(o));
      break;
    default:
      filtered = orders;
  }

  const title = FILTER_LABELS[filter ?? 'all'] ?? 'Orders';

  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto pb-10">
      <header className="sticky top-0 bg-dark-card border-b border-dark-border text-white z-40">
        <div className="px-4 py-3.5 flex items-center gap-3">
          <button onClick={() => nav('/app/dashboard')} className="p-1.5 -ml-1.5 rounded-lg hover:bg-dark-card2">
            <ArrowLeft className="w-5 h-5 text-gold" />
          </button>
          <p className="font-semibold">{title}</p>
          <span className="ml-auto text-xs text-dark-muted">{filtered.length}</span>
        </div>
      </header>

      <div className="px-4 mt-4 space-y-3">
        {loading ? (
          <FullScreen />
        ) : filtered.length === 0 ? (
          <EmptyState title={`No ${title.toLowerCase()}`} subtitle="Orders will appear here." />
        ) : (
          filtered.map((o) => (
            <Card key={o.id} className="p-4" onClick={() => nav(`/app/order/${o.id}`)}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{o.customer?.name ?? 'Unknown'}</p>
                  <p className="text-xs text-dark-muted mt-0.5">{o.order_no} · {o.order_type || 'General'}</p>
                </div>
                <StatusBadge status={o.status} />
              </div>
              <div className="mt-3 pt-3 border-t border-dark-border flex items-center justify-between text-xs">
                <span className={`font-medium ${filter === 'delayed' ? 'text-red-400' : 'text-dark-muted'}`}>
                  Due: {fmtDate(o.delivery_date)}
                </span>
                <span className="text-gold font-semibold">{fmtMoney(o.balance_amount)}</span>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
