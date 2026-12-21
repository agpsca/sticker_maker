import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RegisterForm } from '@/components/register-form';
import { getCurrentUser } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Criar conta' };

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect('/profile');
  return <div className="flex min-h-[65vh] items-center justify-center"><RegisterForm /></div>;
}
