import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { ProfileForm } from '@/components/profile-form';
import { Button } from '@/components/ui/button';
import { getAuthContext } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Perfil' };

export default async function ProfilePage() {
  const { user, username, mfaVerified } = await getAuthContext();
  if (!user) redirect('/login?next=/profile');

  return (
    <div className="mx-auto flex min-h-[65vh] w-full max-w-xl flex-col justify-center gap-4">
      <ProfileForm initialEmail={user.email || ''} initialUsername={username || ''} />
      <Button asChild variant="outline" size="lg"><Link href="/mfa"><ShieldCheck data-icon="inline-start" />{mfaVerified ? 'Segundo fator confirmado' : 'Configurar verificação em duas etapas'}</Link></Button>
    </div>
  );
}
