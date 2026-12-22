import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { ProfileForm } from '@/components/profile-form';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { getAuthContext } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Perfil' };

export default async function ProfilePage() {
  const { user, username, mfaVerified } = await getAuthContext();
  if (!user) redirect('/login?next=/profile');
  return <div className="mx-auto w-full max-w-3xl space-y-8"><PageHeading eyebrow="Conta" title="Seu perfil" description="Atualize o nome público e o e-mail da sua conta." /><div className="grid gap-4 lg:grid-cols-[1fr_15rem]"><ProfileForm initialEmail={user.email || ''} initialUsername={username || ''} /><div className="border border-border bg-card p-5"><ShieldCheck className="size-5 text-primary" /><h2 className="mt-4 font-heading font-semibold">Verificação em duas etapas</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{mfaVerified ? 'O segundo fator está confirmado para esta sessão.' : 'A curadoria pede um código temporário além da senha.'}</p><Button asChild className="mt-5 w-full" variant="outline"><Link href="/mfa">{mfaVerified ? 'Verificar código' : 'Configurar MFA'}</Link></Button></div></div></div>;
}
