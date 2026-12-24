import type { AMREntry } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '@/lib/server/supabase';

export function hasRecentLogin(methods: AMREntry[] | string[] = [], now = Date.now() / 1000): boolean {
  return methods.some(entry => typeof entry === 'object' && (entry?.method === 'password' || entry?.method === 'oauth')
    && entry.timestamp <= now && entry.timestamp >= now - 600);
}

export async function cleanDeletedAccountMedia(): Promise<void> {
  const db = getSupabaseAdmin();
  const queue = 'account_media_cleanup';
  const { data, error } = await db.from(queue).select('bucket,path').order('bucket').order('path').limit(100);
  if (error) throw error;
  const groups = new Map<string, string[]>();
  for (const { bucket, path } of data) {
    const paths = groups.get(bucket) ?? [];
    paths.push(path);
    groups.set(bucket, paths);
  }
  await Promise.all([...groups].map(async ([bucket, paths]) => {
    const removed = await db.storage.from(bucket).remove(paths);
    if (removed.error) throw removed.error;
    const ack = await db.from(queue).delete().eq('bucket', bucket).in('path', paths);
    if (ack.error) throw ack.error;
  }));
}
