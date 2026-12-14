'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ImagePlus, Images, LoaderCircle, LogIn, LogOut, ShieldCheck, UserRound, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { BASE_PATH } from '@/lib/constants';
import { getSupabaseBrowser } from '@/lib/supabase/client';

function relativePath(pathname: string): string {
  const path = pathname.startsWith(BASE_PATH) ? pathname.slice(BASE_PATH.length) : pathname;
  return path.replace(/\/+$/, '') || '/';
}

export function SiteHeader({ userEmail, username, admin }: { userEmail: string | null; username: string | null; admin: boolean }) {
  const pathname = relativePath(usePathname());
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  async function logout() {
    setLeaving(true);
    setLogoutError('');
    try {
      const { error } = await getSupabaseBrowser().auth.signOut({ scope: 'local' });
      if (error) throw error;
      router.replace('/');
      router.refresh();
    } catch {
      setLogoutError('Não foi possível encerrar a sessão. Tente novamente.');
    } finally {
      setLeaving(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur-xl">
      <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-col gap-2 px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Link className="flex items-center gap-2 font-semibold tracking-tight" href="/"><span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Volume2 className="size-4" aria-hidden="true" /></span>Hub de Figurinhas</Link>
        {logoutError && <span className="text-sm text-destructive" role="alert">{logoutError}</span>}
        <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Navegação principal">
          {userEmail && <Button asChild variant={pathname === '/perfil' ? 'secondary' : 'ghost'} size="sm"><Link href="/perfil"><UserRound data-icon="inline-start" />{username ? `@${username}` : 'Perfil'}</Link></Button>}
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
