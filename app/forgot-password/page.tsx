import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/components/forgot-password-form';

export const metadata: Metadata = { title: 'Recuperar senha' };

export default function ForgotPasswordPage() {
  return <div className="flex min-h-[65vh] items-center justify-center"><ForgotPasswordForm /></div>;
}
