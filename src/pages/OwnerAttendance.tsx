import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtDate, todayISO } from '@/lib/utils';
import type { Worker, Attendance } from '@/lib/types';
import PageHeader from '@/components/PageHeader';
import { Card, FullScreen, EmptyState, StatusBadge } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { Check, X, Clock, CalendarOff } from 'lucide-react';

export default function OwnerAttendance() {
  const { profile } = useAuth();
  const { show } = useToast();
  const [loading, setLoading] = useState(true);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [records, setRecords] = useState<Record<string, Attendance>>({});
  const [otInputs, setOtInputs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    const [w, a] = await Promise.all([
      supabase.from('workers').select('*').eq('owner_id', profile.id).eq('status', 'active').order('name'),
      supabase.from('attendance').select('*').eq('owner_id', profile.id).eq('date', selectedDate),
    ]);
    setWorkers((w.data as Worker[]) ?? []);
    const map: Record<string, Attendance> = {};
    (a.data as Attendance[])?.forEach((rec) => { map[rec.worker_id] = rec; });
    setRecords(map);
    setOtInputs({});
    setLoading(false);
  }, [profile, selectedDate]);

  useEffect(() => {
    load();
  }, [load]);

  async function mark(worker: Worker, status: 'present' | 'absent' | 'half_day' | 'holiday') {
    if (!profile) return;
    setBusy(worker.id);
    const existing = records[worker.id];
    const otHours = Number(otInputs[worker.id]) || Number(existing?.overtime_hours) || 0;
    if (existing) {
      const { error } = await supabase.from('attendance').update({ status, overtime_hours: otHours }).eq('id', existing.id);
      if (error) { show(error.message, 'error'); setBusy(null); return; }
    } else {
      const { error } = await supabase.from('attendance').insert({
        owner_id: profile.id,
        worker_id: worker.id,
        date: selectedDate,
        status,
        overtime_hours: otHours,
      });
      if (error) { show(error.message, 'error'); setBusy(null); return; }
    }
    setRecords({
      ...records,
      [worker.id]: {
        ...records[worker.id],
        worker_id: worker.id,
        owner_id: profile.id,
        date: selectedDate,
        status,
        overtime_hours: otHours,
        id: existing?.id ?? '',
        created_at: existing?.created_at ?? '',
      },
    });
    show(`${worker.name} marked ${status.replace('_', ' ')}`, 'success');
    setBusy(null);
  }

  async function saveOT(worker: Worker) {
    if (!profile) return;
    const otHours = Number(otInputs[worker.id]) || 0;
    const existing = records[worker.id];
    setBusy(worker.id);
    if (existing) {
      const { error } = await supabase.from('attendance').update({ overtime_hours: otHours }).eq('id', existing.id);
      if (error) { show(error.message, 'error'); setBusy(null); return; }
      setRecords({ ...records, [worker.id]: { ...existing, overtime_hours: otHours } });
    } else {
      const { data, error } = await supabase.from('attendance').insert({
        owner_id: profile.id,
        worker_id: worker.id,
        date: selectedDate,
        status: 'present',
        overtime_hours: otHours,
      }).select().maybeSingle();
      if (error) { show(error.message, 'error'); setBusy(null); return; }
      if (data) setRecords({ ...records, [worker.id]: data as Attendance });
    }
    show(`${worker.name} OT saved: ${otHours} hrs`, 'success');
    setBusy(null);
  }

  return (
    <>
      <PageHeader title="Attendance" subtitle={fmtDate(selectedDate)} />

      {/* Single date selector at top */}
      <div className="px-4 mt-4">
        <label className="block text-sm font-medium text-dark-muted mb-1.5">Select Date</label>
        <input
          type="date"
          value={selectedDate}
          max={todayISO()}
          onChange={(e) => { setLoading(true); setSelectedDate(e.target.value); }}
          className="w-full px-4 py-3 rounded-xl border border-dark-border bg-dark-card2 focus:border-gold focus:ring-1 focus:ring-gold/30 outline-none transition-all text-sm text-white"
        />
      </div>

      <div className="px-4 mt-4 space-y-3">
        {loading ? (
          <FullScreen />
        ) : workers.length === 0 ? (
          <EmptyState title="No active workers" subtitle="Add workers to mark attendance." />
        ) : (
          workers.map((w) => {
            const rec = records[w.id];
            const isBusy = busy === w.id;
            const otValue = otInputs[w.id] !== undefined ? otInputs[w.id] : String(rec?.overtime_hours ?? 0);
            return (
              <Card key={w.id} className="p-4">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-dark-card2 flex items-center justify-center text-gold font-bold">
                    {w.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-white truncate">{w.name}</p>
                    <p className="text-xs text-dark-muted capitalize">{w.role}</p>
                  </div>
                  {rec && <StatusBadge status={rec.status} />}
                </div>

                <div className="grid grid-cols-4 gap-2 mb-3">
                  <AttBtn icon={<Check className="w-4 h-4" />} label="Present" active={rec?.status === 'present'} loading={isBusy} onClick={() => mark(w, 'present')} color="emerald" />
                  <AttBtn icon={<X className="w-4 h-4" />} label="Absent" active={rec?.status === 'absent'} loading={isBusy} onClick={() => mark(w, 'absent')} color="red" />
                  <AttBtn icon={<Clock className="w-4 h-4" />} label="Half" active={rec?.status === 'half_day'} loading={isBusy} onClick={() => mark(w, 'half_day')} color="amber" />
                  <AttBtn icon={<CalendarOff className="w-4 h-4" />} label="Holiday" active={rec?.status === 'holiday'} loading={isBusy} onClick={() => mark(w, 'holiday')} color="gray" />
                </div>

                {/* OT Hours */}
                <div className="flex items-center gap-2 pt-3 border-t border-dark-border">
                  <label className="text-xs text-dark-muted shrink-0">OT Hours</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.5"
                    value={otValue}
                    onChange={(e) => setOtInputs({ ...otInputs, [w.id]: e.target.value })}
                    placeholder="0"
                    className="flex-1 px-3 py-2 rounded-lg border border-dark-border bg-dark-card2 focus:border-gold focus:ring-1 focus:ring-gold/30 outline-none text-sm text-white w-20"
                  />
                  <button
                    onClick={() => saveOT(w)}
                    disabled={isBusy}
                    className="px-3 py-2 rounded-lg bg-gold/10 text-gold text-xs font-semibold border border-gold/30 hover:bg-gold/20 transition-colors disabled:opacity-50"
                  >
                    Save OT
                  </button>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}

function AttBtn({ icon, label, active, loading, onClick, color }: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  loading: boolean;
  onClick: () => void;
  color: 'emerald' | 'red' | 'amber' | 'gray';
}) {
  const activeColors: Record<string, string> = {
    emerald: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
    red: 'bg-red-500/20 text-red-400 border-red-500/40',
    amber: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
    gray: 'bg-dark-card2 text-dark-muted border-dark-border',
  };
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={`flex flex-col items-center gap-1 py-2.5 rounded-xl border text-xs font-medium transition-all disabled:opacity-50 ${active ? activeColors[color] : 'bg-dark-card2 text-dark-muted border-dark-border hover:border-gold/30'}`}
    >
      {icon}
      {label}
    </button>
  );
}
