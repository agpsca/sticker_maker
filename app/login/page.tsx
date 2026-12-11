import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/login-form';
import { getCurrentUser } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Entrar' };

function safeNextPath(value: string | undefined): string {
  return value?.startsWith('/') && !value.startsWith('//') ? value : '/';
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect('/');
  const { next } = await searchParams;
  return <div className="flex min-h-[65vh] items-center justify-center"><LoginForm nextPath={safeNextPath(next)} /></div>;
}
