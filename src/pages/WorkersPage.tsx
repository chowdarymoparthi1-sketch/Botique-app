import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Users, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { todayISO } from '@/lib/utils';
import type { Worker, OrderAssignment, Attendance } from '@/lib/types';
import PageHeader from '@/components/PageHeader';
import { Card, Button, EmptyState, FullScreen, Modal, Input, Select } from '@/components/ui';
import { useToast } from '@/components/Toast';

interface WorkerRow extends Worker {
  assignments: OrderAssignment[];
  attendance: Attendance[];
}

export default function WorkersPage() {
  const { profile } = useAuth();
  const { show } = useToast();
  const nav = useNavigate();
  const [workers, setWorkers] = useState<WorkerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<WorkerRow | null>(null);
  const today = todayISO();

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [role, setRole] = useState('stitching');
  const [joining, setJoining] = useState(today);
  const [wage, setWage] = useState('');
  const [otRate, setOtRate] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    if (!profile) return;
    const { data } = await supabase
      .from('workers')
      .select('*, assignments:order_assignments(*), attendance(*)')
      .eq('owner_id', profile.id)
      .order('name');
    setWorkers((data as unknown as WorkerRow[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    if (!profile) return;
    load();
    const ch = supabase.channel('workers-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'workers', filter: `owner_id=eq.${profile.id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile]);

  async function addWorker() {
    if (!profile || !name.trim() || !mobile.trim()) { show('Name and mobile required', 'error'); return; }
    setSaving(true);
    const { error } = await supabase.from('workers').insert({
      owner_id: profile.id, name, mobile, address, role: role as any,
      joining_date: joining, daily_wage: Number(wage) || 0, overtime_rate: Number(otRate) || 0,
    });
    setSaving(false);
    if (error) { show(error.message, 'error'); return; }
    show('Worker added', 'success');
    setName(''); setMobile(''); setAddress(''); setRole('stitching'); setWage(''); setOtRate('');
    setShowAdd(false);
    load();
  }

  async function deleteWorker(w: WorkerRow) {
    setDeletingId(w.id);
    const { error } = await supabase.from('workers').delete().eq('id', w.id);
    setDeletingId(null);
    setConfirmDelete(null);
    if (error) { show(error.message, 'error'); return; }
    show(`${w.name} removed`, 'success');
    setWorkers((prev) => prev.filter((x) => x.id !== w.id));
  }

  return (
    <>
      <PageHeader
        title="Workers"
        subtitle={`${workers.length} workers`}
        action={
          <button onClick={() => setShowAdd(true)} className="p-2 rounded-xl border border-dark-border hover:border-gold/40 transition-colors">
            <Plus className="w-5 h-5 text-gold" />
          </button>
        }
      />

      <div className="px-4 mt-4 space-y-3">
        {loading ? (
          <FullScreen />
        ) : workers.length === 0 ? (
          <EmptyState icon={<Users className="w-10 h-10" />} title="No workers yet" subtitle="Add your first worker to start assigning work." />
        ) : (
          workers.map((w) => {
            const active = w.assignments.filter((a) => a.status !== 'completed').length;
            const done   = w.assignments.filter((a) => a.status === 'completed').length;
            const att    = w.attendance.find((a) => a.date === today);
            return (
              <Card key={w.id} className="p-4">
                <div className="flex items-center gap-3">
                  <div
                    onClick={() => nav(`/app/worker/${w.id}`)}
                    className="flex items-center gap-3 flex-1 cursor-pointer min-w-0"
                  >
                    {w.photo_url ? (
                      <img src={w.photo_url} alt="" className="w-12 h-12 rounded-2xl object-cover border border-dark-border shrink-0" />
                    ) : (
                      <div className="w-12 h-12 rounded-2xl bg-dark-card2 border border-dark-border flex items-center justify-center text-gold font-bold text-lg shrink-0">
                        {w.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-white truncate">{w.name}</p>
                      <p className="text-xs text-dark-muted capitalize mt-0.5">{w.role}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {att ? (
                      <span className={`text-xs px-2 py-1 rounded-full font-medium capitalize ${att.status === 'present' ? 'bg-emerald-500/20 text-emerald-400' : att.status === 'absent' ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-400'}`}>
                        {att.status.replace('_', ' ')}
                      </span>
                    ) : (
                      <span className="text-xs px-2 py-1 rounded-full bg-dark-card2 text-dark-muted">Not marked</span>
                    )}
                    <button
                      onClick={() => setConfirmDelete(w)}
                      className="p-1.5 rounded-lg text-dark-muted hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-dark-border grid grid-cols-3 text-center">
                  <div><p className="text-lg font-bold text-gold">{active}</p><p className="text-[11px] text-dark-muted">Assigned</p></div>
                  <div><p className="text-lg font-bold text-emerald-400">{done}</p><p className="text-[11px] text-dark-muted">Done</p></div>
                  <div><p className="text-lg font-bold text-dark-muted">{w.assignments.length}</p><p className="text-[11px] text-dark-muted">Total</p></div>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Add Worker Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Worker">
        <div className="space-y-3">
          <Input label="Name" value={name} onChange={setName} placeholder="Worker name" required />
          <Input label="Mobile" value={mobile} onChange={setMobile} placeholder="10-digit number" required />
          <Input label="Address" value={address} onChange={setAddress} placeholder="Home address" />
          <Select label="Role" value={role} onChange={setRole} options={[
            { value: 'stitching', label: 'Stitching' },
            { value: 'maggam',    label: 'Maggam' },
            { value: 'both',      label: 'Both' },
          ]} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Joining Date" type="date" value={joining} onChange={setJoining} />
            <Input label="Daily Wage" type="number" value={wage} onChange={setWage} placeholder="0" />
          </div>
          <Input label="Overtime Rate / hr" type="number" value={otRate} onChange={setOtRate} placeholder="0" />
          <Button className="w-full" disabled={saving} onClick={addWorker}>{saving ? 'Saving…' : 'Add Worker'}</Button>
        </div>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Delete Worker">
        <div className="text-center py-2">
          <div className="w-14 h-14 rounded-full bg-red-500/15 flex items-center justify-center mx-auto mb-4">
            <Trash2 className="w-7 h-7 text-red-400" />
          </div>
          <p className="text-white font-semibold text-lg">{confirmDelete?.name}</p>
          <p className="text-dark-muted text-sm mt-2 mb-6">
            This will permanently remove this worker and all associated data. This action cannot be undone.
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button variant="danger" className="flex-1" disabled={deletingId === confirmDelete?.id} onClick={() => confirmDelete && deleteWorker(confirmDelete)}>
              {deletingId === confirmDelete?.id ? 'Deleting…' : 'Delete Worker'}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
