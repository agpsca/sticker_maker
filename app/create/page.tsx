import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { StickerCreator } from '@/components/sticker-creator';
import { getCurrentUser } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Criar figurinha com som' };

export default async function CreatePage() {
  if (!await getCurrentUser()) redirect('/login?next=/create');
  return <StickerCreator />;
}
