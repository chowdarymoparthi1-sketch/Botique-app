import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Search, UserPlus, Camera, Mic, FileText, X, Check, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { uploadFile } from '@/lib/utils';
import type { Customer } from '@/lib/types';
import { Card, Button, Input, Textarea, Select, FullScreen } from '@/components/ui';
import { useToast } from '@/components/Toast';

const MEASUREMENTS = [
  'bust', 'waist', 'hip', 'shoulder', 'sleeve_length', 'blouse_length', 'neck_front', 'neck_back', 'arm_round',
] as const;

export default function CreateOrder() {
  const { profile } = useAuth();
  const { show } = useToast();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [step, setStep] = useState<'customer' | 'order'>('customer');
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Customer[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [showNew, setShowNew] = useState(false);

  const [ncName, setNcName] = useState('');
  const [ncMobile, setNcMobile] = useState('');
  const [ncAlt, setNcAlt] = useState('');
  const [ncAddr, setNcAddr] = useState('');
  const [ncNotes, setNcNotes] = useState('');

  const [orderType, setOrderType] = useState('');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [deliveryDate, setDeliveryDate] = useState('');
  const [total, setTotal] = useState('');
  const [advance, setAdvance] = useState('');
  const [notes, setNotes] = useState('');
  const [hasStitching, setHasStitching] = useState(true);
  const [hasMaggam, setHasMaggam] = useState(false);
  const [meas, setMeas] = useState<Record<string, string>>({});
  const [customMeas, setCustomMeas] = useState<{ key: string; value: string }[]>([]);
  const [images, setImages] = useState<File[]>([]);
  const [pdf, setPdf] = useState<File | null>(null);
  const [recording, setRecording] = useState(false);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const mediaRec = useRef<MediaRecorder | null>(null);
  const voiceChunks = useRef<Blob[]>([]);
  const fileImgRef = useRef<HTMLInputElement>(null);
  const filePdfRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!profile) return;
    const preselect = params.get('customer');
    if (preselect && !selected) {
      supabase.from('customers').select('*').eq('id', preselect).maybeSingle().then(({ data }) => {
        if (data) { setSelected(data as Customer); setStep('order'); }
      });
      return;
    }
    if (!search.trim() || selected) return;
    setSearching(true);
    const t = setTimeout(async () => {
      const { data } = await supabase
        .from('customers')
        .select('*')
        .eq('owner_id', profile.id)
        .or(`name.ilike.%${search}%,mobile.ilike.%${search}%`)
        .limit(10);
      setResults((data as Customer[]) ?? []);
      setSearching(false);
    }, 300);
    return () => clearTimeout(t);
  }, [search, profile, selected]);

  async function createCustomer() {
    if (!profile || !ncName.trim() || !ncMobile.trim()) { show('Name and mobile are required', 'error'); return; }
    const { data, error } = await supabase
      .from('customers')
      .insert({ owner_id: profile.id, name: ncName, mobile: ncMobile, alt_mobile: ncAlt, address: ncAddr, notes: ncNotes })
      .select('*')
      .maybeSingle();
    if (error) {
      if (error.code === '23505') {
        show('A customer with this mobile already exists', 'error');
        const { data: existing } = await supabase.from('customers').select('*').eq('owner_id', profile.id).eq('mobile', ncMobile).maybeSingle();
        if (existing) { setSelected(existing as Customer); setShowNew(false); setStep('order'); }
      } else { show(error.message, 'error'); }
      return;
    }
    show('Customer created', 'success');
    setSelected(data as Customer);
    setShowNew(false);
    setStep('order');
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      mediaRec.current = rec;
      voiceChunks.current = [];
      rec.ondataavailable = (e) => voiceChunks.current.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(voiceChunks.current, { type: 'audio/webm' });
        setVoiceBlob(blob);
        setVoiceUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      rec.start();
      setRecording(true);
    } catch { show('Microphone access denied', 'error'); }
  }

  function stopRecording() { mediaRec.current?.stop(); setRecording(false); }

  async function saveOrder() {
    if (!profile || !selected) return;
    if (!deliveryDate) { show('Delivery date is required', 'error'); return; }
    setSaving(true);
    try {
      const { data: orderNoData } = await supabase.rpc('next_order_no', { p_owner: profile.id });
      const orderNo = orderNoData as string;
      const totalNum = Number(total) || 0;
      const advanceNum = Number(advance) || 0;
      const balance = totalNum - advanceNum;

      const { data: order, error } = await supabase
        .from('orders')
        .insert({
          owner_id: profile.id, customer_id: selected.id, order_no: orderNo,
          order_date: orderDate, delivery_date: deliveryDate, order_type: orderType,
          total_amount: totalNum, advance_amount: advanceNum, balance_amount: balance,
          order_notes: notes, status: 'pending',
          work_sections: [hasStitching && 'stitching', hasMaggam && 'maggam'].filter(Boolean).join(',') || null,
        })
        .select('*')
        .maybeSingle();
      if (error) throw error;

      const orderId = order!.id;
      const customObj: Record<string, string> = {};
      customMeas.forEach((c) => { if (c.key.trim()) customObj[c.key] = c.value; });
      await supabase.from('measurements').insert({ order_id: orderId, ...meas, custom: customObj });

      const mediaRows = [];
      for (const img of images) {
        const path = `${profile.id}/${orderId}/${Date.now()}-${img.name}`;
        const url = await uploadFile('order-media', path, img);
        mediaRows.push({ order_id: orderId, type: 'image', storage_path: path, url });
      }
      if (pdf) {
        const path = `${profile.id}/${orderId}/${Date.now()}-${pdf.name}`;
        const url = await uploadFile('order-media', path, pdf);
        mediaRows.push({ order_id: orderId, type: 'pdf', storage_path: path, url });
      }
      if (voiceBlob) {
        const path = `${profile.id}/${orderId}/${Date.now()}-voice.webm`;
        const url = await uploadFile('order-media', path, voiceBlob);
        mediaRows.push({ order_id: orderId, type: 'voice', storage_path: path, url });
      }
      if (mediaRows.length) await supabase.from('order_media').insert(mediaRows);

      show('Order created successfully', 'success');
      nav(`/app/order/${orderId}`, { replace: true });
    } catch (err: any) {
      show(err?.message ?? 'Failed to save order', 'error');
    } finally {
      setSaving(false);
    }
  }

  if (!profile) return <FullScreen />;

  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto pb-10">
      <header className="sticky top-0 bg-dark-card border-b border-dark-border text-white z-40">
        <div className="px-4 py-3.5 flex items-center gap-3">
          <button onClick={() => (step === 'order' ? setStep('customer') : nav(-1))} className="p-1.5 -ml-1.5 rounded-lg hover:bg-dark-card2">
            <ArrowLeft className="w-5 h-5 text-gold" />
          </button>
          <p className="font-semibold">{step === 'customer' ? 'Select Customer' : 'New Order'}</p>
        </div>
        <div className="px-4 pb-3 flex gap-2">
          {['Customer', 'Order'].map((s, i) => (
            <div key={s} className={`h-1 flex-1 rounded-full ${i === (step === 'customer' ? 0 : 1) ? 'bg-gold' : 'bg-dark-border'}`} />
          ))}
        </div>
      </header>

      {step === 'customer' && (
        <div className="px-4 mt-4 space-y-3">
          {!selected && !showNew && (
            <>
              <div className="relative">
                <Search className="w-4 h-4 text-dark-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name or mobile"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-dark-border bg-dark-card text-white placeholder:text-dark-muted focus:border-gold focus:ring-1 focus:ring-gold/20 outline-none text-sm"
                />
              </div>
              <Button variant="secondary" className="w-full" onClick={() => setShowNew(true)}>
                <UserPlus className="w-4 h-4 inline mr-1.5" /> New Customer
              </Button>

              {searching && <p className="text-sm text-dark-muted text-center py-4">Searching…</p>}
              {!searching && search.trim() && results.length === 0 && (
                <p className="text-sm text-dark-muted text-center py-4">No existing customer found. Create a new one.</p>
              )}
              {results.map((c) => (
                <Card key={c.id} className="p-4" onClick={() => { setSelected(c); setStep('order'); }}>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-dark-card2 flex items-center justify-center text-gold font-semibold">
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-white truncate">{c.name}</p>
                      <p className="text-xs text-dark-muted">{c.mobile}</p>
                    </div>
                    <Check className="w-5 h-5 text-gold" />
                  </div>
                </Card>
              ))}
            </>
          )}

          {showNew && (
            <div className="space-y-3">
              <Input label="Customer Name" value={ncName} onChange={setNcName} placeholder="Full name" required />
              <Input label="Mobile Number" value={ncMobile} onChange={setNcMobile} placeholder="10-digit number" required />
              <Input label="Alternate Number" value={ncAlt} onChange={setNcAlt} placeholder="Optional" />
              <Textarea label="Address" value={ncAddr} onChange={setNcAddr} placeholder="Delivery address" />
              <Textarea label="Notes" value={ncNotes} onChange={setNcNotes} placeholder="Preferences, etc." />
              <Button className="w-full" onClick={createCustomer}>Create Customer & Continue</Button>
              <Button variant="ghost" className="w-full" onClick={() => setShowNew(false)}>Cancel</Button>
            </div>
          )}
        </div>
      )}

      {step === 'order' && selected && (
        <div className="px-4 mt-4 space-y-4">
          <Card className="p-4 bg-dark-card2 border-gold/20">
            <p className="text-xs text-gold">Order for</p>
            <p className="font-semibold text-white">{selected.name}</p>
            <p className="text-sm text-dark-muted">{selected.mobile}</p>
          </Card>

          <Card className="p-4 space-y-3">
            <Input label="Order Date" type="date" value={orderDate} onChange={setOrderDate} required />
            <Input label="Delivery Date" type="date" value={deliveryDate} onChange={setDeliveryDate} required />
            <Input label="Order Type" value={orderType} onChange={setOrderType} placeholder="e.g. Blouse, Lehenga, Kurti" />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Total Amount" type="number" value={total} onChange={setTotal} placeholder="0" />
              <Input label="Advance Amount" type="number" value={advance} onChange={setAdvance} placeholder="0" />
            </div>
            <div className="bg-dark-card2 rounded-xl px-4 py-2.5 flex items-center justify-between">
              <span className="text-sm text-dark-muted">Balance</span>
              <span className="font-semibold text-gold">₹{((Number(total) || 0) - (Number(advance) || 0)).toLocaleString('en-IN')}</span>
            </div>
            <Textarea label="Order Notes" value={notes} onChange={setNotes} placeholder="Special instructions" />

            {/* Work Sections */}
            <div className="mt-2">
              <label className="block text-sm font-medium text-dark-muted mb-2">Work Sections</label>
              <p className="text-xs text-dark-muted mb-3">Choose which work types this order needs. Each can be assigned and tracked separately.</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setHasStitching(!hasStitching)}
                  className={`p-4 rounded-xl border text-left transition-all ${hasStitching ? 'border-gold bg-gold/10' : 'border-dark-border bg-dark-card2'}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-white text-sm">Stitching</span>
                    <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${hasStitching ? 'border-gold bg-gold' : 'border-dark-border'}`}>
                      {hasStitching && <Check className="w-3 h-3 text-black" />}
                    </span>
                  </div>
                  <p className="text-xs text-dark-muted">Cutting + Stitching</p>
                </button>
                <button
                  type="button"
                  onClick={() => setHasMaggam(!hasMaggam)}
                  className={`p-4 rounded-xl border text-left transition-all ${hasMaggam ? 'border-gold bg-gold/10' : 'border-dark-border bg-dark-card2'}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-white text-sm">Maggam Work</span>
                    <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${hasMaggam ? 'border-gold bg-gold' : 'border-dark-border'}`}>
                      {hasMaggam && <Check className="w-3 h-3 text-black" />}
                    </span>
                  </div>
                  <p className="text-xs text-dark-muted">Multiple workers</p>
                </button>
              </div>
              {!hasStitching && !hasMaggam && (
                <p className="text-xs text-red-400 mt-2">Select at least one work section.</p>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="font-semibold text-white mb-3">Measurements</h3>
            <div className="grid grid-cols-2 gap-3">
              {MEASUREMENTS.map((k) => (
                <Input key={k} label={k.replace('_', ' ')} value={meas[k] ?? ''} onChange={(v) => setMeas({ ...meas, [k]: v })} placeholder="-" />
              ))}
            </div>
            {customMeas.map((c, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 mt-2">
                <input placeholder="Label" value={c.key} onChange={(e) => { const n = [...customMeas]; n[i].key = e.target.value; setCustomMeas(n); }} className="px-3 py-2 rounded-lg border border-dark-border bg-dark-card2 text-white text-sm" />
                <input placeholder="Value" value={c.value} onChange={(e) => { const n = [...customMeas]; n[i].value = e.target.value; setCustomMeas(n); }} className="px-3 py-2 rounded-lg border border-dark-border bg-dark-card2 text-white text-sm" />
                <button onClick={() => setCustomMeas(customMeas.filter((_, idx) => idx !== i))} className="text-red-400 px-2"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => setCustomMeas([...customMeas, { key: '', value: '' }])}>
              <Plus className="w-4 h-4 inline mr-1" /> Add Custom Measurement
            </Button>
          </Card>

          <Card className="p-4">
            <h3 className="font-semibold text-white mb-3">Reference Media</h3>
            <input ref={fileImgRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { const f = Array.from(e.target.files ?? []); setImages([...images, ...f]); if (fileImgRef.current) fileImgRef.current.value = ''; }} />
            <input ref={filePdfRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => setPdf(e.target.files?.[0] ?? null)} />

            {images.length > 0 && (
              <div className="grid grid-cols-3 gap-2 mb-3">
                {images.map((img, i) => (
                  <div key={i} className="relative aspect-square rounded-lg overflow-hidden bg-dark-card2">
                    <img src={URL.createObjectURL(img)} alt="" className="w-full h-full object-cover" />
                    <button onClick={() => setImages(images.filter((_, idx) => idx !== i))} className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-0.5"><X className="w-3 h-3" /></button>
                  </div>
                ))}
              </div>
            )}
            {pdf && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-dark-card2 mb-3">
                <FileText className="w-4 h-4 text-dark-muted" />
                <span className="text-sm text-white flex-1 truncate">{pdf.name}</span>
                <button onClick={() => setPdf(null)} className="text-red-400"><X className="w-4 h-4" /></button>
              </div>
            )}
            {voiceUrl && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-dark-card2 mb-3">
                <Mic className="w-4 h-4 text-gold" />
                <audio controls src={voiceUrl} className="h-8 flex-1" />
                <button onClick={() => { setVoiceBlob(null); setVoiceUrl(null); }} className="text-red-400"><X className="w-4 h-4" /></button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <button onClick={() => fileImgRef.current?.click()} className="flex flex-col items-center gap-1 py-3 rounded-xl border border-dashed border-dark-border text-dark-muted hover:border-gold/50 text-xs transition-colors">
                <Camera className="w-5 h-5" /><span>Images</span>
              </button>
              <button onClick={() => filePdfRef.current?.click()} className="flex flex-col items-center gap-1 py-3 rounded-xl border border-dashed border-dark-border text-dark-muted hover:border-gold/50 text-xs transition-colors">
                <FileText className="w-5 h-5" /><span>PDF</span>
              </button>
              {recording ? (
                <button onClick={stopRecording} className="flex flex-col items-center gap-1 py-3 rounded-xl border border-dashed border-red-500/50 text-red-400 bg-red-500/10 text-xs">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" /><span>Stop</span>
                </button>
              ) : (
                <button onClick={startRecording} className="flex flex-col items-center gap-1 py-3 rounded-xl border border-dashed border-dark-border text-dark-muted hover:border-gold/50 text-xs transition-colors">
                  <Mic className="w-5 h-5" /><span>Voice</span>
                </button>
              )}
            </div>
          </Card>

          <Button size="lg" className="w-full" disabled={saving} onClick={saveOrder}>
            {saving ? 'Saving…' : 'Save Order'}
          </Button>
        </div>
      )}
    </div>
  );
}
