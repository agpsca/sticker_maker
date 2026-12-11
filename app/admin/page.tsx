import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AdminPanel } from '@/components/admin-panel';
import { getAuthContext } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Moderação' };

export default async function AdminPage() {
  const { user, admin } = await getAuthContext();
  if (!user) redirect('/login?next=/admin');
  if (!admin) redirect('/');
  return <AdminPanel />;
}
