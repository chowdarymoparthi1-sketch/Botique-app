import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Trash2, X, Camera, FileText, Mic, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { uploadFile } from '@/lib/utils';
import type { Order, Customer, Measurement, OrderMedia } from '@/lib/types';
import { Card, FullScreen, EmptyState, Button, Input, Textarea } from '@/components/ui';
import { useToast } from '@/components/Toast';

const MEASUREMENTS = ['bust', 'waist', 'hip', 'shoulder', 'sleeve_length', 'blouse_length', 'neck_front', 'neck_back', 'arm_round'] as const;

export default function EditOrder() {
  const { id } = useParams();
  const { profile } = useAuth();
  const { show } = useToast();
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [orderType, setOrderType] = useState('');
  const [orderDate, setOrderDate] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [total, setTotal] = useState('');
  const [advance, setAdvance] = useState('');
  const [notes, setNotes] = useState('');
  const [meas, setMeas] = useState<Record<string, string>>({});
  const [customMeas, setCustomMeas] = useState<{ key: string; value: string }[]>([]);
  const [media, setMedia] = useState<OrderMedia[]>([]);
  const [newImages, setNewImages] = useState<File[]>([]);
  const [newPdf, setNewPdf] = useState<File | null>(null);
  const [recording, setRecording] = useState(false);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const fileImgRef = useRef<HTMLInputElement>(null);
  const filePdfRef = useRef<HTMLInputElement>(null);
  const mediaRec = useRef<MediaRecorder | null>(null);
  const voiceChunks = useRef<Blob[]>([]);

  useEffect(() => {
    if (!id) return;
    async function load() {
      const { data: o } = await supabase.from('orders').select('*, customer:customers(*)').eq('id', id!).maybeSingle();
      if (!o) { setLoading(false); return; }
      const orderData = o as Order & { customer: Customer | null };
      setOrder(orderData);
      setCustomer(orderData.customer);
      setOrderType(orderData.order_type || '');
      setOrderDate(orderData.order_date || '');
      setDeliveryDate(orderData.delivery_date || '');
      setTotal(String(orderData.total_amount ?? ''));
      setAdvance(String(orderData.advance_amount ?? ''));
      setNotes(orderData.order_notes || '');

      const { data: m } = await supabase.from('measurements').select('*').eq('order_id', id!).maybeSingle();
      if (m) {
        const mData = m as Measurement;
        const measObj: Record<string, string> = {};
        MEASUREMENTS.forEach((k) => { measObj[k] = (mData as any)[k] || ''; });
        setMeas(measObj);
        if (mData.custom) setCustomMeas(Object.entries(mData.custom).map(([key, value]) => ({ key, value: String(value) })));
      }

      const { data: med } = await supabase.from('order_media').select('*').eq('order_id', id!);
      setMedia((med as OrderMedia[]) ?? []);
      setLoading(false);
    }
    load();
  }, [id]);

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

  async function deleteMedia(m: OrderMedia) {
    await supabase.from('order_media').delete().eq('id', m.id);
    setMedia(media.filter((x) => x.id !== m.id));
  }

  async function save() {
    if (!order || !profile) return;
    setSaving(true);
    try {
      const totalNum = Number(total) || 0;
      const advanceNum = Number(advance) || 0;
      const balance = totalNum - advanceNum;

      const { error: oErr } = await supabase.from('orders').update({
        order_type: orderType, order_date: orderDate, delivery_date: deliveryDate,
        total_amount: totalNum, advance_amount: advanceNum, balance_amount: balance, order_notes: notes,
      }).eq('id', order.id);
      if (oErr) throw oErr;

      const customObj: Record<string, string> = {};
      customMeas.forEach((c) => { if (c.key.trim()) customObj[c.key] = c.value; });
      const { data: existingM } = await supabase.from('measurements').select('id').eq('order_id', order.id).maybeSingle();
      if (existingM) {
        await supabase.from('measurements').update({ ...meas, custom: customObj }).eq('id', (existingM as any).id);
      } else {
        await supabase.from('measurements').insert({ order_id: order.id, ...meas, custom: customObj });
      }

      const mediaRows = [];
      for (const img of newImages) {
        const path = `${profile.id}/${order.id}/${Date.now()}-${img.name}`;
        const url = await uploadFile('order-media', path, img);
        mediaRows.push({ order_id: order.id, type: 'image', storage_path: path, url });
      }
      if (newPdf) {
        const path = `${profile.id}/${order.id}/${Date.now()}-${newPdf.name}`;
        const url = await uploadFile('order-media', path, newPdf);
        mediaRows.push({ order_id: order.id, type: 'pdf', storage_path: path, url });
      }
      if (voiceBlob) {
        const path = `${profile.id}/${order.id}/${Date.now()}-voice.webm`;
        const url = await uploadFile('order-media', path, voiceBlob);
        mediaRows.push({ order_id: order.id, type: 'voice', storage_path: path, url });
      }
      if (mediaRows.length) await supabase.from('order_media').insert(mediaRows);

      show('Order updated successfully', 'success');
      nav(`/app/order/${order.id}`, { replace: true });
    } catch (err: any) {
      show(err?.message ?? 'Failed to update order', 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <FullScreen />;
  if (!order) return <EmptyState title="Order not found" />;

  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto pb-10">
      <header className="sticky top-0 bg-dark-card border-b border-dark-border text-white z-40">
        <div className="px-4 py-3.5 flex items-center gap-3">
          <button onClick={() => nav(-1)} className="p-1.5 -ml-1.5 rounded-lg hover:bg-dark-card2"><ArrowLeft className="w-5 h-5 text-gold" /></button>
          <p className="font-semibold">Edit Order {order.order_no}</p>
        </div>
      </header>

      <div className="px-4 mt-4 space-y-4">
        {customer && (
          <Card className="p-4 bg-dark-card2 border-gold/20">
            <p className="text-xs text-gold">Order for</p>
            <p className="font-semibold text-white">{customer.name}</p>
            <p className="text-sm text-dark-muted">{customer.mobile}</p>
          </Card>
        )}

        <Card className="p-4 space-y-3">
          <Input label="Order Date" type="date" value={orderDate} onChange={setOrderDate} />
          <Input label="Delivery Date" type="date" value={deliveryDate} onChange={setDeliveryDate} />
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
          {media.length > 0 && (
            <div className="space-y-2 mb-3">
              {media.map((m) => (
                <div key={m.id} className="flex items-center gap-2 p-2 rounded-lg bg-dark-card2">
                  {m.type === 'image' && <img src={m.url} alt="" className="w-12 h-12 rounded-lg object-cover" />}
                  {m.type === 'voice' && <><Mic className="w-4 h-4 text-gold" /><audio controls src={m.url} className="h-8 flex-1" /></>}
                  {m.type === 'pdf' && <FileText className="w-4 h-4 text-dark-muted" />}
                  <button onClick={() => deleteMedia(m)} className="text-red-400 ml-auto"><X className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          )}
          <input ref={fileImgRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { const f = Array.from(e.target.files ?? []); setNewImages([...newImages, ...f]); if (fileImgRef.current) fileImgRef.current.value = ''; }} />
          <input ref={filePdfRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => setNewPdf(e.target.files?.[0] ?? null)} />
          {newImages.length > 0 && (
            <div className="grid grid-cols-3 gap-2 mb-3">
              {newImages.map((img, i) => (
                <div key={i} className="relative aspect-square rounded-lg overflow-hidden bg-dark-card2">
                  <img src={URL.createObjectURL(img)} alt="" className="w-full h-full object-cover" />
                  <button onClick={() => setNewImages(newImages.filter((_, idx) => idx !== i))} className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-0.5"><X className="w-3 h-3" /></button>
                </div>
              ))}
            </div>
          )}
          {voiceUrl && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-dark-card2 mb-3">
              <Mic className="w-4 h-4 text-gold" /><audio controls src={voiceUrl} className="h-8 flex-1" />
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

        <Button size="lg" className="w-full" disabled={saving} onClick={save}>
          {saving ? 'Saving…' : 'Update Order'}
        </Button>
      </div>
    </div>
  );
}
