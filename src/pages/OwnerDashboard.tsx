import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Truck, Bell, Scissors, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtMoney, fmtDate, todayISO } from '@/lib/utils';
import type { Order, Customer } from '@/lib/types';
import { Card, StatusBadge, EmptyState } from '@/components/ui';

interface OrderRow extends Omit<Order, 'customer'> {
  customer: Customer | null;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning!';
  if (h < 17) return 'Good Afternoon!';
  return 'Good Evening!';
}

export default function OwnerDashboard() {
  const { profile } = useAuth();
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ total: 0, pending: 0, inProgress: 0, completed: 0, delayed: 0 });
  const [deliveries, setDeliveries] = useState<OrderRow[]>([]);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!profile) return;
    const today = todayISO();
    const ownerId = profile.id;

    async function load() {
      const [totalQ, pendingQ, progQ, doneQ, allQ, delQ, notifQ] = await Promise.all([
        supabase.from('orders').select('id', { count: 'exact', head: true }).eq('owner_id', ownerId).in('status', ['pending', 'assigned', 'in_progress']),
        supabase.from('orders').select('id', { count: 'exact', head: true }).eq('owner_id', ownerId).eq('status', 'pending'),
        supabase.from('orders').select('id', { count: 'exact', head: true }).eq('owner_id', ownerId).eq('status', 'in_progress'),
        supabase.from('orders').select('id', { count: 'exact', head: true }).eq('owner_id', ownerId).eq('status', 'completed'),
        supabase.from('orders').select('*, customer:customers(*)').eq('owner_id', ownerId).order('created_at', { ascending: false }),
        supabase.from('orders').select('*, customer:customers(*)').eq('owner_id', ownerId).eq('delivery_date', today).order('created_at', { ascending: false }),
        supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', ownerId).eq('read', false),
      ]);
      const allOrders = (allQ.data as unknown as OrderRow[]) ?? [];
      // Delayed = due date passed and not yet delivered/completed (same logic as Reports)
      const delayedCount = allOrders.filter((o) => (o.delivery_date ?? '') < today && (o.delivery_date ?? '') !== '' && o.status !== 'delivered' && o.status !== 'completed').length;
      setCounts({
        total: totalQ.count ?? 0,
        pending: pendingQ.count ?? 0,
        inProgress: progQ.count ?? 0,
        completed: doneQ.count ?? 0,
        delayed: delayedCount,
      });
      setDeliveries((delQ.data as unknown as OrderRow[]) ?? []);
      setUnread(notifQ.count ?? 0);
      setLoading(false);
    }

    load();
    const ch = supabase.channel('dashboard-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `owner_id=eq.${ownerId}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${ownerId}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile]);

  const firstName = profile?.name?.split(' ')[0] ?? 'Owner';

  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto pb-28">
      {/* Header */}
      <div className="px-5 pt-8 pb-6 flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-10 h-10 rounded-xl bg-gold flex items-center justify-center">
              <Scissors className="w-5 h-5 text-black" />
            </div>
            <h1 className="text-xl font-extrabold text-gold tracking-wide uppercase leading-tight">Sai Ram Designer Boutique</h1>
          </div>
          <p className="text-white font-semibold text-lg">Hello, {firstName}</p>
          <p className="text-dark-muted text-sm mt-0.5">{greeting()}</p>
        </div>
        <button
          onClick={() => nav('/app/profile')}
          className="relative mt-1 p-2.5 rounded-xl border border-dark-border hover:border-gold/40 transition-colors"
        >
          <Bell className={`w-5 h-5 ${unread > 0 ? 'text-gold' : 'text-dark-muted'}`} />
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      </div>

      {/* Stats grid */}
      <div className="px-4">
        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-32 rounded-2xl bg-dark-card border border-dark-border animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Total Orders" sublabel="Active orders" value={counts.total} color="text-gold" onClick={() => nav('/app/list/all')} />
            <StatCard label="Pending" sublabel="Pending Orders" value={counts.pending} color="text-amber-400" onClick={() => nav('/app/list/pending')} />
            <StatCard label="In Progress" sublabel="In Progress" value={counts.inProgress} color="text-gold" onClick={() => nav('/app/list/inprogress')} />
            <StatCard label="Completed" sublabel="Completed" value={counts.completed} color="text-emerald-400" valueColor="text-emerald-400" onClick={() => nav('/app/list/completed')} />
            <StatCard label="Delayed" sublabel="Overdue Orders" value={counts.delayed} color="text-red-400" valueColor="text-red-400" onClick={() => nav('/app/list/delayed')} icon={<AlertTriangle className="w-4 h-4 text-red-400" />} />
          </div>
        )}
      </div>

      {/* Today's Deliveries */}
      <div className="px-4 mt-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-gold" />
            <h2 className="font-semibold text-white text-sm">Today's Delivery Due</h2>
          </div>
          <span className="text-xs text-dark-muted">{deliveries.length} orders</span>
        </div>

        {deliveries.length === 0 ? (
          <EmptyState icon={<Truck className="w-9 h-9" />} title="No deliveries today" subtitle="Enjoy a lighter day." />
        ) : (
          <div className="space-y-3">
            {deliveries.map((o) => (
              <Card key={o.id} onClick={() => nav(`/app/order/${o.id}`)} className="p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-dark-card2 flex items-center justify-center text-gold font-bold text-base shrink-0">
                    {o.customer?.name?.charAt(0).toUpperCase() ?? '?'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-white truncate">{o.customer?.name ?? 'Unknown'}</p>
                    <p className="text-xs text-dark-muted mt-0.5">{o.order_type || 'Order'}</p>
                  </div>
                  <StatusBadge status={o.status} />
                </div>
                <div className="mt-3 pt-3 border-t border-dark-border grid grid-cols-3 text-xs gap-y-1">
                  <div><p className="text-dark-muted">Order ID</p><p className="text-white font-medium">{o.order_no}</p></div>
                  <div><p className="text-dark-muted">Due</p><p className="text-white font-medium">{fmtDate(o.delivery_date)}</p></div>
                  <div><p className="text-dark-muted">Balance</p><p className="text-gold font-semibold">{fmtMoney(o.balance_amount)}</p></div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* FAB */}
      <button
        onClick={() => nav('/app/order/new')}
        className="fixed bottom-20 right-4 max-w-md w-14 h-14 rounded-full bg-gold text-black shadow-lg shadow-gold/20 flex items-center justify-center active:scale-95 transition-transform z-30"
      >
        <Plus className="w-7 h-7" />
      </button>
    </div>
  );
}

function StatCard({
  label,
  sublabel,
  value,
  color = 'text-gold',
  valueColor,
  onClick,
  icon,
}: {
  label: string;
  sublabel: string;
  value: number;
  color?: string;
  valueColor?: string;
  onClick?: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <div onClick={onClick} className={`bg-dark-card rounded-2xl border border-dark-border p-4 ${onClick ? 'cursor-pointer active:scale-[0.99] transition-transform' : ''}`}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className={`text-sm font-semibold ${color}`}>{label}</p>
          <p className="text-xs text-dark-muted mt-0.5">{sublabel}</p>
        </div>
        <div className="w-10 h-10 rounded-xl bg-dark-card2 flex items-center justify-center">
          {icon ?? (
            <svg viewBox="0 0 24 24" className={`w-5 h-5 ${color} opacity-80`} fill="currentColor">
              <path d="M12 2C10.9 2 10 2.9 10 4c0 .74.41 1.38 1 1.73V7H8L6 10h2v9h8V10h2L16 7h-3V5.73c.59-.35 1-.99 1-1.73 0-1.1-.9-2-2-2zm0 2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1z" />
            </svg>
          )}
        </div>
      </div>
      <p className={`text-3xl font-bold ${valueColor ?? color}`}>{value}</p>
    </div>
  );
}
