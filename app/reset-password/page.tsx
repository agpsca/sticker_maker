import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ResetPasswordForm } from '@/components/reset-password-form';
import { getCurrentUser } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Escolher nova senha' };

export default async function ResetPasswordPage() {
  if (!await getCurrentUser()) redirect('/login?recovery=invalid');
  return <div className="flex min-h-[65vh] items-center justify-center"><ResetPasswordForm /></div>;
}
