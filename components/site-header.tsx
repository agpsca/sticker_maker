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
  return <header className="sticky top-0 z-40 border-b border-border bg-background/95">
    <div className="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
      <Link className="flex shrink-0 items-center gap-2 font-heading text-sm font-bold tracking-tight" href="/"><span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground"><Volume2 className="size-4" aria-hidden="true" /></span><span className="hidden sm:inline">Sticker Maker</span></Link>
      {logoutError && <span className="sr-only" role="alert">{logoutError}</span>}
      <nav className="flex min-w-0 items-center gap-0.5 overflow-x-auto" aria-label="Navegação principal">
        <Button asChild variant={pathname === '/' ? 'secondary' : 'ghost'} size="sm"><Link href="/"><Images data-icon="inline-start" /><span className="hidden sm:inline">Galeria</span></Link></Button>
        {userEmail && <Button asChild variant={pathname === '/create' ? 'secondary' : 'ghost'} size="sm"><Link href="/create"><ImagePlus data-icon="inline-start" /><span className="hidden sm:inline">Enviar</span></Link></Button>}
        {admin && <Button asChild variant={pathname === '/admin' ? 'secondary' : 'ghost'} size="sm"><Link href="/admin"><ShieldCheck data-icon="inline-start" /><span className="hidden sm:inline">Curadoria</span></Link></Button>}
        {userEmail && <Button asChild variant={pathname === '/profile' ? 'secondary' : 'ghost'} size="sm"><Link href="/profile"><UserRound data-icon="inline-start" /><span className="hidden sm:inline">{username ? `@${username}` : 'Perfil'}</span></Link></Button>}
        {!userEmail ? <Button asChild variant={pathname === '/login' ? 'secondary' : 'outline'} size="sm"><Link href="/login"><LogIn data-icon="inline-start" /><span className="hidden sm:inline">Entrar</span></Link></Button> : <Button type="button" variant="ghost" size="sm" disabled={leaving} onClick={logout} aria-label="Sair da conta">{leaving ? <LoaderCircle className="animate-spin" /> : <LogOut />}</Button>}
      </nav>
    </div>
  </header>;
}
