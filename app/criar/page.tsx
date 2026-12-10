import type { Metadata } from 'next';
import { StickerCreator } from '@/components/sticker-creator';

export const metadata: Metadata = {
  title: 'Criar figurinha grátis',
};

export default function CreatePage() {
  return <StickerCreator />;
}
