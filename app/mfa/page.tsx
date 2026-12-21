import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { MfaForm } from '@/components/mfa-form';
import { getAuthContext } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Verificação em duas etapas' };

function safeNextPath(value: string | undefined): string {
  return value?.startsWith('/') && !value.startsWith('//') ? value : '/profile';
}

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { user } = await getAuthContext();
  if (!user) redirect('/login?next=/mfa');
  const { next } = await searchParams;
  return <div className="flex min-h-[65vh] items-center justify-center"><MfaForm nextPath={safeNextPath(next)} /></div>;
}
