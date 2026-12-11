'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ImagePlus, Images, LoaderCircle, LogIn, LogOut, ShieldCheck, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { BASE_PATH } from '@/lib/constants';
import { getSupabaseBrowser } from '@/lib/supabase/client';

function relativePath(pathname: string): string {
  const path = pathname.startsWith(BASE_PATH) ? pathname.slice(BASE_PATH.length) : pathname;
  return path.replace(/\/+$/, '') || '/';
}

export function SiteHeader({ userEmail, admin }: { userEmail: string | null; admin: boolean }) {
  const pathname = relativePath(usePathname());
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  async function logout() {
    setLeaving(true);
    await getSupabaseBrowser().auth.signOut();
    router.replace('/');
    router.refresh();
    setLeaving(false);
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur-xl">
      <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-col gap-2 px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Link className="flex items-center gap-2 font-semibold tracking-tight" href="/"><span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Volume2 className="size-4" aria-hidden="true" /></span>Hub de Figurinhas</Link>
        <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Navegação principal">
          <Button asChild variant={pathname === '/' ? 'secondary' : 'ghost'} size="sm"><Link href="/"><Images data-icon="inline-start" />Galeria</Link></Button>
          {userEmail && <Button asChild variant={pathname === '/criar' ? 'secondary' : 'ghost'} size="sm"><Link href="/criar"><ImagePlus data-icon="inline-start" />Criar</Link></Button>}
          {admin && <Button asChild variant={pathname === '/admin' ? 'secondary' : 'ghost'} size="sm"><Link href="/admin"><ShieldCheck data-icon="inline-start" />Moderar</Link></Button>}
          {!userEmail ? (
            <Button asChild variant={pathname === '/login' ? 'secondary' : 'outline'} size="sm"><Link href="/login"><LogIn data-icon="inline-start" />Entrar</Link></Button>
          ) : (
            <Button type="button" variant="outline" size="sm" disabled={leaving} onClick={logout}>{leaving ? <LoaderCircle className="animate-spin" /> : <LogOut data-icon="inline-start" />}Sair</Button>
          )}
        </nav>
      </div>
    </header>
  );
}
