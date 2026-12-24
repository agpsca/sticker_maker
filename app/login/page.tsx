import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/login-form';
import { getSessionUser, getUsername } from '@/lib/server/auth';
import { safeInternalPath } from '@/lib/safe-path';

export const metadata: Metadata = { title: 'Entrar' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; recovery?: string; verification?: string; google?: string }> }) {
  const { next, recovery, verification, google } = await searchParams;
  const user = await getSessionUser();
  if (user?.app_metadata.provider === 'google' && !await getUsername(user.id)) redirect(`/register/google?next=${encodeURIComponent(safeInternalPath(next))}`);
  if (user) redirect('/');
  const notice = google === 'invalid' ? 'O login com o Google não terminou. Para tentar de novo, selecione Continuar com o Google.' : recovery === 'complete'
    ? 'Senha alterada. Entre com a nova senha.'
    : recovery === 'invalid' || verification === 'invalid'
      ? 'O link expirou ou já foi usado. Solicite outro e-mail.'
      : undefined;
  return <div className="flex min-h-[65vh] items-center justify-center"><LoginForm nextPath={safeInternalPath(next)} notice={notice} /></div>;
}
