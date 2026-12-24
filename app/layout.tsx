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
export const metadata: Metadata = { title: { default: 'Sticker Maker', template: '%s · Sticker Maker' }, description: 'Hub comunitário com curadoria para figurinhas com som.' };
export const viewport: Viewport = { colorScheme: 'dark', themeColor: '#171422' };

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { user, admin, username } = await getAuthContext();
  return <html lang="pt-BR" className={cn('dark', geist.variable)}><body className="flex min-h-svh flex-col bg-background text-foreground antialiased"><SiteHeader userEmail={user?.email || null} username={username} admin={admin} /><main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main><Separator /><footer className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-7 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6"><div className="space-y-1"><p className="max-w-xl leading-relaxed text-muted-foreground">Um laboratório comunitário para publicar figurinhas com som. Envie apenas conteúdo que você pode compartilhar.</p><p>Feito com amor por <a href="https://github.com/agpsca" className="text-primary underline underline-offset-4">agpsca</a>.</p></div><nav className="flex items-center gap-3" aria-label="Links legais"><Button asChild variant="link" size="sm"><Link href="/privacy">Privacidade</Link></Button><Button asChild variant="link" size="sm"><Link href="/terms">Termos</Link></Button></nav></footer><Analytics /></body></html>;
}
