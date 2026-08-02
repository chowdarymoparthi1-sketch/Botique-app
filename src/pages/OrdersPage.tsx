import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Package, Phone } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtMoney } from '@/lib/utils';
import type { Customer, Order } from '@/lib/types';
import PageHeader from '@/components/PageHeader';
import { Card, StatusBadge, EmptyState, FullScreen } from '@/components/ui';

interface CustomerWithOrders extends Customer {
  orders: Order[];
}

export default function OrdersPage() {
  const { profile } = useAuth();
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<CustomerWithOrders[]>([]);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!profile) return;
    async function load() {
      setLoading(true);
      const [c, o] = await Promise.all([
        supabase.from('customers').select('*').eq('owner_id', profile!.id).order('name'),
        supabase.from('orders').select('*').eq('owner_id', profile!.id).order('created_at', { ascending: false }),
      ]);
      const customerList = (c.data as Customer[]) ?? [];
      const orderList = (o.data as Order[]) ?? [];
      const merged = customerList.map((cust) => ({
        ...cust,
        orders: orderList.filter((ord) => ord.customer_id === cust.id),
      }));
      setCustomers(merged);
      setLoading(false);
    }
    load();
    const ch = supabase.channel('customers-page-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers', filter: `owner_id=eq.${profile.id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `owner_id=eq.${profile.id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile]);

  const filtered = customers.filter((c) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      c.name?.toLowerCase().includes(q) ||
      c.mobile?.toLowerCase().includes(q)
    );
  });

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle={`${customers.length} customers`}
        action={
          <button onClick={() => nav('/app/order/new')} className="p-2 rounded-xl border border-dark-border hover:border-gold/40 transition-colors">
            <Plus className="w-5 h-5 text-gold" />
          </button>
        }
      />

      <div className="px-4 mt-3">
        <div className="relative">
          <Search className="w-4 h-4 text-dark-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or mobile"
            className="w-full pl-10 pr-4 py-3 rounded-xl border border-dark-border bg-dark-card text-white placeholder:text-dark-muted focus:border-gold focus:ring-1 focus:ring-gold/20 outline-none text-sm"
          />
        </div>
      </div>

      <div className="px-4 mt-4 space-y-3">
        {loading ? (
          <FullScreen />
        ) : filtered.length === 0 ? (
          <EmptyState icon={<Package className="w-10 h-10" />} title="No customers found" subtitle="Create a new order to register a customer." />
        ) : (
          filtered.map((c) => {
            const activeOrders = c.orders.filter((o) => o.status !== 'delivered' && o.status !== 'completed').length;
            const totalBalance = c.orders.reduce((s, o) => s + (Number(o.balance_amount) || 0), 0);

            return (
              <Card key={c.id} className="p-4" onClick={() => nav(`/app/customer/${c.id}`)}>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-dark-card2 flex items-center justify-center text-gold font-bold text-lg shrink-0">
                    {c.name?.charAt(0).toUpperCase() ?? '?'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-white truncate">{c.name}</p>
                    <p className="text-xs text-dark-muted flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3" /> {c.mobile}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-dark-muted">{c.orders.length} orders</p>
                    {activeOrders > 0 && <p className="text-xs text-amber-400 font-medium">{activeOrders} active</p>}
                  </div>
                </div>
                {totalBalance > 0 && (
                  <div className="mt-3 pt-3 border-t border-dark-border flex items-center justify-between text-xs">
                    <span className="text-dark-muted">Pending Balance</span>
                    <span className="font-semibold text-gold">{fmtMoney(totalBalance)}</span>
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}
