import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, Clock, CheckCircle2, AlertTriangle, Layers } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtDate, todayISO } from '@/lib/utils';
import type { OrderAssignment, Order, Customer } from '@/lib/types';
import { Card, StatusBadge, EmptyState, FullScreen } from '@/components/ui';

interface AssignmentRow extends OrderAssignment {
  order: (Order & { customer: Customer | null }) | null;
}

export default function WorkerDashboard() {
  const { profile } = useAuth();
  const nav = useNavigate();
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);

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
    const ch = supabase.channel('worker-dash-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_assignments', filter: `worker_id=eq.${profile.worker_id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile]);

  if (loading) return <FullScreen label="Loading your work…" />;
  if (!profile?.worker_id) return <EmptyState title="No worker profile linked" subtitle="Contact the owner." />;

  const today = todayISO();
  const active = assignments.filter((a) => a.status !== 'completed');
  const completed = assignments.filter((a) => a.status === 'completed');
  const todayAssigned = assignments.filter((a) => a.order?.order_date === today && a.status !== 'completed');
  const delayed = assignments.filter((a) => a.status !== 'completed' && (a.order?.delivery_date ?? '') < today && (a.order?.delivery_date ?? '') !== '');

  return (
    <div className="px-5 pt-4">
      <div className="grid grid-cols-2 gap-3 mb-5">
        <StatCard icon={Package} label="Today's Assigned" value={todayAssigned.length} color="text-gold" onClick={() => nav('/worker/list/today')} />
        <StatCard icon={Clock} label="Pending Tasks" value={active.length} color="text-amber-400" onClick={() => nav('/worker/list/pending')} />
        <StatCard icon={CheckCircle2} label="Completed Tasks" value={completed.length} color="text-emerald-400" onClick={() => nav('/worker/list/completed')} />
        <StatCard icon={Layers} label="Total Assigned" value={assignments.length} color="text-blue-400" onClick={() => nav('/worker/list/all')} />
        <StatCard icon={AlertTriangle} label="Delayed Tasks" value={delayed.length} color="text-red-400" onClick={() => nav('/worker/list/delayed')} wide />
      </div>

      <h2 className="font-semibold text-white mb-3">Today's Assigned Orders</h2>
      {todayAssigned.length === 0 ? (
        <EmptyState icon={<Package className="w-10 h-10" />} title="No orders for today" />
      ) : (
        <div className="space-y-3">
          {todayAssigned.map((a) => (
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

function StatCard({ icon: Icon, label, value, color, onClick, wide }: {
  icon: any;
  label: string;
  value: number;
  color: string;
  onClick?: () => void;
  wide?: boolean;
}) {
  return (
    <div
      onClick={onClick}
      className={`bg-dark-card rounded-2xl border border-dark-border p-4 ${onClick ? 'cursor-pointer active:scale-[0.99] transition-transform' : ''} ${wide ? 'col-span-2' : ''}`}
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-dark-card2 flex items-center justify-center shrink-0">
          <Icon className={`w-5 h-5 ${color}`} />
        </div>
        <div className="flex-1">
          <p className="text-2xl font-bold text-white leading-none">{value}</p>
          <p className="text-xs text-dark-muted mt-1.5">{label}</p>
        </div>
      </div>
    </div>
  );
}
