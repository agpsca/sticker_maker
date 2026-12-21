import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import { Geist } from 'next/font/google';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { SiteHeader } from '@/components/site-header';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { getAuthContext } from '@/lib/server/auth';
import { cn } from '@/lib/utils';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' });

export const metadata: Metadata = {
  title: { default: 'Hub de Figurinhas', template: '%s · Hub de Figurinhas' },
  description: 'Hub comunitário para publicar e acessar figurinhas com som.',
};

export const viewport: Viewport = { colorScheme: 'dark', themeColor: '#08140d' };

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { user, admin, username } = await getAuthContext();
  return (
    <html lang="pt-BR" className={cn('dark', geist.variable)}>
      <body className="flex min-h-svh flex-col bg-background text-foreground antialiased">
        <SiteHeader userEmail={user?.email || null} username={username} admin={admin} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main>
        <Separator />
        <footer className="mx-auto flex w-full max-w-6xl flex-col items-center gap-2 px-4 py-6 text-center text-sm text-muted-foreground sm:flex-row sm:justify-between sm:px-6">
          <span>Hub comunitário de figurinhas com som. Publique somente conteúdo que você pode compartilhar.</span>
          <nav className="flex items-center" aria-label="Links legais"><Button asChild variant="link" size="sm"><Link href="/privacy">Privacidade</Link></Button><Button asChild variant="link" size="sm"><Link href="/terms">Termos</Link></Button></nav>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
