import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtDate, fmtMoney } from '@/lib/utils';
import type { Worker, Attendance, Payment } from '@/lib/types';
import { Card, FullScreen, EmptyState } from '@/components/ui';

// Monday-based week start (Sunday=0 → shift to Monday)
function getWeekStart(d: Date): Date {
  const date = new Date(d);
  const day = date.getDay();
  const offset = (day + 6) % 7; // Mon=0, Tue=1, ... Sun=6
  date.setDate(date.getDate() - offset);
  date.setHours(0, 0, 0, 0);
  return date;
}

function weekLabel(start: Date): string {
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return `Mon ${start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} – Sun ${end.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export default function WorkerAttendanceView() {
  const { profile } = useAuth();
  const [worker, setWorker] = useState<Worker | null>(null);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile?.worker_id) { setLoading(false); return; }
    async function load() {
      const [w, a, p] = await Promise.all([
        supabase.from('workers').select('*').eq('id', profile!.worker_id!).maybeSingle(),
        supabase.from('attendance').select('*').eq('worker_id', profile!.worker_id!).order('date', { ascending: false }),
        supabase.from('payments').select('*').eq('worker_id', profile!.worker_id!).order('pay_date', { ascending: false }),
      ]);
      setWorker(w.data as Worker);
      setAttendance((a.data as Attendance[]) ?? []);
      setPayments((p.data as Payment[]) ?? []);
      setLoading(false);
    }
    load();
    const ch = supabase.channel('worker-att-view')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `worker_id=eq.${profile.worker_id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments', filter: `worker_id=eq.${profile.worker_id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile]);

  if (loading) return <FullScreen label="Loading attendance…" />;
  if (!worker) return <EmptyState title="Worker profile not found" />;

  const today = new Date().toISOString().slice(0, 10);
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const todayAtt = attendance.find((a) => a.date === today);
  const monthAtt = attendance.filter((a) => a.date.slice(0, 7) === ym);
  const presentDays = monthAtt.filter((a) => a.status === 'present').length;
  const halfDays = monthAtt.filter((a) => a.status === 'half_day').length;
  const totalWorkingDays = presentDays + halfDays * 0.5;
  const otTotal = monthAtt.reduce((s, a) => s + (Number(a.overtime_hours) || 0), 0);

  // Weekly salary calculation
  const weekStart = getWeekStart(now);
  const weekStartStr = isoDate(weekStart);
  const weekEndStr = isoDate(new Date(weekStart.getTime() + 6 * 86400000));
  const weekAtt = attendance.filter((a) => a.date >= weekStartStr && a.date <= weekEndStr);
  const weekPresent = weekAtt.filter((a) => a.status === 'present').length;
  const weekHalf = weekAtt.filter((a) => a.status === 'half_day').length;
  const weekOt = weekAtt.reduce((s, a) => s + (Number(a.overtime_hours) || 0), 0);
  const weekBase = (weekPresent + weekHalf * 0.5) * (worker.daily_wage || 0);
  const weekOtPay = weekOt * (worker.overtime_rate || 0);
  const weekTotal = weekBase + weekOtPay;
  const weekPaid = payments.filter((p) => p.pay_date >= weekStartStr && p.pay_date <= weekEndStr).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const weekRemaining = weekTotal - weekPaid;

  // Salary history — all weeks
  const allWeekStarts = new Set<string>();
  attendance.forEach((a) => allWeekStarts.add(isoDate(getWeekStart(new Date(a.date)))));
  payments.forEach((p) => { if (p.from_date) allWeekStarts.add(isoDate(getWeekStart(new Date(p.from_date)))); });
  allWeekStarts.add(weekStartStr);

  const salaryHistory = Array.from(allWeekStarts).sort().reverse().map((wsStr) => {
    const wsDate = new Date(wsStr);
    const weStr = isoDate(new Date(wsDate.getTime() + 6 * 86400000));
    const wAtt = attendance.filter((a) => a.date >= wsStr && a.date <= weStr);
    const present = wAtt.filter((a) => a.status === 'present').length;
    const half = wAtt.filter((a) => a.status === 'half_day').length;
    const ot = wAtt.reduce((s, a) => s + (Number(a.overtime_hours) || 0), 0);
    const total = (present + half * 0.5) * (worker.daily_wage || 0) + ot * (worker.overtime_rate || 0);
    const paid = payments.filter((p) => p.pay_date >= wsStr && p.pay_date <= weStr).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    return { weekStart: wsStr, weekEnd: weStr, label: weekLabel(wsDate), present, half, ot, total, paid, remaining: total - paid, attRecords: wAtt };
  });

  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const calDays: (Attendance | null)[] = [];
  for (let i = 0; i < firstDay; i++) calDays.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${ym}-${String(d).padStart(2, '0')}`;
    calDays.push(attendance.find((a) => a.date === ds) ?? null);
  }

  return (
    <div className="px-5 pt-4 space-y-4">
      <Card className="p-4">
        <h3 className="font-semibold text-white mb-3">Today's Attendance</h3>
        {todayAtt ? (
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-dark-muted">{fmtDate(today)}</p>
              <p className="text-lg font-semibold capitalize text-white">{todayAtt.status.replace('_', ' ')}</p>
            </div>
            {Number(todayAtt.overtime_hours) > 0 && (
              <p className="text-sm text-gold font-medium">OT: {todayAtt.overtime_hours} hrs</p>
            )}
          </div>
        ) : (
          <p className="text-sm text-dark-muted">Not yet marked by owner.</p>
        )}
      </Card>

      {/* Weekly salary */}
      <Card className="p-4">
        <h3 className="font-semibold text-white mb-1">Weekly Salary — This Week</h3>
        <p className="text-xs text-dark-muted mb-3">{weekLabel(weekStart)}</p>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between"><span className="text-dark-muted">Base ({weekPresent + weekHalf * 0.5} days)</span><span className="text-white/80">{fmtMoney(weekBase)}</span></div>
          <div className="flex justify-between"><span className="text-dark-muted">OT Pay ({weekOt} hrs)</span><span className="text-white/80">{fmtMoney(weekOtPay)}</span></div>
          <div className="border-t border-dark-border pt-2 flex justify-between"><span className="text-white font-medium">Total</span><span className="font-bold text-white">{fmtMoney(weekTotal)}</span></div>
          <div className="flex justify-between"><span className="text-emerald-400">Paid</span><span className="text-emerald-400">{fmtMoney(weekPaid)}</span></div>
          <div className="flex justify-between"><span className="text-red-400 font-medium">Due</span><span className="font-bold text-red-400">{fmtMoney(weekRemaining)}</span></div>
        </div>
      </Card>

      {/* Monthly summary */}
      <Card className="p-4">
        <h3 className="font-semibold text-white mb-3">Monthly Summary — {now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h3>
        <div className="grid grid-cols-2 gap-y-3 text-sm">
          <div><span className="text-dark-muted text-xs">Working Days</span><p className="font-bold text-emerald-400">{totalWorkingDays}</p></div>
          <div><span className="text-dark-muted text-xs">Daily Wage</span><p className="font-bold text-white/80">{fmtMoney(worker.daily_wage)}</p></div>
          <div><span className="text-dark-muted text-xs">Overtime Hours</span><p className="font-bold text-gold">{otTotal} hrs</p></div>
          <div><span className="text-dark-muted text-xs">OT Rate / hr</span><p className="font-bold text-white/80">{fmtMoney(worker.overtime_rate)}</p></div>
        </div>
      </Card>

      {/* Salary history with attendance */}
      <Card className="p-4">
        <h3 className="font-semibold text-white mb-3">Salary History & Pending</h3>
        {salaryHistory.length === 0 ? <p className="text-sm text-dark-muted">No salary records.</p> : (
          <div className="space-y-3">
            {salaryHistory.map((week) => (
              <div key={week.weekStart} className={`p-3 rounded-xl border ${week.remaining > 0 ? 'border-red-500/30 bg-red-500/5' : 'border-dark-border'}`}>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-medium text-white">{week.label}</p>
                  {week.remaining > 0 ? (
                    <span className="text-xs font-bold text-red-400">Due: {fmtMoney(week.remaining)}</span>
                  ) : (
                    <span className="text-xs font-bold text-emerald-400">Paid</span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div><span className="text-dark-muted">Salary</span><p className="font-semibold text-white/80">{fmtMoney(week.total)}</p></div>
                  <div><span className="text-dark-muted">Paid</span><p className="font-semibold text-emerald-400">{fmtMoney(week.paid)}</p></div>
                  <div><span className="text-dark-muted">Days/OT</span><p className="font-semibold text-white/80">{week.present + week.half * 0.5}d / {week.ot}h</p></div>
                </div>
                {week.attRecords.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-dark-border">
                    <p className="text-xs text-dark-muted mb-1">Attendance used:</p>
                    <div className="flex flex-wrap gap-1">
                      {week.attRecords.map((a) => (
                        <span key={a.id} className={`text-[10px] px-1.5 py-0.5 rounded capitalize ${a.status === 'present' ? 'bg-emerald-500/20 text-emerald-400' : a.status === 'absent' ? 'bg-red-500/20 text-red-400' : a.status === 'half_day' ? 'bg-amber-500/20 text-amber-400' : 'bg-dark-card2 text-dark-muted'}`}>
                          {fmtDate(a.date).split(' ').slice(0, 2).join(' ')} · {a.status.replace('_', ' ')}
                          {Number(a.overtime_hours) > 0 && ` · ${a.overtime_hours}h OT`}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Calendar */}
      <Card className="p-4">
        <h3 className="font-semibold text-white mb-3">Attendance Calendar</h3>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-dark-muted mb-1">{['S','M','T','W','T','F','S'].map((d, i) => <span key={i}>{d}</span>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {calDays.map((a, i) => {
            if (!a) return <div key={i} />;
            const day = i - firstDay + 1;
            const bg = a.status === 'present' ? 'bg-emerald-500/20 text-emerald-400' : a.status === 'absent' ? 'bg-red-500/20 text-red-400' : a.status === 'half_day' ? 'bg-amber-500/20 text-amber-400' : a.status === 'holiday' ? 'bg-dark-card2 text-dark-muted' : 'bg-dark-card2 text-dark-muted';
            return <div key={i} className={`aspect-square rounded-lg flex items-center justify-center text-xs font-medium ${bg}`}>{day}</div>;
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-[10px] text-dark-muted">
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-500/20" /> Present</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-500/20" /> Absent</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-amber-500/20" /> Half</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-dark-card2" /> Holiday</span>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="font-semibold text-white mb-3">Payment History</h3>
        {payments.length === 0 ? (
          <p className="text-sm text-dark-muted">No payments recorded.</p>
        ) : (
          <div className="space-y-2">
            {payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-2 border-b border-dark-border last:border-0">
                <div><p className="text-sm font-medium text-white">{fmtMoney(Number(p.amount))}</p><p className="text-xs text-dark-muted">{fmtDate(p.pay_date)}</p></div>
                {p.notes && <p className="text-xs text-dark-muted">{p.notes}</p>}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
