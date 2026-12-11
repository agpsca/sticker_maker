import type { Metadata } from 'next';
import { Gallery } from '@/components/gallery';

export const metadata: Metadata = {
  title: 'Galeria de figurinhas com som',
};

export default function GalleryPage() {
  return <Gallery />;
}
