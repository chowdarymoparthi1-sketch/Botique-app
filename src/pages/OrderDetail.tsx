import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Phone, MapPin, FileText, IndianRupee, Calendar, UserPlus, Pencil, Trash2, Truck, CheckCircle2, Clock, Scissors, Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { fmtMoney, fmtDate, notify } from '@/lib/utils';
import { getActiveSections, isSectionComplete, completedSectionCount, orderCompletionLabel, sectionAssignments, isOrderComplete } from '@/lib/workSections';
import type { Order, Customer, Measurement, OrderMedia, OrderAssignment, Worker } from '@/lib/types';
import { Card, StatusBadge, FullScreen, EmptyState, Button, Modal } from '@/components/ui';
import { useToast } from '@/components/Toast';
import ImageViewer from '@/components/ImageViewer';

interface FullOrder extends Omit<Order, 'customer'> {
  customer: Customer | null;
  measurements: Measurement[];
  media: OrderMedia[];
  assignments: (OrderAssignment & { worker: Worker | null })[];
}

const MEASUREMENT_FIELDS: { key: keyof Measurement; label: string }[] = [
  { key: 'bust', label: 'Bust' },
  { key: 'waist', label: 'Waist' },
  { key: 'hip', label: 'Hip' },
  { key: 'shoulder', label: 'Shoulder' },
  { key: 'sleeve_length', label: 'Sleeve Length' },
  { key: 'blouse_length', label: 'Blouse Length' },
  { key: 'neck_front', label: 'Neck Front' },
  { key: 'neck_back', label: 'Neck Back' },
  { key: 'arm_round', label: 'Arm Round' },
];

export default function OrderDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { profile } = useAuth();
  const { show } = useToast();
  const [order, setOrder] = useState<FullOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDelete, setShowDelete] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!id || !profile) return;
    async function load() {
      const { data } = await supabase
        .from('orders')
        .select('*, customer:customers(*), measurements(*), media:order_media(*), assignments:order_assignments(*, worker:workers(*))')
        .eq('id', id!)
        .maybeSingle();
      setOrder(data as unknown as FullOrder);
      setLoading(false);
    }
    load();
    const ch = supabase
      .channel(`order-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_assignments', filter: `order_id=eq.${id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_media', filter: `order_id=eq.${id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, profile]);

  // Auto-complete order when all work sections are done
  useEffect(() => {
    if (!order || order.status === 'completed' || order.status === 'delivered') return;
    const sections = getActiveSections(order);
    if (sections.length === 0) return; // legacy order — manual status only
    if (isOrderComplete(order, order.assignments)) {
      supabase.from('orders').update({ status: 'completed' }).eq('id', order.id).then(({ error }) => {
        if (!error) show('All work sections completed — order marked as Completed', 'success');
      });
    }
  }, [order, show]);

  async function changeStatus(status: 'pending' | 'in_progress' | 'completed' | 'delivered') {
    if (!order || !profile) return;
    const { error } = await supabase.from('orders').update({ status }).eq('id', order.id);
    if (error) { show(error.message, 'error'); return; }
    show(`Order marked as ${status.replace('_', ' ')}`, 'success');
  }

  async function deleteOrder() {
    if (!order) return;
    const { error } = await supabase.from('orders').delete().eq('id', order.id);
    if (error) { show(error.message, 'error'); return; }
    show('Order deleted', 'success');
    nav('/app/orders');
  }

  if (loading) return <FullScreen />;
  if (!order) return <EmptyState title="Order not found" />;

  const m = order.measurements[0];
  const customEntries = m?.custom ? Object.entries(m.custom) : [];
  const images = order.media.filter((x) => x.type === 'image');
  const voices = order.media.filter((x) => x.type === 'voice');
  const pdfs = order.media.filter((x) => x.type === 'pdf');
  const sections = getActiveSections(order);
  const completionLabel = orderCompletionLabel(order, order.assignments);
  const { completed, total } = completedSectionCount(order, order.assignments);

  return (
    <div className="min-h-screen bg-dark-bg max-w-md mx-auto pb-10">
      <header className="sticky top-0 bg-dark-card border-b border-dark-border text-white z-40">
        <div className="px-4 py-3.5 flex items-center gap-3">
          <button onClick={() => nav('/app/orders')} className="p-1.5 -ml-1.5 rounded-lg hover:bg-dark-card2">
            <ArrowLeft className="w-5 h-5 text-gold" />
          </button>
          <div className="flex-1 min-w-0">
            <p className="font-semibold truncate">{order.order_no}</p>
            <p className="text-xs text-dark-muted">{order.customer?.name}</p>
          </div>
          <StatusBadge status={order.status} />
        </div>
      </header>

      <div className="px-4 mt-4 space-y-4">
        {/* Partial completion banner */}
        {completionLabel && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3 flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="text-sm text-amber-400 font-medium">{completionLabel}</p>
          </div>
        )}

        {/* Customer card */}
        <Card className="p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-2xl bg-dark-card2 flex items-center justify-center text-gold text-xl font-bold">
              {order.customer?.name?.charAt(0).toUpperCase() ?? '?'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-white truncate">{order.customer?.name}</p>
              <p className="text-xs text-dark-muted flex items-center gap-1 mt-0.5">
                <Phone className="w-3 h-3" /> {order.customer?.mobile}
              </p>
            </div>
            <button onClick={() => nav(`/app/customer/${order.customer_id}`)} className="text-xs text-gold font-medium px-3 py-1.5 rounded-lg border border-gold/30 hover:bg-gold/5">
              View
            </button>
          </div>
          {order.customer?.address && (
            <div className="pt-3 border-t border-dark-border flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-dark-muted" />
              <p className="text-sm text-white/80">{order.customer.address}</p>
            </div>
          )}
        </Card>

        {/* Order details */}
        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3 flex items-center gap-2">
            <FileText className="w-4 h-4 text-gold" /> Order Details
          </h3>
          <div className="space-y-3 text-sm">
            <DetailRow icon={<FileText className="w-3.5 h-3.5" />} label="Order ID" value={order.order_no} />
            <DetailRow icon={<FileText className="w-3.5 h-3.5" />} label="Type" value={order.order_type || '-'} />
            <DetailRow icon={<Calendar className="w-3.5 h-3.5" />} label="Order Date" value={fmtDate(order.order_date)} />
            <DetailRow icon={<Calendar className="w-3.5 h-3.5" />} label="Delivery Date" value={fmtDate(order.delivery_date)} />
          </div>

          {order.order_notes && (
            <div className="mt-4 pt-4 border-t border-dark-border">
              <p className="text-xs text-dark-muted mb-1">Notes</p>
              <p className="text-sm text-white/80">{order.order_notes}</p>
            </div>
          )}
        </Card>

        {/* Work section tracking */}
        {sections.length > 0 && (
          <Card className="p-4">
            <h3 className="font-semibold text-white mb-3">Work Sections</h3>
            <div className="space-y-3">
              {sections.map((section) => {
                const sa = sectionAssignments(order.assignments, section);
                const done = isSectionComplete(order.assignments, section);
                const Icon = section === 'stitching' ? Scissors : Sparkles;
                return (
                  <div key={section} className={`p-3 rounded-xl border ${done ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-dark-border'}`}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 text-gold" />
                        <span className="font-medium text-white capitalize">{section === 'maggam' ? 'Maggam Work' : 'Stitching'}</span>
                      </div>
                      {done ? (
                        <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Completed</span>
                      ) : (
                        <span className="text-xs font-medium text-amber-400 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> In Progress</span>
                      )}
                    </div>
                    {sa.length > 0 ? (
                      <div className="space-y-1.5">
                        {sa.map((a) => (
                          <div key={a.id} className="flex items-center justify-between text-xs">
                            <span className="text-white/80">{a.worker?.name ?? 'Unknown'}</span>
                            <span className="text-dark-muted capitalize">{a.work_role}</span>
                            <StatusBadge status={a.status} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-dark-muted">No workers assigned yet.</p>
                    )}
                  </div>
                );
              })}
            </div>
            {total > 0 && (
              <div className="mt-3 pt-3 border-t border-dark-border text-center">
                <p className="text-xs text-dark-muted">{completed} of {total} sections completed</p>
              </div>
            )}
          </Card>
        )}

        {/* Measurements */}
        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Measurements</h3>
          {!m ? (
            <p className="text-sm text-dark-muted">No measurements recorded.</p>
          ) : (
            <div className="grid grid-cols-3 gap-y-3 text-sm">
              {MEASUREMENT_FIELDS.map((f) => (
                <div key={f.key}>
                  <p className="text-dark-muted text-xs">{f.label}</p>
                  <p className="text-white font-medium mt-0.5">{(m[f.key] as string) || '-'}</p>
                </div>
              ))}
              {customEntries.map(([k, v]) => (
                <div key={k}>
                  <p className="text-dark-muted text-xs">{k}</p>
                  <p className="text-white font-medium mt-0.5">{v || '-'}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Reference Media */}
        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Reference Images & Voice Notes</h3>
          {order.media.length === 0 ? (
            <p className="text-sm text-dark-muted">No media attached.</p>
          ) : (
            <div className="space-y-3">
              {images.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {images.map((img, i) => (
                    <button key={img.id} onClick={() => setViewerIndex(i)} className="aspect-square rounded-lg overflow-hidden bg-dark-card2">
                      <img src={img.url} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
              {voices.map((v) => (
                <div key={v.id} className="flex items-center gap-2 p-2.5 rounded-lg bg-dark-card2">
                  <span className="text-gold text-xs">Voice:</span>
                  <audio controls src={v.url} className="h-8 flex-1" />
                </div>
              ))}
              {pdfs.map((p) => (
                <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 p-2.5 rounded-lg bg-dark-card2 hover:bg-dark-border">
                  <FileText className="w-4 h-4 text-dark-muted" />
                  <span className="text-sm text-gold truncate">View PDF</span>
                </a>
              ))}
            </div>
          )}
        </Card>

        {/* Status actions */}
        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3">Update Status</h3>
          <div className="grid grid-cols-2 gap-2">
            <StatusButton current={order.status} value="pending" onClick={() => changeStatus('pending')} icon={<Clock className="w-4 h-4" />}>Pending</StatusButton>
            <StatusButton current={order.status} value="in_progress" onClick={() => changeStatus('in_progress')} icon={<Clock className="w-4 h-4" />}>In Progress</StatusButton>
            <StatusButton current={order.status} value="completed" onClick={() => changeStatus('completed')} icon={<CheckCircle2 className="w-4 h-4" />}>Completed</StatusButton>
            <StatusButton current={order.status} value="delivered" onClick={() => changeStatus('delivered')} icon={<Truck className="w-4 h-4" />}>Delivered</StatusButton>
          </div>
        </Card>

        {/* Payment summary */}
        <Card className="p-4">
          <h3 className="font-semibold text-white mb-3 flex items-center gap-2">
            <IndianRupee className="w-4 h-4 text-gold" /> Payment Summary
          </h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-dark-muted">Total Amount</span>
              <span className="text-white font-medium">{fmtMoney(order.total_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-dark-muted">Advance Paid</span>
              <span className="text-emerald-400 font-medium">{fmtMoney(order.advance_amount)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-dark-border">
              <span className="text-white font-medium">Balance Due</span>
              <span className="text-gold font-bold text-base">{fmtMoney(order.balance_amount)}</span>
            </div>
          </div>
        </Card>

        {/* Bottom actions */}
        <div className="grid grid-cols-3 gap-2 pt-2">
          <Button variant="secondary" onClick={() => nav(`/app/order/${order.id}/edit`)}>
            <Pencil className="w-4 h-4 inline mr-1" /> Edit
          </Button>
          <Button variant="secondary" onClick={() => nav(`/app/order/${order.id}/assign`)}>
            <UserPlus className="w-4 h-4 inline mr-1" /> Assign
          </Button>
          <Button variant="danger" onClick={() => setShowDelete(true)}>
            <Trash2 className="w-4 h-4 inline mr-1" /> Delete
          </Button>
        </div>
      </div>

      <Modal open={showDelete} onClose={() => setShowDelete(false)} title="Delete Order?">
        <p className="text-sm text-white/80 mb-4">This will permanently delete order {order.order_no}. The customer profile will be kept. This cannot be undone.</p>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setShowDelete(false)}>Cancel</Button>
          <Button variant="danger" className="flex-1" onClick={deleteOrder}>Delete</Button>
        </div>
      </Modal>

      <ImageViewer images={images} index={viewerIndex} onClose={() => setViewerIndex(null)} onNavigate={setViewerIndex} />
    </div>
  );
}

function DetailRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-dark-muted flex items-center gap-2">{icon} {label}</span>
      <span className="text-white font-medium">{value}</span>
    </div>
  );
}

function StatusButton({ current, value, onClick, icon, children }: { current: string; value: string; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  const active = current === value;
  return (
    <button
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-medium transition-all ${active ? 'bg-gold text-black' : 'bg-dark-card2 text-white/80 border border-dark-border hover:border-gold/30'}`}
    >
      {icon} {children}
    </button>
  );
}
