import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtDate } from '@/lib/utils';
import type { Worker, Attendance } from '@/lib/types';
import { Card, FullScreen, EmptyState, Input } from '@/components/ui';
import { useToast } from '@/components/Toast';

export default function WorkerAttendance() {
  const { id } = useParams();
  const { profile } = useAuth();
  const { show } = useToast();
  const nav = useNavigate();
  const [worker, setWorker] = useState<Worker | null>(null);
  const [records, setRecords] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [ot, setOt] = useState('0');

  async function load() {
    if (!id || !profile) return;
    const [w, a] = await Promise.all([
      supabase.from('workers').select('*').eq('id', id!).maybeSingle(),
      supabase.from('attendance').select('*').eq('worker_id', id!).order('date', { ascending: false }),
    ]);
    setWorker(w.data as Worker);
    setRecords((a.data as Attendance[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const ch = supabase.channel(`att-${id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `worker_id=eq.${id}` }, load).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, profile]);

  async function mark(status: 'present' | 'absent' | 'half_day' | 'holiday') {
    if (!id || !profile) return;
    const today = new Date().toISOString().slice(0, 10);
    const { error } = await supabase.from('attendance').upsert({
      worker_id: id, owner_id: profile.id, date: today, status, overtime_hours: Number(ot) || 0,
    }, { onConflict: 'worker_id,date' });
    if (error) { show(error.message, 'error'); return; }
    show('Attendance marked', 'success'); load();
  }

  if (loading) return <FullScreen />;
  if (!worker) return <EmptyState title="Worker not found" />;

  const now = new Date();
  const monthAtt = records.filter((a) => a.date.slice(0, 7) === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  const present = monthAtt.filter((a) => a.status === 'present').length;
  const half = monthAtt.filter((a) => a.status === 'half_day').length;
  const otTotal = monthAtt.reduce((s, a) => s + (Number(a.overtime_hours) || 0), 0);
  const baseSalary = (present + half * 0.5) * (worker.daily_wage || 0);
  const otPay = otTotal * (worker.overtime_rate || 0);

  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto pb-10">
      <header className="sticky top-0 bg-dark-card border-b border-dark-border text-white z-40">
        <div className="px-4 py-3.5 flex items-center gap-3">
          <button onClick={() => nav(-1)} className="p-1.5 -ml-1.5 rounded-lg hover:bg-dark-card2"><ArrowLeft className="w-5 h-5 text-gold" /></button>
          <p className="font-semibold">{worker.name} — Attendance</p>
        </div>
      </header>

      <div className="px-4 mt-4 space-y-4">
        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Mark Today's Attendance</h3>
          <div className="grid grid-cols-4 gap-2 mb-3">
            {(['present', 'absent', 'half_day', 'holiday'] as const).map((s) => (
              <button key={s} onClick={() => mark(s)} className="py-2.5 rounded-xl text-xs font-medium capitalize border border-dark-border hover:bg-dark-card2 hover:border-gold/30 text-white/80 transition-colors">{s.replace('_', ' ')}</button>
            ))}
          </div>
          <Input label="Overtime Hours" type="number" value={ot} onChange={setOt} placeholder="0" />
          <p className="text-xs text-dark-muted mt-2">Salary = Daily Wage + (OT hours × OT rate)</p>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">This Month Summary</h3>
          <div className="grid grid-cols-2 gap-y-3 text-sm">
            <div><span className="text-dark-muted text-xs">Present Days</span><p className="font-bold text-emerald-400">{present}</p></div>
            <div><span className="text-dark-muted text-xs">Half Days</span><p className="font-bold text-amber-400">{half}</p></div>
            <div><span className="text-dark-muted text-xs">OT Hours</span><p className="font-bold text-gold">{otTotal}</p></div>
            <div><span className="text-dark-muted text-xs">OT Pay</span><p className="font-bold text-gold">₹{otPay.toLocaleString('en-IN')}</p></div>
            <div className="col-span-2 border-t border-dark-border pt-2"><span className="text-dark-muted text-xs">Total Salary</span><p className="font-bold text-white text-lg">₹{(baseSalary + otPay).toLocaleString('en-IN')}</p></div>
          </div>
        </Card>

        <div>
          <h3 className="font-semibold text-white mb-3">Attendance History</h3>
          {records.length === 0 ? <EmptyState title="No attendance records" /> : (
            <div className="space-y-2">
              {records.map((a) => (
                <Card key={a.id} className="p-3 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-white text-sm">{fmtDate(a.date)}</p>
                    {Number(a.overtime_hours) > 0 && <p className="text-xs text-dark-muted">OT: {a.overtime_hours} hrs</p>}
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full capitalize ${a.status === 'present' ? 'bg-emerald-500/20 text-emerald-400' : a.status === 'absent' ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-400'}`}>{a.status.replace('_', ' ')}</span>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
