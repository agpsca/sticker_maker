import type { Metadata } from 'next';
import { Gallery } from '@/components/gallery';

export const metadata: Metadata = {
  title: 'Galeria grátis e sem login',
};

export default function GalleryPage() {
  return <Gallery />;
}
