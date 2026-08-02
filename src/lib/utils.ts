import { supabase } from './supabase';

export function fmtMoney(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function fmtDate(d: string | null | undefined): string {
  if (!d) return '-';
  const date = new Date(d);
  if (isNaN(date.getTime())) return d;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function monthLabel(d: Date): string {
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export async function uploadFile(
  bucket: string,
  path: string,
  file: File | Blob
): Promise<string> {
  // Full original quality preserved — no compression or resize.
  const contentType = file instanceof File ? file.type : 'application/octet-stream';
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    upsert: true,
    contentType,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

export async function deleteFile(bucket: string, path: string): Promise<void> {
  await supabase.storage.from(bucket).remove([path]);
}

export function storagePathFromUrl(url: string, bucket: string): string | null {
  try {
    const u = new URL(url);
    const prefix = `/object/public/${bucket}/`;
    const idx = u.pathname.indexOf(prefix);
    if (idx === -1) return null;
    return decodeURIComponent(u.pathname.slice(idx + prefix.length));
  } catch {
    return null;
  }
}

export async function notify(
  userId: string,
  title: string,
  body: string,
  type = 'info',
  relatedId: string | null = null
): Promise<void> {
  await supabase.from('notifications').insert({
    user_id: userId,
    title,
    body,
    type,
    related_id: relatedId,
  });
}
