import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Phone, MapPin, Calendar, IndianRupee, Plus, Pencil } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtMoney, fmtDate, todayISO } from '@/lib/utils';
import type { Worker, OrderAssignment, Order, Attendance, Payment } from '@/lib/types';
import { Card, StatusBadge, FullScreen, EmptyState, Button, Input, Modal, Select } from '@/components/ui';
import { useToast } from '@/components/Toast';

interface AssignmentRow extends OrderAssignment { order: Order | null; }

export default function WorkerProfile() {
  const { id } = useParams();
  const { profile } = useAuth();
  const { show } = useToast();
  const nav = useNavigate();
  const [worker, setWorker] = useState<Worker | null>(null);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPay, setShowPay] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [showEdit, setShowEdit] = useState(false);
  const today = todayISO();

  const [eName, setEName] = useState(''); const [eRole, setERole] = useState('stitching');
  const [eWage, setEWage] = useState(''); const [eOtRate, setEOtRate] = useState('');
  const [eHolder, setEHolder] = useState(''); const [eBankName, setEBankName] = useState('');
  const [eBank, setEBank] = useState(''); const [eIfsc, setEIfsc] = useState('');
  const [eUpi, setEUpi] = useState(''); const [eStatus, setEStatus] = useState('active');
  const [eMobile, setEMobile] = useState(''); const [savingEdit, setSavingEdit] = useState(false);

  async function load() {
    if (!id || !profile) return;
    const [w, a, att, p] = await Promise.all([
      supabase.from('workers').select('*').eq('id', id!).maybeSingle(),
      supabase.from('order_assignments').select('*, order:orders(*)').eq('worker_id', id!),
      supabase.from('attendance').select('*').eq('worker_id', id!).order('date', { ascending: false }),
      supabase.from('payments').select('*').eq('worker_id', id!).order('pay_date', { ascending: false }),
    ]);
    setWorker(w.data as Worker);
    setAssignments((a.data as unknown as AssignmentRow[]) ?? []);
    setAttendance((att.data as Attendance[]) ?? []);
    setPayments((p.data as Payment[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const ch = supabase.channel(`worker-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_assignments' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `worker_id=eq.${id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments', filter: `worker_id=eq.${id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, profile]);

  function openEdit() {
    if (!worker) return;
    setEName(worker.name); setERole(worker.role); setEWage(String(worker.daily_wage ?? ''));
    setEOtRate(String(worker.overtime_rate ?? ''));
    setEHolder(worker.bank_holder_name || ''); setEBankName(worker.bank_name || '');
    setEBank(worker.bank_account || '');
    setEIfsc(worker.ifsc || ''); setEUpi(worker.upi_id || ''); setEStatus(worker.status || 'active');
    setEMobile(worker.mobile || ''); setShowEdit(true);
  }

  async function saveEdit() {
    if (!id || !worker) return;
    setSavingEdit(true);
    const { error } = await supabase.from('workers').update({
      name: eName, role: eRole as any, mobile: eMobile,
      daily_wage: Number(eWage) || 0, overtime_rate: Number(eOtRate) || 0,
      bank_holder_name: eHolder, bank_name: eBankName,
      bank_account: eBank, ifsc: eIfsc, upi_id: eUpi, status: eStatus as any,
    }).eq('id', id);
    setSavingEdit(false);
    if (error) { show(error.message, 'error'); return; }
    show('Worker updated', 'success'); setShowEdit(false); load();
  }

  async function markAttendance(status: 'present' | 'absent' | 'half_day' | 'holiday', ot: number) {
    if (!id || !profile) return;
    const { error } = await supabase.from('attendance').upsert({
      worker_id: id, owner_id: profile.id, date: today, status, overtime_hours: ot,
    }, { onConflict: 'worker_id,date' });
    if (error) { show(error.message, 'error'); return; }
    show('Attendance marked', 'success'); load();
  }

  async function recordPayment() {
    if (!id || !profile || !payAmount) { show('Enter amount', 'error'); return; }
    const { error } = await supabase.from('payments').insert({
      worker_id: id, owner_id: profile.id, amount: Number(payAmount), pay_date: today, notes: payNotes,
    });
    if (error) { show(error.message, 'error'); return; }
    show('Payment recorded', 'success'); setPayAmount(''); setPayNotes(''); setShowPay(false); load();
  }

  if (loading) return <FullScreen />;
  if (!worker) return <EmptyState title="Worker not found" />;

  const now = new Date();
  const monthAtt = attendance.filter((a) => a.date.slice(0, 7) === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  const presentDays = monthAtt.filter((a) => a.status === 'present').length;
  const halfDays = monthAtt.filter((a) => a.status === 'half_day').length;
  const otTotal = monthAtt.reduce((s, a) => s + (Number(a.overtime_hours) || 0), 0);
  const baseSalary = (presentDays + halfDays * 0.5) * (worker.daily_wage || 0);
  const otPay = otTotal * (worker.overtime_rate || 0);
  const totalSalary = baseSalary + otPay;
  const paidThisMonth = payments.filter((p) => p.pay_date.slice(0, 7) === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const remaining = totalSalary - paidThisMonth;

  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const calDays: (Attendance | null)[] = [];
  for (let i = 0; i < firstDay; i++) calDays.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    calDays.push(attendance.find((a) => a.date === ds) ?? null);
  }

  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto pb-10">
      <header className="sticky top-0 bg-dark-card border-b border-dark-border text-white z-40">
        <div className="px-4 py-3.5 flex items-center gap-3">
          <button onClick={() => nav(-1)} className="p-1.5 -ml-1.5 rounded-lg hover:bg-dark-card2"><ArrowLeft className="w-5 h-5 text-gold" /></button>
          <p className="font-semibold">Worker Profile</p>
          <button onClick={openEdit} className="ml-auto p-2 rounded-lg hover:bg-dark-card2"><Pencil className="w-4 h-4 text-gold" /></button>
          <button onClick={() => nav(`/app/worker/${id}/attendance`)} className="p-2 rounded-lg hover:bg-dark-card2"><Calendar className="w-5 h-5 text-gold" /></button>
        </div>
      </header>

      <div className="px-4 mt-4 space-y-4">
        <Card className="p-5">
          <div className="flex items-center gap-4">
            {worker.photo_url ? (
              <img src={worker.photo_url} alt="" className="w-16 h-16 rounded-2xl object-cover border border-dark-border" />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-dark-card2 flex items-center justify-center text-gold text-2xl font-bold">{worker.name.charAt(0).toUpperCase()}</div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-lg font-bold text-white truncate">{worker.name}</p>
              <p className="text-sm text-dark-muted flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {worker.mobile}</p>
              <p className="text-xs text-dark-muted capitalize mt-0.5">{worker.role} · Joined {fmtDate(worker.joining_date)}</p>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${worker.status === 'active' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-dark-card2 text-dark-muted'}`}>{worker.status || 'active'}</span>
          </div>
          {worker.address && <p className="mt-3 pt-3 border-t border-dark-border text-sm text-white/80 flex items-start gap-1.5"><MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-dark-muted" /> {worker.address}</p>}
        </Card>

        {/* 1. Assigned Orders */}
        <div>
          <h3 className="font-semibold text-white mb-3">Assigned Orders</h3>
          {assignments.length === 0 ? <p className="text-sm text-dark-muted py-4 text-center">No orders assigned.</p> : (
            <div className="space-y-2">
              {assignments.map((a) => (
                <Card key={a.id} className="p-3" onClick={() => nav(`/app/order/${a.order_id}`)}>
                  <div className="flex items-center justify-between">
                    <div><p className="font-medium text-white text-sm">{a.order?.order_no}</p><p className="text-xs text-dark-muted">Delivery {fmtDate(a.order?.delivery_date)}</p></div>
                    <StatusBadge status={a.status} />
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* 2. Attendance */}
        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Attendance — {now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h3>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-dark-muted mb-1">{['S','M','T','W','T','F','S'].map((d, i) => <span key={i}>{d}</span>)}</div>
          <div className="grid grid-cols-7 gap-1">
            {calDays.map((a, i) => {
              if (!a) return <div key={i} />;
              const day = i - firstDay + 1;
              const bg = a.status === 'present' ? 'bg-emerald-500/20 text-emerald-400' : a.status === 'absent' ? 'bg-red-500/20 text-red-400' : a.status === 'half_day' ? 'bg-amber-500/20 text-amber-400' : a.status === 'holiday' ? 'bg-dark-card2 text-dark-muted' : 'bg-dark-card2 text-dark-muted';
              return <div key={i} className={`aspect-square rounded-lg flex items-center justify-center text-xs font-medium ${bg}`}>{day}</div>;
            })}
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Mark Today's Attendance</h3>
          <div className="grid grid-cols-4 gap-2">
            {(['present', 'absent', 'half_day', 'holiday'] as const).map((s) => (
              <button key={s} onClick={() => markAttendance(s, 0)} className="py-2.5 rounded-xl text-xs font-medium capitalize border border-dark-border hover:bg-dark-card2 hover:border-gold/30 text-white/80 transition-colors">{s.replace('_', ' ')}</button>
            ))}
          </div>
        </Card>

        {/* 3. Salary & Bank Details */}
        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Salary & Bank Details</h3>
          <div className="grid grid-cols-2 gap-y-2.5 text-sm">
            <Detail label="Daily Wage" value={fmtMoney(worker.daily_wage)} />
            <Detail label="OT Rate / hr" value={fmtMoney(worker.overtime_rate)} />
            <Detail label="Holder Name" value={worker.bank_holder_name || '-'} />
            <Detail label="Bank Name" value={worker.bank_name || '-'} />
            <Detail label="Bank A/C" value={worker.bank_account || '-'} />
            <Detail label="IFSC" value={worker.ifsc || '-'} />
            <Detail label="UPI ID" value={worker.upi_id || '-'} />
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-white">This Month Salary</h3>
            <Button size="sm" variant="secondary" onClick={() => setShowPay(true)}><Plus className="w-3.5 h-3.5 inline mr-1" /> Pay</Button>
          </div>
          <div className="space-y-2 text-sm">
            <Row label={`Base (${presentDays}P + ${halfDays}H days)`} value={fmtMoney(baseSalary)} />
            <Row label={`Overtime (${otTotal} hrs)`} value={fmtMoney(otPay)} />
            <div className="border-t border-dark-border pt-2">
              <Row label="Total Salary" value={fmtMoney(totalSalary)} bold />
              <Row label="Paid" value={fmtMoney(paidThisMonth)} color="text-emerald-400" />
              <Row label="Remaining" value={fmtMoney(remaining)} bold color="text-red-400" />
            </div>
          </div>
        </Card>

        <div>
          <h3 className="font-semibold text-white mb-3">Payment History</h3>
          {payments.length === 0 ? <p className="text-sm text-dark-muted py-4 text-center">No payments recorded.</p> : (
            <div className="space-y-2">
              {payments.map((p) => (
                <Card key={p.id} className="p-3 flex items-center justify-between">
                  <div><p className="font-medium text-white text-sm">{fmtMoney(p.amount)}</p><p className="text-xs text-dark-muted">{fmtDate(p.pay_date)}</p></div>
                  {p.notes && <p className="text-xs text-dark-muted">{p.notes}</p>}
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal open={showPay} onClose={() => setShowPay(false)} title="Record Payment">
        <div className="space-y-3">
          <Input label="Amount" type="number" value={payAmount} onChange={setPayAmount} placeholder="0" required />
          <Input label="Notes" value={payNotes} onChange={setPayNotes} placeholder="Optional" />
          <Button className="w-full" onClick={recordPayment}>Record Payment</Button>
        </div>
      </Modal>

      <Modal open={showEdit} onClose={() => setShowEdit(false)} title="Edit Worker">
        <div className="space-y-3">
          <Input label="Name" value={eName} onChange={setEName} required />
          <Input label="Mobile" value={eMobile} onChange={setEMobile} required />
          <Select label="Role" value={eRole} onChange={setERole} options={[{ value: 'stitching', label: 'Stitching' }, { value: 'maggam', label: 'Maggam' }, { value: 'both', label: 'Both' }]} />
          <Select label="Status" value={eStatus} onChange={setEStatus} options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Daily Wage" type="number" value={eWage} onChange={setEWage} placeholder="0" />
            <Input label="OT Rate / hr" type="number" value={eOtRate} onChange={setEOtRate} placeholder="0" />
          </div>
          <Input label="Account Holder Name" value={eHolder} onChange={setEHolder} placeholder="Name as per bank" />
          <Input label="Bank Name" value={eBankName} onChange={setEBankName} placeholder="e.g. SBI, HDFC" />
          <Input label="Bank Account" value={eBank} onChange={setEBank} placeholder="Account number" />
          <Input label="IFSC" value={eIfsc} onChange={setEIfsc} placeholder="IFSC code" />
          <Input label="UPI ID" value={eUpi} onChange={setEUpi} placeholder="name@bank" />
          <Button className="w-full" disabled={savingEdit} onClick={saveEdit}>{savingEdit ? 'Saving…' : 'Save Changes'}</Button>
        </div>
      </Modal>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><span className="text-dark-muted text-xs">{label}</span><p className="text-white/80 font-medium">{value}</p></div>;
}
function Row({ label, value, bold, color }: { label: string; value: string; bold?: boolean; color?: string }) {
  return <div className="flex justify-between"><span className="text-dark-muted">{label}</span><span className={`${bold ? 'font-bold' : 'font-medium'} ${color ?? 'text-white/80'}`}>{value}</span></div>;
}
