import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtDate } from '@/lib/utils';
import type { OrderAssignment, Order, Customer } from '@/lib/types';
import { Card, StatusBadge, EmptyState, FullScreen } from '@/components/ui';

interface AssignmentRow extends OrderAssignment { order: (Order & { customer: Customer | null }) | null; }

export default function WorkerOrders() {
  const { profile } = useAuth();
  const nav = useNavigate();
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'active' | 'completed' | 'all'>('active');

  useEffect(() => {
    if (!profile?.worker_id) { setLoading(false); return; }
    async function load() {
      const { data } = await supabase
        .from('order_assignments')
        .select('*, order:orders(*, customer:customers(*))')
        .eq('worker_id', profile!.worker_id!)
        .order('created_at', { ascending: false });
      setAssignments((data as unknown as AssignmentRow[]) ?? []);
      setLoading(false);
    }
    load();
    const ch = supabase.channel('worker-orders-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_assignments', filter: `worker_id=eq.${profile.worker_id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile]);

  if (loading) return <FullScreen label="Loading your work…" />;

  const active = assignments.filter((a) => a.status !== 'completed');
  const completed = assignments.filter((a) => a.status === 'completed');
  const shown = filter === 'active' ? active : filter === 'completed' ? completed : assignments;

  return (
    <div className="px-5 pt-4">
      <div className="flex gap-2 mb-4">
        {(['active', 'completed', 'all'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`flex-1 py-2 rounded-xl text-xs font-medium capitalize transition-all ${filter === f ? 'bg-gold text-black' : 'bg-dark-card2 text-dark-muted border border-dark-border'}`}>{f}</button>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={<Package className="w-10 h-10" />} title="No orders assigned" subtitle="Your assigned work will appear here." />
      ) : (
        <div className="space-y-3">
          {shown.map((a) => (
            <Card key={a.id} className="p-4" onClick={() => nav(`/worker/order/${a.id}`)}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{a.order?.customer?.name ?? 'Unknown'}</p>
                  <p className="text-xs text-dark-muted mt-0.5">{a.order?.order_no}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
              <div className="mt-3 pt-3 border-t border-dark-border flex items-center justify-between text-xs">
                <span className="text-dark-muted">Delivery: {fmtDate(a.order?.delivery_date)}</span>
                <span className="text-gold font-medium capitalize">{a.work_role}</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
