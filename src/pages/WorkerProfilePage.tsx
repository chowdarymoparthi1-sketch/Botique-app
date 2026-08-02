import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Phone, Pencil, Banknote } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtMoney, fmtDate } from '@/lib/utils';
import type { Worker, OrderAssignment } from '@/lib/types';
import { Card, FullScreen, EmptyState, Button, Modal, Input } from '@/components/ui';
import { useToast } from '@/components/Toast';

export default function WorkerProfilePage() {
  const { profile, signOut } = useAuth();
  const { show } = useToast();
  const nav = useNavigate();
  const [worker, setWorker] = useState<Worker | null>(null);
  const [assignments, setAssignments] = useState<OrderAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showBankEdit, setShowBankEdit] = useState(false);

  const [bHolder, setBHolder] = useState('');
  const [bBank, setBBank] = useState('');
  const [bAccount, setBAccount] = useState('');
  const [bIfsc, setBIfsc] = useState('');
  const [bUpi, setBUpi] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile?.worker_id) { setLoading(false); return; }
    async function load() {
      const [w, a] = await Promise.all([
        supabase.from('workers').select('*').eq('id', profile!.worker_id!).maybeSingle(),
        supabase.from('order_assignments').select('*').eq('worker_id', profile!.worker_id!),
      ]);
      setWorker(w.data as Worker);
      setAssignments((a.data as OrderAssignment[]) ?? []);
      setLoading(false);
    }
    load();
  }, [profile]);

  if (loading) return <FullScreen />;
  if (!worker) return <EmptyState title="Worker profile not found" />;

  const pending = assignments.filter((a) => a.status !== 'completed').length;
  const completed = assignments.filter((a) => a.status === 'completed').length;

  function openBankEdit() {
    setBHolder(worker?.bank_holder_name ?? '');
    setBBank(worker?.bank_name ?? '');
    setBAccount(worker?.bank_account ?? '');
    setBIfsc(worker?.ifsc ?? '');
    setBUpi(worker?.upi_id ?? '');
    setShowBankEdit(true);
  }

  async function saveBankDetails() {
    if (!profile?.worker_id) return;
    setSaving(true);
    const { error } = await supabase.from('workers').update({
      bank_holder_name: bHolder,
      bank_name: bBank,
      bank_account: bAccount,
      ifsc: bIfsc,
      upi_id: bUpi,
    }).eq('id', profile.worker_id);
    setSaving(false);
    if (error) { show(error.message, 'error'); return; }
    setWorker({ ...worker!, bank_holder_name: bHolder, bank_name: bBank, bank_account: bAccount, ifsc: bIfsc, upi_id: bUpi });
    show('Bank details saved', 'success');
    setShowBankEdit(false);
  }

  return (
    <div className="px-5 pt-4 space-y-4">
      <Card className="p-5 text-center">
        {worker.photo_url ? (
          <img src={worker.photo_url} alt="" className="w-20 h-20 rounded-3xl object-cover mx-auto" />
        ) : (
          <div className="w-20 h-20 rounded-3xl bg-dark-card2 flex items-center justify-center text-gold text-2xl font-bold mx-auto">
            {worker.name.charAt(0).toUpperCase()}
          </div>
        )}
        <p className="font-bold text-white mt-3">{worker.name}</p>
        <p className="text-sm text-dark-muted flex items-center justify-center gap-1 mt-1"><Phone className="w-3.5 h-3.5" /> {worker.mobile}</p>
        <p className="text-xs text-dark-muted capitalize mt-0.5">{worker.role} Worker</p>
        <span className={`inline-block mt-2 px-2.5 py-1 rounded-full text-xs font-medium capitalize ${worker.status === 'active' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-dark-card2 text-dark-muted'}`}>
          {worker.status || 'active'}
        </span>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 text-center">
          <p className="text-2xl font-bold text-gold">{pending}</p>
          <p className="text-xs text-dark-muted mt-1">Pending Orders</p>
        </Card>
        <Card className="p-4 text-center">
          <p className="text-2xl font-bold text-emerald-400">{completed}</p>
          <p className="text-xs text-dark-muted mt-1">Completed Orders</p>
        </Card>
      </div>

      <Card className="p-4">
        <h3 className="font-semibold text-white mb-3">Personal Details</h3>
        <div className="space-y-2.5 text-sm">
          <Detail label="Worker Type" value={worker.role.charAt(0).toUpperCase() + worker.role.slice(1)} />
          <Detail label="Mobile Number" value={worker.mobile} />
          <Detail label="Joining Date" value={fmtDate(worker.joining_date)} />
        </div>
      </Card>

      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-white flex items-center gap-2">
            <Banknote className="w-4 h-4 text-gold" /> Bank Details
          </h3>
          <button onClick={openBankEdit} className="p-2 rounded-lg border border-dark-border hover:border-gold/40 transition-colors">
            <Pencil className="w-4 h-4 text-gold" />
          </button>
        </div>
        <div className="space-y-2.5 text-sm">
          <Detail label="Account Holder Name" value={worker.bank_holder_name || '-'} />
          <Detail label="Bank Name" value={worker.bank_name || '-'} />
          <Detail label="Account Number" value={worker.bank_account || '-'} />
          <Detail label="IFSC Code" value={worker.ifsc || '-'} />
          <Detail label="UPI ID" value={worker.upi_id || '-'} />
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="font-semibold text-white mb-3">Wage Details</h3>
        <div className="space-y-2.5 text-sm">
          <Detail label="Daily Wage" value={fmtMoney(worker.daily_wage)} />
          <Detail label="Overtime Rate / hr" value={fmtMoney(worker.overtime_rate)} />
        </div>
      </Card>

      <button
        onClick={() => { signOut(); nav('/auth'); }}
        className="w-full py-3.5 rounded-xl bg-red-600 text-white font-medium text-sm hover:bg-red-700 active:bg-red-800 transition-colors flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" /> Logout
      </button>

      <Modal open={showBankEdit} onClose={() => setShowBankEdit(false)} title="Edit Bank Details">
        <div className="space-y-3">
          <Input label="Account Holder Name" value={bHolder} onChange={setBHolder} placeholder="Name as per bank" />
          <Input label="Bank Name" value={bBank} onChange={setBBank} placeholder="e.g. SBI, HDFC" />
          <Input label="Account Number" value={bAccount} onChange={setBAccount} placeholder="Account number" />
          <Input label="IFSC Code" value={bIfsc} onChange={setBIfsc} placeholder="e.g. SBIN0001234" />
          <Input label="UPI ID" value={bUpi} onChange={setBUpi} placeholder="name@bank" />
          <Button className="w-full" disabled={saving} onClick={saveBankDetails}>
            {saving ? 'Saving…' : 'Save Bank Details'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-dark-muted">{label}</span>
      <span className="text-white/80 font-medium text-right">{value}</span>
    </div>
  );
}
