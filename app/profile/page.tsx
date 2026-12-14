import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ProfileForm } from '@/components/profile-form';
import { getAuthContext } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Perfil' };

export default async function ProfilePage() {
  const { user, username } = await getAuthContext();
  if (!user) redirect('/login?next=/profile');

  return (
    <div className="flex min-h-[65vh] items-center justify-center">
      <ProfileForm initialEmail={user.email || ''} initialUsername={username || ''} />
    </div>
  );
}
