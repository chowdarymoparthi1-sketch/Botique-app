import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Scissors, Sparkles, Users, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { notify } from '@/lib/utils';
import { getActiveSections, type WorkSection } from '@/lib/workSections';
import type { Worker, OrderAssignment, Order } from '@/lib/types';
import { Card, Button, StatusBadge, FullScreen } from '@/components/ui';
import { useToast } from '@/components/Toast';

export default function AssignWork() {
  const { id } = useParams();
  const { profile } = useAuth();
  const { show } = useToast();
  const nav = useNavigate();
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [assignments, setAssignments] = useState<OrderAssignment[]>([]);
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!profile || !id) return;
    async function load() {
      const [w, a, o] = await Promise.all([
        supabase.from('workers').select('*').eq('owner_id', profile!.id).eq('status', 'active').order('name'),
        supabase.from('order_assignments').select('*').eq('order_id', id!),
        supabase.from('orders').select('*').eq('id', id!).maybeSingle(),
      ]);
      setWorkers((w.data as Worker[]) ?? []);
      setAssignments((a.data as OrderAssignment[]) ?? []);
      setOrder(o.data as Order);
      setLoading(false);
    }
    load();
    const ch = supabase.channel('assign-work-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_assignments', filter: `order_id=eq.${id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile, id]);

  // Determine active sections for this order; default to both for legacy orders
  const sections = order ? getActiveSections(order) : [];
  const showStitching = sections.includes('stitching') || sections.length === 0;
  const showMaggam = sections.includes('maggam') || sections.length === 0;

  const eligible = (section: WorkSection) =>
    section === 'stitching'
      ? workers.filter((w) => w.role === 'stitching' || w.role === 'both')
      : workers.filter((w) => w.role === 'maggam' || w.role === 'both');

  async function assign(worker: Worker, role: 'stitching' | 'maggam' | 'cutting') {
    if (!id || !profile) return;
    // For stitching & cutting — only one worker per role
    if (role !== 'maggam') {
      const existing = assignments.find((a) => a.work_role === role);
      if (existing) {
        if (existing.worker_id === worker.id) return;
        await supabase.from('order_assignments').delete().eq('id', existing.id);
      }
    } else {
      // Maggam — prevent duplicate assignment of same worker
      const dup = assignments.find((a) => a.work_role === 'maggam' && a.worker_id === worker.id);
      if (dup) return;
    }
    setBusy(true);
    const { data, error } = await supabase
      .from('order_assignments')
      .insert({ order_id: id, worker_id: worker.id, work_role: role, status: 'assigned', owner_id: profile!.id })
      .select('*')
      .maybeSingle();
    if (error) { show(error.message, 'error'); setBusy(false); return; }
    setAssignments([...assignments, data as OrderAssignment]);
    show(`${role.charAt(0).toUpperCase() + role.slice(1)} worker assigned successfully`, 'success');
    if (worker.auth_user_id) {
      await notify(worker.auth_user_id, 'New Work Assigned', `You have been assigned a ${role} order.`, 'assignment', id);
    }
    setBusy(false);
  }

  async function unassign(assignmentId: string, role: string) {
    await supabase.from('order_assignments').delete().eq('id', assignmentId);
    setAssignments(assignments.filter((a) => a.id !== assignmentId));
    show(`${role} assignment removed`, 'info');
  }

  if (loading) return <FullScreen />;

  const workerName = (wid: string) => workers.find((w) => w.id === wid);

  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto pb-10">
      <header className="sticky top-0 bg-dark-card border-b border-dark-border text-white z-40">
        <div className="px-4 py-3.5 flex items-center gap-3">
          <button onClick={() => nav(-1)} className="p-1.5 -ml-1.5 rounded-lg hover:bg-dark-card2"><ArrowLeft className="w-5 h-5 text-gold" /></button>
          <div>
            <p className="font-semibold">Assign Work</p>
            {order && <p className="text-xs text-dark-muted">{order.order_no}</p>}
          </div>
        </div>
      </header>

      <div className="px-4 mt-4 space-y-4">
        {/* Work type banner */}
        {order && (
          <div className="bg-gold/10 border border-gold/30 rounded-2xl p-4">
            <p className="text-xs text-dark-muted mb-1">Work Type</p>
            <p className="font-semibold text-gold">
              {sections.length === 0 ? 'Stitching + Maggam (legacy)' : sections.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(' + ')}
            </p>
          </div>
        )}

        {showStitching && (
          <>
            <SingleAssignSection
              title="Cutting Worker"
              subtitle="Stitching — Cutting"
              icon={<Scissors className="w-4 h-4 text-gold" />}
              current={assignments.find((a) => a.work_role === 'cutting')}
              workers={eligible('stitching')}
              onAssign={(w) => assign(w, 'cutting')}
              onUnassign={(aid) => unassign(aid, 'cutting')}
              workerName={workerName}
              busy={busy}
            />
            <SingleAssignSection
              title="Stitching Worker"
              subtitle="Stitching — Stitching"
              icon={<Scissors className="w-4 h-4 text-gold" />}
              current={assignments.find((a) => a.work_role === 'stitching')}
              workers={eligible('stitching')}
              onAssign={(w) => assign(w, 'stitching')}
              onUnassign={(aid) => unassign(aid, 'stitching')}
              workerName={workerName}
              busy={busy}
            />
          </>
        )}

        {showMaggam && (
          <MultiAssignSection
            current={assignments.filter((a) => a.work_role === 'maggam')}
            workers={eligible('maggam')}
            onAssign={(w) => assign(w, 'maggam')}
            onUnassign={(aid) => unassign(aid, 'maggam')}
            workerName={workerName}
            busy={busy}
          />
        )}

        {workers.length === 0 && (
          <p className="text-center text-sm text-dark-muted py-8">No active workers yet. Add workers from the Workers tab first.</p>
        )}

        <Button className="w-full" onClick={() => order?.customer_id ? nav(`/app/customer/${order.customer_id}`) : nav('/app/orders')}>Done</Button>
      </div>
    </div>
  );
}

function SingleAssignSection({ title, subtitle, icon, current, workers, onAssign, onUnassign, workerName, busy }: {
  title: string; subtitle: string; icon: React.ReactNode;
  current?: OrderAssignment; workers: Worker[];
  onAssign: (w: Worker) => void; onUnassign: (aid: string) => void;
  workerName: (wid: string) => Worker | undefined; busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        {icon}
        <div className="flex-1">
          <h3 className="font-semibold text-white">{title}</h3>
          <p className="text-xs text-dark-muted">{subtitle}</p>
        </div>
        {current ? <StatusBadge status={current.status} /> : <span className="text-xs text-dark-muted">Not assigned</span>}
      </div>
      {current ? (
        <div className="flex items-center gap-3 p-3 rounded-xl bg-dark-card2">
          <div className="w-9 h-9 rounded-full bg-dark-border flex items-center justify-center text-gold font-semibold">
            {workerName(current.worker_id)?.name?.charAt(0).toUpperCase() ?? '?'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-medium text-white truncate">{workerName(current.worker_id)?.name ?? 'Unknown'}</p>
            <p className="text-xs text-dark-muted">{workerName(current.worker_id)?.mobile}</p>
          </div>
          <button onClick={() => onUnassign(current.id)} disabled={busy} className="text-xs text-red-400 font-medium px-2">Remove</button>
        </div>
      ) : (
        <>
          <button onClick={() => setOpen(!open)} className="w-full text-sm text-gold font-medium py-2.5 rounded-xl border border-dashed border-gold/30 hover:bg-gold/5 transition-colors">
            {open ? 'Close' : 'Select a worker'}
          </button>
          {open && (
            <div className="mt-2 space-y-2">
              {workers.length === 0 ? (
                <p className="text-xs text-dark-muted text-center py-2">No eligible workers.</p>
              ) : (
                workers.map((w) => (
                  <button key={w.id} onClick={() => { onAssign(w); setOpen(false); }} disabled={busy} className="w-full flex items-center gap-3 p-3 rounded-xl border border-dark-border hover:bg-dark-card2 text-left transition-colors">
                    <div className="w-9 h-9 rounded-full bg-dark-card2 flex items-center justify-center text-gold font-semibold">{w.name.charAt(0).toUpperCase()}</div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-white truncate">{w.name}</p>
                      <p className="text-xs text-dark-muted">{w.mobile}</p>
                    </div>
                    <Check className="w-4 h-4 text-gold" />
                  </button>
                ))
              )}
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function MultiAssignSection({ current, workers, onAssign, onUnassign, workerName, busy }: {
  current: OrderAssignment[]; workers: Worker[];
  onAssign: (w: Worker) => void; onUnassign: (aid: string) => void;
  workerName: (wid: string) => Worker | undefined; busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const assignedIds = new Set(current.map((a) => a.worker_id));
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <Sparkles className="w-4 h-4 text-gold" />
        <div className="flex-1">
          <h3 className="font-semibold text-white">Maggam Workers</h3>
          <p className="text-xs text-dark-muted">Maggam Work — multiple workers allowed</p>
        </div>
        <span className="text-xs text-dark-muted">{current.length} assigned</span>
      </div>

      {current.length > 0 && (
        <div className="space-y-2 mb-3">
          {current.map((a) => (
            <div key={a.id} className="flex items-center gap-3 p-3 rounded-xl bg-dark-card2">
              <div className="w-9 h-9 rounded-full bg-dark-border flex items-center justify-center text-gold font-semibold">
                {workerName(a.worker_id)?.name?.charAt(0).toUpperCase() ?? '?'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-white truncate">{workerName(a.worker_id)?.name ?? 'Unknown'}</p>
                <p className="text-xs text-dark-muted">{workerName(a.worker_id)?.mobile}</p>
              </div>
              <StatusBadge status={a.status} />
              <button onClick={() => onUnassign(a.id)} disabled={busy} className="text-xs text-red-400 font-medium px-1.5"><X className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      )}

      <button onClick={() => setOpen(!open)} className="w-full text-sm text-gold font-medium py-2.5 rounded-xl border border-dashed border-gold/30 hover:bg-gold/5 transition-colors flex items-center justify-center gap-2">
        <Users className="w-4 h-4" />
        {open ? 'Close' : current.length === 0 ? 'Select workers' : 'Add more workers'}
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          {workers.length === 0 ? (
            <p className="text-xs text-dark-muted text-center py-2">No eligible workers.</p>
          ) : (
            workers.map((w) => {
              const isAssigned = assignedIds.has(w.id);
              return (
                <button
                  key={w.id}
                  onClick={() => { if (!isAssigned) onAssign(w); }}
                  disabled={busy || isAssigned}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${isAssigned ? 'border-emerald-500/30 bg-emerald-500/5 opacity-60' : 'border-dark-border hover:bg-dark-card2'}`}
                >
                  <div className="w-9 h-9 rounded-full bg-dark-card2 flex items-center justify-center text-gold font-semibold">{w.name.charAt(0).toUpperCase()}</div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-white truncate">{w.name}</p>
                    <p className="text-xs text-dark-muted">{w.mobile}</p>
                  </div>
                  {isAssigned ? <Check className="w-4 h-4 text-emerald-400" /> : <span className="text-xs text-gold font-medium">Assign</span>}
                </button>
              );
            })
          )}
        </div>
      )}
    </Card>
  );
}
