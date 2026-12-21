import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { MfaForm } from '@/components/mfa-form';
import { getAuthContext } from '@/lib/server/auth';
import { safeInternalPath } from '@/lib/safe-path';

export const metadata: Metadata = { title: 'Verificação em duas etapas' };

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { user } = await getAuthContext();
  if (!user) redirect('/login?next=/mfa');
  const { next } = await searchParams;
  return <div className="flex min-h-[65vh] items-center justify-center"><MfaForm nextPath={safeInternalPath(next, '/profile')} /></div>;
}
