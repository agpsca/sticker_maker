import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/login-form';
import { getCurrentUser } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Entrar' };

function safeNextPath(value: string | undefined): string {
  return value?.startsWith('/') && !value.startsWith('//') ? value : '/';
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; recovery?: string; verification?: string }> }) {
  if (await getCurrentUser()) redirect('/');
  const { next, recovery, verification } = await searchParams;
  const notice = recovery === 'complete'
    ? 'Senha alterada. Entre com a nova senha.'
    : recovery === 'invalid' || verification === 'invalid'
      ? 'O link expirou ou já foi usado. Solicite outro e-mail.'
      : undefined;
  return <div className="flex min-h-[65vh] items-center justify-center"><LoginForm nextPath={safeNextPath(next)} notice={notice} /></div>;
}
