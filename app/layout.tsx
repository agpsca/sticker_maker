import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { SiteHeader } from '@/components/site-header';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Hub de Figurinhas',
    template: '%s · Hub de Figurinhas',
  },
  description: 'Hub gratuito para publicar e acessar figurinhas sem login.',
};

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#09110d',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        <SiteHeader />
        <main>{children}</main>
        <footer>
          <span>Hub gratuito e sem login. Publique somente conteúdo que você pode compartilhar.</span>
          {' · '}
          <Link href="/privacidade">Privacidade</Link>
          {' · '}
          <Link href="/termos">Termos</Link>
        </footer>
      </body>
    </html>
  );
}
