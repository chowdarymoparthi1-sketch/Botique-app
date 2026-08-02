import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, Mic, FileText } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { uploadFile, notify, fmtDate } from '@/lib/utils';
import { BUCKETS } from '@/lib/supabase';
import type { OrderAssignment, Order, Customer, Measurement, OrderMedia, Worker } from '@/lib/types';
import { Card, StatusBadge, FullScreen, EmptyState, Button, Textarea } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { getActiveSections, isOrderComplete } from '@/lib/workSections';
import ImageViewer from '@/components/ImageViewer';

interface FullAssignment extends Omit<OrderAssignment, 'worker'> {
  order: (Order & { customer: Customer | null }) | null;
  worker: Worker | null;
}

const MEASUREMENT_FIELDS: { key: keyof Measurement; label: string }[] = [
  { key: 'bust', label: 'Bust' }, { key: 'waist', label: 'Waist' }, { key: 'hip', label: 'Hip' },
  { key: 'shoulder', label: 'Shoulder' }, { key: 'sleeve_length', label: 'Sleeve Length' },
  { key: 'blouse_length', label: 'Blouse Length' }, { key: 'neck_front', label: 'Neck Front' },
  { key: 'neck_back', label: 'Neck Back' }, { key: 'arm_round', label: 'Arm Round' },
];

export default function WorkerOrderDetail() {
  const { id } = useParams();
  const { profile } = useAuth();
  const { show } = useToast();
  const nav = useNavigate();
  const [assignment, setAssignment] = useState<FullAssignment | null>(null);
  const [measurements, setMeasurements] = useState<Measurement | null>(null);
  const [media, setMedia] = useState<OrderMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [remarks, setRemarks] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    if (!id) return;
    const { data: aData } = await supabase
      .from('order_assignments')
      .select('*, order:orders(*, customer:customers(*)), worker:workers(*)')
      .eq('id', id!)
      .maybeSingle();
    const orderId = (aData as any)?.order_id;
    const [m, med] = await Promise.all([
      supabase.from('measurements').select('*').eq('order_id', orderId ?? ''),
      supabase.from('order_media').select('*').eq('order_id', orderId ?? ''),
    ]);
    setAssignment(aData as unknown as FullAssignment);
    setMeasurements((m.data as Measurement[])?.[0] ?? null);
    setMedia((med.data as OrderMedia[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const ch = supabase.channel(`worker-order-${id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'order_assignments', filter: `id=eq.${id}` }, load).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id]);

  async function updateStatus(status: 'accepted' | 'in_progress' | 'completed') {
    if (!assignment || !profile) return;
    setBusy(true);
    const patch: any = { status };
    if (status === 'accepted') patch.accepted_at = new Date().toISOString();
    if (status === 'in_progress') patch.started_at = new Date().toISOString();
    if (status === 'completed') patch.completed_at = new Date().toISOString();
    const { error } = await supabase.from('order_assignments').update(patch).eq('id', assignment.id);
    if (error) { show(error.message, 'error'); setBusy(false); return; }

    const ownerMsg = {
      accepted: `${assignment.worker?.name} accepted order ${assignment.order?.order_no}`,
      in_progress: `${assignment.worker?.name} started work on ${assignment.order?.order_no}`,
      completed: `${assignment.worker?.name} completed work on ${assignment.order?.order_no}`,
    }[status];
    await notify(assignment.order!.owner_id, 'Work Update', ownerMsg, status, assignment.order_id);

    show('Status updated', 'success');
    setBusy(false);

    // Auto-complete the order if all work sections are done
    if (status === 'completed' && assignment.order) {
      const { data: allAssignments } = await supabase
        .from('order_assignments')
        .select('*')
        .eq('order_id', assignment.order_id);
      const order = assignment.order;
      const sections = getActiveSections(order);
      if (sections.length > 0 && isOrderComplete(order, (allAssignments as any) ?? [])) {
        await supabase.from('orders').update({ status: 'completed' }).eq('id', assignment.order_id);
        show('All sections completed — order auto-completed', 'success');
      }
    }
    load();
  }

  async function uploadCompletedPhoto() {
    if (!assignment || !photoFile || !profile) return;
    setBusy(true);
    try {
      const path = `${assignment.order!.owner_id}/${assignment.order_id}/completed-${Date.now()}-${photoFile.name}`;
      const url = await uploadFile(BUCKETS.orderMedia, path, photoFile);
      await supabase.from('order_assignments').update({ completed_photo_url: url }).eq('id', assignment.id);
      await notify(assignment.order!.owner_id, 'Work Photo Uploaded', `${assignment.worker?.name} uploaded a completed work photo for ${assignment.order?.order_no}.`, 'photo', assignment.order_id);
      show('Photo uploaded', 'success');
      setPhotoFile(null); setPhotoPreview(null);
      load();
    } catch (e: any) {
      show(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveRemarks() {
    if (!assignment || !remarks.trim()) return;
    setBusy(true);
    const { error } = await supabase.from('order_assignments').update({ remarks }).eq('id', assignment.id);
    if (error) { show(error.message, 'error'); setBusy(false); return; }
    show('Remarks saved', 'success');
    setBusy(false);
  }

  if (loading) return <FullScreen />;
  if (!assignment) return <EmptyState title="Assignment not found" />;

  const order = assignment.order;
  const images = media.filter((m) => m.type === 'image');
  const voices = media.filter((m) => m.type === 'voice');
  const pdfs = media.filter((m) => m.type === 'pdf');
  const customEntries = measurements?.custom ? Object.entries(measurements.custom) : [];

  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto pb-10">
      <header className="sticky top-0 bg-dark-card border-b border-dark-border text-white z-40">
        <div className="px-4 py-3.5 flex items-center gap-3">
          <button onClick={() => nav(-1)} className="p-1.5 -ml-1.5 rounded-lg hover:bg-dark-card2"><ArrowLeft className="w-5 h-5 text-gold" /></button>
          <div className="flex-1 min-w-0">
            <p className="font-semibold truncate">{order?.order_no}</p>
            <p className="text-xs text-dark-muted">{order?.customer?.name}</p>
          </div>
          <StatusBadge status={assignment.status} />
        </div>
      </header>

      <div className="px-4 mt-4 space-y-4">
        <Card className="p-4">
          <div className="grid grid-cols-2 gap-y-2.5 text-sm">
            <div><span className="text-dark-muted text-xs">Customer Name</span><p className="text-white/80 font-medium">{order?.customer?.name}</p></div>
            <div><span className="text-dark-muted text-xs">Order ID</span><p className="text-white/80 font-medium">{order?.order_no}</p></div>
            <div><span className="text-dark-muted text-xs">Delivery Date</span><p className="text-white/80 font-medium">{fmtDate(order?.delivery_date)}</p></div>
            <div><span className="text-dark-muted text-xs">Work Type</span><p className="text-white/80 font-medium capitalize">{assignment.work_role}</p></div>
          </div>
          {order?.order_notes && (
            <div className="mt-3 pt-3 border-t border-dark-border">
              <p className="text-xs text-dark-muted mb-1">Order Notes</p>
              <p className="text-sm text-white/80">{order.order_notes}</p>
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Measurements</h3>
          {!measurements ? (
            <p className="text-sm text-dark-muted">No measurements recorded.</p>
          ) : (
            <div className="grid grid-cols-2 gap-y-2.5 text-sm">
              {MEASUREMENT_FIELDS.map((f) => (
                <div key={f.key}>
                  <span className="text-dark-muted text-xs">{f.label}</span>
                  <p className="text-white/80">{(measurements[f.key] as string) || '-'}</p>
                </div>
              ))}
              {customEntries.map(([k, v]) => (
                <div key={k}><span className="text-dark-muted text-xs">{k}</span><p className="text-white/80">{v || '-'}</p></div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Reference Images & Voice Notes</h3>
          {media.length === 0 ? (
            <p className="text-sm text-dark-muted">No media attached.</p>
          ) : (
            <>
              {images.length > 0 && (
                <div className="grid grid-cols-3 gap-2 mb-3">
                  {images.map((img, i) => (
                    <button key={img.id} onClick={() => setViewerIndex(i)} className="aspect-square rounded-lg overflow-hidden bg-dark-card2">
                      <img src={img.url} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
              <div className="space-y-2">
                {voices.map((v) => (
                  <div key={v.id} className="flex items-center gap-2 p-2.5 rounded-lg bg-dark-card2">
                    <Mic className="w-4 h-4 text-gold" />
                    <audio controls src={v.url} className="h-8 flex-1" />
                  </div>
                ))}
                {pdfs.map((p) => (
                  <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 p-2.5 rounded-lg bg-dark-card2 hover:bg-dark-border">
                    <FileText className="w-4 h-4 text-dark-muted" /><span className="text-sm text-gold truncate">View PDF</span>
                  </a>
                ))}
              </div>
            </>
          )}
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Update Status</h3>
          <div className="grid grid-cols-3 gap-2">
            <Button size="sm" variant={assignment.status === 'assigned' ? 'primary' : 'secondary'} disabled={busy || assignment.status !== 'assigned'} onClick={() => updateStatus('accepted')}>Accept</Button>
            <Button size="sm" variant={assignment.status === 'accepted' ? 'primary' : 'secondary'} disabled={busy || (assignment.status !== 'accepted' && assignment.status !== 'assigned')} onClick={() => updateStatus('in_progress')}>Start</Button>
            <Button size="sm" variant={assignment.status === 'in_progress' ? 'primary' : 'secondary'} disabled={busy || assignment.status !== 'in_progress'} onClick={() => updateStatus('completed')}>Complete</Button>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Completed Work Photo</h3>
          {assignment.completed_photo_url && (
            <img src={assignment.completed_photo_url} alt="completed" className="w-full rounded-xl mb-3" />
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPhotoFile(f); setPhotoPreview(URL.createObjectURL(f)); } }} />
          {photoPreview && <img src={photoPreview} alt="preview" className="w-full rounded-xl mb-3" />}
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" className="flex-1" onClick={() => fileRef.current?.click()}><Camera className="w-4 h-4 inline mr-1" /> Select Photo</Button>
            {photoFile && <Button size="sm" className="flex-1" disabled={busy} onClick={uploadCompletedPhoto}>Upload</Button>}
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Remarks</h3>
          <Textarea value={remarks || assignment.remarks} onChange={setRemarks} placeholder="Add any remarks" />
          <Button size="sm" className="mt-2" disabled={busy} onClick={saveRemarks}>Save Remarks</Button>
        </Card>
      </div>

      <ImageViewer images={images} index={viewerIndex} onClose={() => setViewerIndex(null)} onNavigate={setViewerIndex} />
    </div>
  );
}
