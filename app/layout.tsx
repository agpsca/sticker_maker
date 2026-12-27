import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import { Geist } from 'next/font/google';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { BookOpen, FileText, Heart, ShieldCheck } from 'lucide-react';
import { SiteHeader } from '@/components/site-header';
import { getAuthContext } from '@/lib/server/auth';
import { cn } from '@/lib/utils';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' });
export const metadata: Metadata = { title: { default: 'Sticker Maker', template: '%s · Sticker Maker' }, description: 'Hub comunitário com curadoria para figurinhas com som.' };
export const viewport: Viewport = { colorScheme: 'dark', themeColor: '#171422' };

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { user, admin, username } = await getAuthContext();
  return <html lang="pt-BR" className={cn('dark', geist.variable)}>
    <body className="flex min-h-svh flex-col bg-background text-foreground antialiased">
      <SiteHeader userEmail={user?.email || null} username={username} admin={admin} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 py-2 text-xs text-muted-foreground sm:px-6">
          <p lang="en" className="inline-flex items-center gap-1">made with <Heart aria-hidden="true" className="size-3.5 fill-current text-rose-400" /><span className="sr-only">love</span> by <a className="py-1 underline underline-offset-4 hover:text-foreground" href="https://github.com/agpsca">agpsca</a></p>
          <nav className="flex flex-wrap gap-x-4" aria-label="Rodapé">
            <Link className="inline-flex min-h-8 items-center gap-1 hover:text-foreground hover:underline" href="/como-enviar"><BookOpen aria-hidden="true" className="size-3.5" />Guia do WhatsApp</Link>
            <Link className="inline-flex min-h-8 items-center gap-1 hover:text-foreground hover:underline" href="/privacy"><ShieldCheck aria-hidden="true" className="size-3.5" />Privacidade</Link>
            <Link className="inline-flex min-h-8 items-center gap-1 hover:text-foreground hover:underline" href="/terms"><FileText aria-hidden="true" className="size-3.5" />Termos de uso</Link>
          </nav>
        </div>
      </footer>
      <Analytics />
    </body>
  </html>;
}
