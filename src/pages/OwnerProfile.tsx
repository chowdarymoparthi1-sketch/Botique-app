import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Bell, Lock, LogOut, Database, RotateCcw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { uploadFile, fmtDate } from '@/lib/utils';
import { BUCKETS } from '@/lib/supabase';
import type { AppNotification } from '@/lib/types';
import PageHeader from '@/components/PageHeader';
import { Card, Button, Input, FullScreen, Modal, EmptyState } from '@/components/ui';
import { useToast } from '@/components/Toast';

export default function OwnerProfile() {
  const { profile, signOut, refreshProfile } = useAuth();
  const { show } = useToast();
  const nav = useNavigate();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [shop, setShop] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [notifs, setNotifs] = useState<AppNotification[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [newPw, setNewPw] = useState('');
  const [restoring, setRestoring] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile) {
      setName(profile.name); setShop(profile.shop_name); setMobile(profile.mobile); setAddress(profile.shop_address);
    }
    loadNotifs();
    if (!profile) return;
    const ch = supabase.channel('notif-profile').on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` }, loadNotifs).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile]);

  async function loadNotifs() {
    if (!profile) return;
    const { data } = await supabase.from('notifications').select('*').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(50);
    setNotifs((data as AppNotification[]) ?? []);
  }

  async function saveProfile() {
    if (!profile) return;
    setBusy(true);
    const { error } = await supabase.from('profiles').update({ name, shop_name: shop, mobile, shop_address: address }).eq('id', profile.id);
    setBusy(false);
    if (error) { show(error.message, 'error'); return; }
    await refreshProfile();
    show('Profile updated', 'success');
    setEditing(false);
  }

  async function uploadPhoto(file: File) {
    if (!profile) return;
    setBusy(true);
    try {
      const path = `${profile.id}/profile-${Date.now()}-${file.name}`;
      const url = await uploadFile(BUCKETS.profilePhotos, path, file);
      await supabase.from('profiles').update({ photo_url: url }).eq('id', profile.id);
      await refreshProfile();
      show('Photo updated', 'success');
    } catch (e: any) { show(e.message, 'error'); }
    finally { setBusy(false); }
  }

  async function changePassword() {
    if (!profile || !newPw) { show('Enter a new password', 'error'); return; }
    const { error } = await supabase.auth.updateUser({ password: newPw });
    if (error) { show(error.message, 'error'); return; }
    show('Password changed', 'success');
    setShowPw(false); setNewPw('');
  }

  async function markAllRead() {
    if (!profile) return;
    await supabase.from('notifications').update({ read: true }).eq('user_id', profile.id).eq('read', false);
    loadNotifs();
  }

  async function backupData() {
    if (!profile) return;
    setBusy(true);
    try {
      const [cust, ord, wrk, att, pay] = await Promise.all([
        supabase.from('customers').select('*').eq('owner_id', profile.id),
        supabase.from('orders').select('*').eq('owner_id', profile.id),
        supabase.from('workers').select('*').eq('owner_id', profile.id),
        supabase.from('attendance').select('*').eq('owner_id', profile.id),
        supabase.from('payments').select('*').eq('owner_id', profile.id),
      ]);
      const backup = { exportedAt: new Date().toISOString(), customers: cust.data, orders: ord.data, workers: wrk.data, attendance: att.data, payments: pay.data };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `boutique-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      show('Backup downloaded', 'success');
    } catch (e: any) { show(e.message, 'error'); }
    finally { setBusy(false); }
  }

  async function restoreData(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setRestoring(true);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (data.customers) await supabase.from('customers').upsert(data.customers);
      if (data.workers) await supabase.from('workers').upsert(data.workers);
      if (data.orders) await supabase.from('orders').upsert(data.orders);
      if (data.attendance) await supabase.from('attendance').upsert(data.attendance);
      if (data.payments) await supabase.from('payments').upsert(data.payments);
      show('Data restored', 'success');
    } catch { show('Invalid backup file', 'error'); }
    finally { setRestoring(false); if (e.target) e.target.value = ''; }
  }

  if (!profile) return <FullScreen />;

  const unread = notifs.filter((n) => !n.read).length;

  return (
    <>
      <PageHeader title="Profile" subtitle="Owner & Shop Settings" />

      <div className="px-5 -mt-3">
        <Card className="p-5 text-center">
          <div className="relative inline-block">
            {profile.photo_url ? (
              <img src={profile.photo_url} alt="" className="w-20 h-20 rounded-3xl object-cover mx-auto" />
            ) : (
              <div className="w-20 h-20 rounded-3xl bg-dark-card2 flex items-center justify-center text-gold text-2xl font-bold mx-auto">
                {profile.name?.charAt(0).toUpperCase() ?? 'O'}
              </div>
            )}
            <button onClick={() => fileRef.current?.click()} disabled={busy} className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-gold text-black flex items-center justify-center shadow-md">
              <Camera className="w-3.5 h-3.5" />
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadPhoto(f); }} />
          </div>
          <p className="font-bold text-white mt-3">{profile.name}</p>
          <p className="text-sm text-dark-muted">{profile.email}</p>
          {profile.shop_name && <p className="text-sm text-gold font-medium mt-1">{profile.shop_name}</p>}
        </Card>
      </div>

      <div className="px-5 mt-4 space-y-3">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-dark-card2 flex items-center justify-center"><Bell className="w-5 h-5 text-gold" /></div>
              <div><p className="font-medium text-white">Notifications</p><p className="text-xs text-dark-muted">{unread} unread</p></div>
            </div>
            <Button size="sm" variant="secondary" onClick={() => { setShowNotifs(true); markAllRead(); }}>View</Button>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-white">Owner Details</h3>
            <Button size="sm" variant="ghost" onClick={() => setEditing(!editing)}>{editing ? 'Cancel' : 'Edit'}</Button>
          </div>
          {editing ? (
            <div className="space-y-3">
              <Input label="Name" value={name} onChange={setName} />
              <Input label="Shop Name" value={shop} onChange={setShop} />
              <Input label="Mobile" value={mobile} onChange={setMobile} />
              <Input label="Shop Address" value={address} onChange={setAddress} />
              <Button className="w-full" disabled={busy} onClick={saveProfile}>{busy ? 'Saving…' : 'Save'}</Button>
            </div>
          ) : (
            <div className="space-y-2 text-sm">
              <Detail label="Owner Name" value={profile.name} />
              <Detail label="Shop Name" value={profile.shop_name || '-'} />
              <Detail label="Mobile" value={profile.mobile || '-'} />
              <Detail label="Email" value={profile.email} />
              <Detail label="Shop Address" value={profile.shop_address || '-'} />
            </div>
          )}
        </Card>

        <Card className="p-4">
          <button onClick={() => setShowPw(true)} className="w-full flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-dark-card2 flex items-center justify-center"><Lock className="w-5 h-5 text-dark-muted" /></div>
            <div className="text-left"><p className="font-medium text-white">Change Password</p><p className="text-xs text-dark-muted">Update your account password</p></div>
          </button>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-dark-card2 flex items-center justify-center"><Database className="w-5 h-5 text-emerald-400" /></div>
            <div><p className="font-medium text-white">Data Management</p><p className="text-xs text-dark-muted">Backup or restore your data</p></div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" className="flex-1" disabled={busy} onClick={backupData}><Database className="w-4 h-4 inline mr-1" /> Backup</Button>
            <label className="flex-1">
              <input type="file" accept="application/json" className="hidden" onChange={restoreData} />
              <span className={`flex items-center justify-center gap-1 px-4 py-2.5 text-sm rounded-xl font-medium transition-all ${restoring ? 'bg-dark-card2 text-dark-muted' : 'bg-dark-card2 text-gold hover:bg-dark-border border border-gold/30'}`}>
                <RotateCcw className="w-4 h-4" /> {restoring ? 'Restoring…' : 'Restore'}
              </span>
            </label>
          </div>
        </Card>

        <Button variant="danger" className="w-full" onClick={() => { signOut(); nav('/auth'); }}>
          <LogOut className="w-4 h-4 inline mr-1.5" /> Logout
        </Button>
      </div>

      <Modal open={showNotifs} onClose={() => setShowNotifs(false)} title="Notifications">
        {notifs.length === 0 ? <EmptyState title="No notifications" /> : (
          <div className="space-y-2">
            {notifs.map((n) => (
              <div key={n.id} className={`p-3 rounded-xl ${n.read ? 'bg-dark-card2' : 'bg-gold/10 border border-gold/20'}`}>
                <p className="font-medium text-white text-sm">{n.title}</p>
                {n.body && <p className="text-xs text-dark-muted mt-0.5">{n.body}</p>}
                <p className="text-[10px] text-dark-muted mt-1">{fmtDate(n.created_at)}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal open={showPw} onClose={() => setShowPw(false)} title="Change Password">
        <div className="space-y-3">
          <Input label="New Password" type="password" value={newPw} onChange={setNewPw} placeholder="••••••••" required />
          <Button className="w-full" onClick={changePassword}>Update Password</Button>
        </div>
      </Modal>
    </>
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
