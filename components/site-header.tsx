'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ImagePlus, Images, LoaderCircle, LogIn, LogOut, ShieldCheck, UserRound, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { getSupabaseBrowser } from '@/lib/supabase/client';

function relativePath(pathname: string): string { return pathname.replace(/\/+$/, '') || '/'; }

export function SiteHeader({ userEmail, username, admin }: { userEmail: string | null; username: string | null; admin: boolean }) {
  const pathname = relativePath(usePathname()); const router = useRouter(); const [leaving, setLeaving] = useState(false); const [logoutError, setLogoutError] = useState('');
  async function logout() { setLeaving(true); setLogoutError(''); try { const { error } = await getSupabaseBrowser().auth.signOut({ scope: 'local' }); if (error) throw error; router.replace('/'); router.refresh(); } catch { setLogoutError('Não foi possível encerrar a sessão. Tente novamente.'); } finally { setLeaving(false); } }
  return <header className="border-b border-border bg-background">
    <div className="mx-auto flex min-h-12 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
      <Link className="flex shrink-0 items-center gap-2 font-heading text-sm font-bold tracking-tight" href="/"><span className="flex size-7 items-center justify-center text-muted-foreground"><Volume2 className="size-4" aria-hidden="true" /></span><span className="sr-only sm:not-sr-only">Sticker Maker</span></Link>
      <nav className="flex min-w-0 items-center gap-0.5 text-muted-foreground" aria-label="Navegação principal">
        <Button asChild variant={pathname === '/' ? 'secondary' : 'ghost'} size="sm"><Link href="/"><Images data-icon="inline-start" /><span className="sr-only sm:not-sr-only">Galeria</span></Link></Button>
        {userEmail && <Button asChild variant={pathname === '/create' ? 'secondary' : 'ghost'} size="sm"><Link href="/create"><ImagePlus data-icon="inline-start" /><span className="sr-only sm:not-sr-only">Enviar</span></Link></Button>}
        {admin && <Button asChild variant={pathname === '/admin' ? 'secondary' : 'ghost'} size="sm"><Link href="/admin"><ShieldCheck data-icon="inline-start" /><span className="sr-only sm:not-sr-only">Curadoria</span></Link></Button>}
        {userEmail && <Button asChild variant={pathname === '/profile' ? 'secondary' : 'ghost'} size="sm"><Link href="/profile"><UserRound data-icon="inline-start" /><span className="sr-only sm:not-sr-only">{username ? `@${username}` : 'Perfil'}</span></Link></Button>}
        {!userEmail ? <Button asChild variant={pathname === '/login' ? 'secondary' : 'ghost'} size="sm"><Link href="/login"><LogIn data-icon="inline-start" /><span className="sr-only sm:not-sr-only">Entrar</span></Link></Button> : <Button type="button" variant="ghost" size="sm" disabled={leaving} onClick={logout} aria-label="Sair da conta">{leaving ? <LoaderCircle className="animate-spin" /> : <LogOut />}</Button>}
      </nav>
    </div>
    {logoutError && <p className="mx-auto max-w-6xl px-4 pb-2 text-sm text-destructive sm:px-6" role="alert">{logoutError}</p>}
  </header>;
}
