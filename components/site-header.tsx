'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BASE_PATH } from '@/lib/constants';

function relativePath(pathname: string): string {
  const path = pathname.startsWith(BASE_PATH) ? pathname.slice(BASE_PATH.length) : pathname;
  return path.replace(/\/+$/, '') || '/';
}

export function SiteHeader() {
  const pathname = relativePath(usePathname());

  return (
    <header className="cabecalho">
      <Link className="marca" href="/">
        <span aria-hidden="true">🔊</span> Hub de Figurinhas
      </Link>
      <nav id="nav" aria-label="Navegação principal">
        <Link className={pathname === '/' ? 'ativo' : undefined} href="/">Galeria</Link>
        <Link className={pathname === '/criar' ? 'ativo' : undefined} href="/criar">Criar figurinha</Link>
        <Link className={pathname === '/privacidade' ? 'ativo' : undefined} href="/privacidade">Privacidade</Link>
        <Link className={pathname === '/termos' ? 'ativo' : undefined} href="/termos">Termos</Link>
      </nav>
    </header>
  );
}
