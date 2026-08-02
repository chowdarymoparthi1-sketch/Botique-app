import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtDate, todayISO } from '@/lib/utils';
import type { OrderAssignment, Order, Customer } from '@/lib/types';
import { Card, StatusBadge, FullScreen, EmptyState } from '@/components/ui';

interface AssignmentRow extends OrderAssignment {
  order: (Order & { customer: Customer | null }) | null;
}

const FILTER_LABELS: Record<string, string> = {
  today: "Today's Assignments",
  pending: 'Pending Tasks',
  completed: 'Completed Tasks',
  all: 'Total Assignments',
  delayed: 'Delayed Tasks',
};

export default function WorkerOrderListPage() {
  const { filter } = useParams();
  const { profile } = useAuth();
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);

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
    const ch = supabase.channel('worker-order-list-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_assignments', filter: `worker_id=eq.${profile.worker_id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile]);

  const today = todayISO();

  let filtered = assignments;
  switch (filter) {
    case 'today':
      filtered = assignments.filter((a) => a.order?.order_date === today && a.status !== 'completed');
      break;
    case 'pending':
      filtered = assignments.filter((a) => a.status !== 'completed');
      break;
    case 'completed':
      filtered = assignments.filter((a) => a.status === 'completed');
      break;
    case 'delayed':
      filtered = assignments.filter((a) => a.status !== 'completed' && (a.order?.delivery_date ?? '') < today && (a.order?.delivery_date ?? '') !== '');
      break;
    default:
      filtered = assignments;
  }

  const title = FILTER_LABELS[filter ?? 'all'] ?? 'Assignments';

  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto pb-10">
      <header className="sticky top-0 bg-dark-card border-b border-dark-border text-white z-40">
        <div className="px-4 py-3.5 flex items-center gap-3">
          <button onClick={() => nav('/worker/dashboard')} className="p-1.5 -ml-1.5 rounded-lg hover:bg-dark-card2">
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
          <EmptyState title={`No ${title.toLowerCase()}`} subtitle="Tasks will appear here." />
        ) : (
          filtered.map((a) => (
            <Card key={a.id} className="p-4" onClick={() => nav(`/worker/order/${a.id}`)}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{a.order?.customer?.name ?? 'Unknown'}</p>
                  <p className="text-xs text-dark-muted mt-0.5">{a.order?.order_no}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
              <div className="mt-3 pt-3 border-t border-dark-border flex items-center justify-between text-xs">
                <span className={`font-medium ${filter === 'delayed' ? 'text-red-400' : 'text-dark-muted'}`}>
                  Delivery: {fmtDate(a.order?.delivery_date)}
                </span>
                <span className="text-gold font-medium capitalize">{a.work_role}</span>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
