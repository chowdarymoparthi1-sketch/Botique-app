import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtMoney, fmtDate, todayISO } from '@/lib/utils';
import type { Order, Customer, Worker, Payment, Attendance, OrderAssignment } from '@/lib/types';
import { orderCompletionLabel } from '@/lib/workSections';
import PageHeader from '@/components/PageHeader';
import { Card, FullScreen, EmptyState } from '@/components/ui';

interface OrderWithCustomer extends Omit<Order, 'customer'> {
  customer: Customer | null;
}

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

export default function ReportsPage() {
  const { profile } = useAuth();
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<OrderWithCustomer[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [assignments, setAssignments] = useState<OrderAssignment[]>([]);
  const [tab, setTab] = useState<'overview' | 'salary' | 'balance' | 'collection'>('overview');

  useEffect(() => {
    if (!profile) return;
    async function load() {
      const [o, c, w, p, a, asg] = await Promise.all([
        supabase.from('orders').select('*, customer:customers(*)').eq('owner_id', profile!.id),
        supabase.from('customers').select('*').eq('owner_id', profile!.id),
        supabase.from('workers').select('*').eq('owner_id', profile!.id),
        supabase.from('payments').select('*').eq('owner_id', profile!.id),
        supabase.from('attendance').select('*').eq('owner_id', profile!.id),
        supabase.from('order_assignments').select('*').eq('owner_id', profile!.id),
      ]);
      setOrders((o.data as unknown as OrderWithCustomer[]) ?? []);
      setCustomers((c.data as Customer[]) ?? []);
      setWorkers((w.data as Worker[]) ?? []);
      setPayments((p.data as Payment[]) ?? []);
      setAttendance((a.data as Attendance[]) ?? []);
      setAssignments((asg.data as OrderAssignment[]) ?? []);
      setLoading(false);
    }
    load();
    const ch = supabase
      .channel('reports-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `owner_id=eq.${profile.id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments', filter: `owner_id=eq.${profile.id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `owner_id=eq.${profile.id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_assignments', filter: `owner_id=eq.${profile.id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers', filter: `owner_id=eq.${profile.id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile]);

  if (loading) return <><PageHeader title="Reports" /><FullScreen /></>;

  const today = todayISO();
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const tomorrowStr = isoDate(tomorrow);

  const weekEnd = new Date(now);
  weekEnd.setDate(now.getDate() + 7);
  const weekEndStr = isoDate(weekEnd);

  const isNotDone = (o: { status: string }) => o.status !== 'delivered' && o.status !== 'completed';
  const assignedOrderIds = new Set(assignments.map((a) => a.order_id));

  const stats = {
    totalCustomers: customers.length,
    totalOrders: orders.length,
    pending: orders.filter((o) => o.status === 'pending').length,
    completed: orders.filter((o) => o.status === 'completed').length,
    delivered: orders.filter((o) => o.status === 'delivered').length,
    assigned: orders.filter((o) => assignedOrderIds.has(o.id)).length,
    unassigned: orders.filter((o) => !assignedOrderIds.has(o.id) && isNotDone(o)).length,
    dueToday: orders.filter((o) => (o.delivery_date ?? '') === today && isNotDone(o)).length,
    dueTomorrow: orders.filter((o) => (o.delivery_date ?? '') === tomorrowStr && isNotDone(o)).length,
    dueThisWeek: orders.filter((o) => (o.delivery_date ?? '') >= today && (o.delivery_date ?? '') <= weekEndStr && isNotDone(o)).length,
    delayed: orders.filter((o) => (o.delivery_date ?? '') < today && (o.delivery_date ?? '') !== '' && isNotDone(o)).length,
  };

  const monthlyRevenue = orders.filter((o) => o.order_date.slice(0, 7) === ym).reduce((s, o) => s + (Number(o.total_amount) || 0), 0);

  // Weekly salary calculation
  const weekStart = getWeekStart(now);
  const weekStartStr = isoDate(weekStart);
  const weekEndStrSalary = isoDate(new Date(weekStart.getTime() + 6 * 86400000));

  const workerWeeklySalary = workers.map((w) => {
    const wAtt = attendance.filter((a) => a.worker_id === w.id && a.date >= weekStartStr && a.date <= weekEndStrSalary);
    const present = wAtt.filter((a) => a.status === 'present').length;
    const half = wAtt.filter((a) => a.status === 'half_day').length;
    const ot = wAtt.reduce((s, a) => s + (Number(a.overtime_hours) || 0), 0);
    const total = (present + half * 0.5) * (w.daily_wage || 0) + ot * (w.overtime_rate || 0);
    const paid = payments.filter((p) => p.worker_id === w.id && p.pay_date >= weekStartStr && p.pay_date <= weekEndStrSalary).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    return { worker: w, total, paid, remaining: total - paid, present, half, ot, weekLabel: weekLabel(weekStart) };
  });

  // Salary due tracking — all weeks with unpaid amounts
  const allWeekStarts = new Set<string>();
  attendance.forEach((a) => allWeekStarts.add(isoDate(getWeekStart(new Date(a.date)))));
  payments.forEach((p) => { if (p.from_date) allWeekStarts.add(isoDate(getWeekStart(new Date(p.from_date)))); });
  // Also include current week
  allWeekStarts.add(weekStartStr);

  const salaryDueWeeks = Array.from(allWeekStarts).sort().reverse().map((wsStr) => {
    const wsDate = new Date(wsStr);
    const weStr = isoDate(new Date(wsDate.getTime() + 6 * 86400000));
    const weekWorkers = workers.map((w) => {
      const wAtt = attendance.filter((a) => a.worker_id === w.id && a.date >= wsStr && a.date <= weStr);
      const present = wAtt.filter((a) => a.status === 'present').length;
      const half = wAtt.filter((a) => a.status === 'half_day').length;
      const ot = wAtt.reduce((s, a) => s + (Number(a.overtime_hours) || 0), 0);
      const total = (present + half * 0.5) * (w.daily_wage || 0) + ot * (w.overtime_rate || 0);
      const paid = payments.filter((p) => p.worker_id === w.id && p.pay_date >= wsStr && p.pay_date <= weStr).reduce((s, p) => s + (Number(p.amount) || 0), 0);
      return { worker: w, total, paid, remaining: total - paid };
    });
    const totalDue = weekWorkers.reduce((s, w) => s + Math.max(0, w.remaining), 0);
    const totalPaid = weekWorkers.reduce((s, w) => s + w.paid, 0);
    const totalSalary = weekWorkers.reduce((s, w) => s + w.total, 0);
    return { weekStart: wsStr, weekEnd: weStr, label: weekLabel(wsDate), workers: weekWorkers, totalDue, totalPaid, totalSalary };
  });

  const customerBalances = customers.map((c) => {
    const cOrders = orders.filter((o) => o.customer_id === c.id);
    const pending = cOrders.filter((o) => o.status !== 'delivered').length;
    const completed = cOrders.filter((o) => o.status === 'completed' || o.status === 'delivered').length;
    const balance = cOrders.reduce((s, o) => s + (Number(o.balance_amount) || 0), 0);
    return { customer: c, balance, pending, completed };
  }).filter((x) => x.balance > 0);

  const todayCollection = orders.filter((o) => o.order_date === today).reduce((s, o) => s + (Number(o.advance_amount) || 0), 0);
  const monthlyCollection = payments.filter((p) => p.pay_date.slice(0, 7) === ym).reduce((s, p) => s + (Number(p.amount) || 0), 0);

  const delayedOrders = orders.filter((o) => (o.delivery_date ?? '') < today && (o.delivery_date ?? '') !== '' && isNotDone(o));

  // Worker-wise stats
  const workerStats = workers.map((w) => {
    const wAssignments = assignments.filter((a) => a.worker_id === w.id);
    const wAssignedOrderIds = new Set(wAssignments.map((a) => a.order_id));
    const totalAssigned = wAssignments.length;
    const totalCompleted = wAssignments.filter((a) => a.status === 'completed').length;
    // Delayed: assigned on a previous day (assignment created_at < today) and order still not completed
    const totalDelayed = wAssignments.filter((a) => {
      const assignedDate = a.created_at?.slice(0, 10) ?? '';
      const order = orders.find((o) => o.id === a.order_id);
      return assignedDate < today && a.status !== 'completed' && order && isNotDone(order);
    }).length;
    return { worker: w, totalAssigned, totalCompleted, totalDelayed, wAssignedOrderIds };
  });

  const tabs = [
    { key: 'overview', label: 'Overview' }, { key: 'salary', label: 'Salary' },
    { key: 'balance', label: 'Balance' }, { key: 'collection', label: 'Collection' },
  ] as const;

  return (
    <>
      <PageHeader title="Reports" subtitle="Auto-updated insights" />
      <div className="px-5 -mt-3">
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-5 px-5">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all ${tab === t.key ? 'bg-gold text-black' : 'bg-dark-card2 text-dark-muted border border-dark-border'}`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-5 mt-4 space-y-4">
        {tab === 'overview' && (
          <>
            {stats.delayed > 0 && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 flex items-center gap-3 cursor-pointer active:scale-[0.99] transition-transform" onClick={() => nav('/app/list/delayed')}>
                <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 24 24" className="w-5 h-5 text-red-400" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" /></svg>
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-red-400 text-sm">{stats.delayed} Delayed Order{stats.delayed !== 1 ? 's' : ''}</p>
                  <p className="text-xs text-dark-muted mt-0.5">Due date passed but not yet delivered</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <StatCard label="Total Customers" value={stats.totalCustomers} color="text-gold" onClick={() => nav('/app/orders')} />
              <StatCard label="Total Orders" value={stats.totalOrders} color="text-gold" onClick={() => nav('/app/list/all')} />
              <StatCard label="Pending Orders" value={stats.pending} color="text-amber-400" onClick={() => nav('/app/list/pending')} />
              <StatCard label="Completed Orders" value={stats.completed} color="text-emerald-400" onClick={() => nav('/app/list/completed')} />
              <StatCard label="Delivered Orders" value={stats.delivered} color="text-dark-muted" onClick={() => nav('/app/list/delivered')} />
              <StatCard label="Assigned Orders" value={stats.assigned} color="text-blue-400" />
              <StatCard label="Unassigned Orders" value={stats.unassigned} color="text-orange-400" />
              <StatCard label="Delayed Orders" value={stats.delayed} color="text-red-400" onClick={() => nav('/app/list/delayed')} />
            </div>

            <Card className="p-4">
              <h3 className="font-semibold text-white mb-3">Due Date Breakdown</h3>
              <div className="space-y-2.5 text-sm">
                <DueRow label="Due Today" count={stats.dueToday} color="text-amber-400" />
                <DueRow label="Due Tomorrow" count={stats.dueTomorrow} color="text-orange-400" />
                <DueRow label="Due This Week" count={stats.dueThisWeek} color="text-blue-400" />
                <DueRow label="Delayed (Overdue)" count={stats.delayed} color="text-red-400" />
              </div>
            </Card>

            <Card className="p-4">
              <h3 className="font-semibold text-white mb-3">Monthly Revenue</h3>
              <p className="text-3xl font-bold text-gold">{fmtMoney(monthlyRevenue)}</p>
              <p className="text-xs text-dark-muted mt-1">{now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
            </Card>

            {/* Worker-wise summary with Assigned/Completed/Delayed */}
            <Card className="p-4">
              <h3 className="font-semibold text-white mb-3">Worker-wise Summary</h3>
              {workers.length === 0 ? <p className="text-sm text-dark-muted">No workers.</p> : (
                <div className="space-y-3">
                  {workerStats.map(({ worker, totalAssigned, totalCompleted, totalDelayed }) => (
                    <div key={worker.id} className="p-3 rounded-xl border border-dark-border">
                      <p className="font-medium text-white text-sm mb-2">{worker.name}</p>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="text-center p-2 rounded-lg bg-dark-card2">
                          <p className="text-lg font-bold text-blue-400">{totalAssigned}</p>
                          <p className="text-dark-muted">Total Assigned</p>
                        </div>
                        <div className="text-center p-2 rounded-lg bg-dark-card2">
                          <p className="text-lg font-bold text-emerald-400">{totalCompleted}</p>
                          <p className="text-dark-muted">Total Completed</p>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between p-2 rounded-lg bg-red-500/10">
                        <span className="text-xs text-red-400 font-medium">Delayed</span>
                        <span className="text-sm font-bold text-red-400">{totalDelayed}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {delayedOrders.length > 0 && (
              <Card className="p-4">
                <h3 className="font-semibold text-red-400 mb-3">Delayed Orders Detail</h3>
                <div className="space-y-2">
                  {delayedOrders.map((o) => (
                    <div key={o.id} className="flex items-center justify-between py-2 border-b border-dark-border last:border-0 cursor-pointer" onClick={() => nav(`/app/order/${o.id}`)}>
                      <div>
                        <p className="text-sm font-medium text-white">{o.order_no}</p>
                        <p className="text-xs text-dark-muted">{o.customer?.name ?? 'Unknown'}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-red-400 font-medium">Due: {fmtDate(o.delivery_date)}</p>
                        <p className="text-xs text-dark-muted capitalize">{o.status.replace('_', ' ')}</p>
                        {(() => { const label = orderCompletionLabel(o, assignments.filter(a => a.order_id === o.id)); return label && <p className="text-[10px] text-amber-400 mt-0.5">{label}</p>; })()}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}

        {tab === 'salary' && (
          <>
            {/* Current week salary */}
            <Card className="p-4">
              <h3 className="font-semibold text-white mb-1">Weekly Salary — This Week</h3>
              <p className="text-xs text-dark-muted mb-3">{weekLabel(weekStart)}</p>
              {workerWeeklySalary.length === 0 ? <EmptyState title="No workers" /> : (
                <div className="space-y-3">
                  {workerWeeklySalary.map(({ worker, total, paid, remaining, present, half, ot }) => (
                    <div key={worker.id} className="p-3 rounded-xl border border-dark-border">
                      <p className="font-medium text-white text-sm">{worker.name}</p>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                        <div><span className="text-dark-muted">Days</span><p className="font-semibold text-white/80">{present + half * 0.5}</p></div>
                        <div><span className="text-dark-muted">OT hrs</span><p className="font-semibold text-gold">{ot}</p></div>
                        <div><span className="text-dark-muted">Total</span><p className="font-semibold text-white/80">{fmtMoney(total)}</p></div>
                        <div><span className="text-dark-muted">Paid</span><p className="font-semibold text-emerald-400">{fmtMoney(paid)}</p></div>
                        <div><span className="text-dark-muted">Due</span><p className="font-semibold text-red-400">{fmtMoney(remaining)}</p></div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Salary Due Tracking — all weeks */}
            <Card className="p-4">
              <h3 className="font-semibold text-white mb-3">Salary History & Due Tracking</h3>
              {salaryDueWeeks.length === 0 ? <p className="text-sm text-dark-muted">No salary records.</p> : (
                <div className="space-y-3">
                  {salaryDueWeeks.map((week) => (
                    <div key={week.weekStart} className={`p-3 rounded-xl border ${week.totalDue > 0 ? 'border-red-500/30 bg-red-500/5' : 'border-dark-border'}`}>
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-sm font-medium text-white">{week.label}</p>
                        {week.totalDue > 0 ? (
                          <span className="text-xs font-bold text-red-400">Due: {fmtMoney(week.totalDue)}</span>
                        ) : (
                          <span className="text-xs font-bold text-emerald-400">Paid</span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div><span className="text-dark-muted">Salary</span><p className="font-semibold text-white/80">{fmtMoney(week.totalSalary)}</p></div>
                        <div><span className="text-dark-muted">Paid</span><p className="font-semibold text-emerald-400">{fmtMoney(week.totalPaid)}</p></div>
                        <div><span className="text-dark-muted">Due</span><p className="font-semibold text-red-400">{fmtMoney(week.totalDue)}</p></div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </>
        )}

        {tab === 'balance' && (
          <Card className="p-4">
            <h3 className="font-semibold text-white mb-3">Customer Balance Report</h3>
            {customerBalances.length === 0 ? <EmptyState title="No outstanding balances" /> : (
              <div className="space-y-3">
                {customerBalances.map(({ customer, balance, pending, completed }) => (
                  <div key={customer.id} className="p-3 rounded-xl border border-dark-border">
                    <div className="flex items-center justify-between">
                      <div><p className="font-medium text-white text-sm">{customer.name}</p><p className="text-xs text-dark-muted">{customer.mobile}</p></div>
                      <p className="font-bold text-red-400">{fmtMoney(balance)}</p>
                    </div>
                    <div className="mt-2 flex gap-3 text-xs text-dark-muted">
                      <span>{pending} pending</span><span>{completed} completed</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === 'collection' && (
          <div className="space-y-3">
            <Card className="p-5">
              <p className="text-sm text-dark-muted">Today's Collection</p>
              <p className="text-3xl font-bold text-gold mt-1">{fmtMoney(todayCollection)}</p>
              <p className="text-xs text-dark-muted mt-1">{fmtDate(today)}</p>
            </Card>
            <Card className="p-5">
              <p className="text-sm text-dark-muted">Monthly Collection (Payments)</p>
              <p className="text-3xl font-bold text-emerald-400 mt-1">{fmtMoney(monthlyCollection)}</p>
              <p className="text-xs text-dark-muted mt-1">{now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}

function StatCard({ label, value, color, onClick }: { label: string; value: string | number; color: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={`bg-dark-card rounded-2xl border border-dark-border p-4 ${onClick ? 'cursor-pointer active:scale-[0.99] transition-transform' : ''}`}>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
      <p className="text-xs text-dark-muted mt-1">{label}</p>
    </div>
  );
}

function DueRow({ label, count, color }: { label: string; count: number; color: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-dark-muted">{label}</span>
      <span className={`font-bold ${color}`}>{count}</span>
    </div>
  );
}
