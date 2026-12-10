'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ImagePlus, Images, ShieldCheck, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BASE_PATH } from '@/lib/constants';

function relativePath(pathname: string): string {
  const path = pathname.startsWith(BASE_PATH) ? pathname.slice(BASE_PATH.length) : pathname;
  return path.replace(/\/+$/, '') || '/';
}

export function SiteHeader() {
  const pathname = relativePath(usePathname());

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur-xl">
      <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-col gap-2 px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Link className="flex items-center gap-2 font-semibold tracking-tight" href="/">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Volume2 className="size-4" aria-hidden="true" />
          </span>
          Hub de Figurinhas
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Navegação principal">
          <Button asChild variant={pathname === '/' ? 'secondary' : 'ghost'} size="sm">
            <Link href="/"><Images data-icon="inline-start" />Galeria</Link>
          </Button>
          <Button asChild variant={pathname === '/criar' ? 'secondary' : 'ghost'} size="sm">
            <Link href="/criar"><ImagePlus data-icon="inline-start" />Criar</Link>
          </Button>
          <Button asChild variant={pathname === '/privacidade' || pathname === '/termos' ? 'secondary' : 'ghost'} size="sm">
            <Link href="/privacidade"><ShieldCheck data-icon="inline-start" />Privacidade</Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
