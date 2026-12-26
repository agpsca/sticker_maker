'use client';
/* eslint-disable @next/next/no-img-element -- URLs assinadas do Storage são exibidas sem otimização do Next. */

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ImageIcon, ImagePlus, Search, TriangleAlert } from 'lucide-react';
import { toggleGalleryAudio } from '@/lib/client/gallery-audio';
import { apiRequest } from '@/lib/client/api';
import type { GalleryResponse, StickerView } from '@/lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/empty-state';
import { PageHeading } from '@/components/page-heading';
import { ShareStickerButton } from '@/components/share-sticker-button';
import { StickerCard } from '@/components/sticker-card';

function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'A operação falhou.'; }

function GallerySkeleton() {
  return <div className="grid grid-cols-[repeat(auto-fill,minmax(min(10rem,49%),1fr))] gap-px overflow-hidden border border-border bg-border" role="status" aria-live="polite" aria-label="Carregando figurinhas">
    {Array.from({ length: 8 }, (_, index) => <div key={index} className="bg-card p-2"><Skeleton className="aspect-[5/4] w-full rounded-none" /><Skeleton className="mt-3 h-4 w-4/5" /><Skeleton className="mt-2 h-3 w-3/5" /></div>)}
  </div>;
}

export function Gallery() {
  const [query, setQuery] = useState(''); const [items, setItems] = useState<StickerView[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [selected, setSelected] = useState<StickerView | null>(null); const [refreshVersion, setRefreshVersion] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const playerRef = useRef<HTMLAudioElement>(null);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);
  const [audioError, setAudioError] = useState('');
  useEffect(() => {
    const player = playerRef.current;
    return () => player?.pause();
  }, []);
  async function listen(item: StickerView) {
    const player = playerRef.current;
    if (!player) return;
    setAudioError('');
    try { await toggleGalleryAudio(player, item.soundUrl); }
    catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setAudioError(`Não foi possível ouvir ${item.titulo}. Tente novamente.`);
    }
  }
  useEffect(() => { const timer = window.setInterval(() => setRefreshVersion((current) => current + 1), 50 * 60 * 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ page: String(page), q: query.trim() });
        const result = await apiRequest<GalleryResponse & { hasNext: boolean }>(`/stickers?${params}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setItems(result.itens);
        setHasNext(result.hasNext);
        setSelected(current => result.itens.find(item => item.id === current?.id) ?? null);
      } catch (failure) {
        if (!controller.signal.aborted) setError(errorMessage(failure));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query ? 250 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, page, refreshVersion]);
  function changePage(next: number) {
    playerRef.current?.pause();
    setAudioError('');
    setLoading(true);
    setPage(next);
  }
  async function deleteItem(item: StickerView): Promise<void> {
    await apiRequest<{ ok: true }>(`/stickers/${item.id}`, { method: 'DELETE' });
    if (selected?.id === item.id) setSelected(null);
    if (items.length === 1 && page > 1 && !hasNext) changePage(page - 1);
    else setRefreshVersion(current => current + 1);
  }
  const emptyTitle = query.trim() ? 'Nenhuma figurinha encontrada' : 'Ainda não há figurinhas publicadas';
  const emptyDescription = query.trim() ? 'Tente outro nome ou autor.' : 'Envie uma imagem e um trecho de áudio para abrir a galeria.';

  return <div className="space-y-8">
    <PageHeading eyebrow="Laboratório comunitário" title="Figurinhas com som, feitas para circular." description="Veja o que foi publicado pela comunidade. Toque em uma figurinha para ouvir o áudio." action={<Button asChild size="lg"><Link href="/create"><ImagePlus data-icon="inline-start" />Enviar figurinha</Link></Button>} />
    <section className="space-y-4" aria-labelledby="gallery-heading">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="lab-kicker">Acervo</p><h2 id="gallery-heading" className="mt-1 text-xl font-semibold">Galeria</h2></div><div className="relative w-full sm:max-w-sm"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" type="search" value={query} onChange={(event) => { changePage(1); setQuery(event.target.value); }} placeholder="Buscar por nome ou autor" aria-label="Buscar figurinhas" /></div></div>
      {!loading && <p className="sr-only" role="status" aria-live="polite">{error ? 'A galeria não pôde ser carregada.' : `${items.length} figurinha${items.length === 1 ? '' : 's'} encontrada${items.length === 1 ? '' : 's'}.`}</p>}
      <audio ref={playerRef} preload="none" onPlaying={event => setPlayingUrl(event.currentTarget.paused ? null : event.currentTarget.getAttribute('src'))} onPause={() => setPlayingUrl(null)} onEnded={() => setPlayingUrl(null)} />
      {audioError && <p role="alert" className="text-sm text-destructive">{audioError}</p>}
      {loading && <GallerySkeleton />}
      {!loading && error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Não foi possível carregar a galeria</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {!loading && !error && items.length === 0 && page === 1 && !hasNext && <EmptyState icon={<ImageIcon className="size-5" />} title={emptyTitle} action={!query.trim() ? <Button asChild variant="outline"><Link href="/create">Enviar a primeira figurinha</Link></Button> : undefined}>{emptyDescription}</EmptyState>}
      {!loading && !error && items.length > 0 && <ul className="grid list-none grid-cols-[repeat(auto-fill,minmax(min(10rem,49%),1fr))] gap-px overflow-hidden border border-border bg-border p-0">{items.map((item) => <li className="bg-background" key={item.id}><StickerCard item={item} playing={playingUrl === item.soundUrl} onListen={() => void listen(item)} onOpen={() => { playerRef.current?.pause(); setSelected(item); }} onDelete={() => deleteItem(item)} /></li>)}</ul>}
      {!loading && !error && !items.length && (page > 1 || hasNext) && <p>Nenhuma figurinha disponível nesta página.</p>}
      {(page > 1 || hasNext) && <nav className="flex items-center justify-center gap-4" aria-label="Paginação da galeria">
        <Button variant="outline" size="sm" disabled={page === 1 || loading} onClick={() => changePage(page - 1)}>Anterior</Button>
        <span aria-current="page" className="text-sm">Página {page}</span>
        <Button variant="outline" size="sm" disabled={!hasNext || loading || Boolean(error)} onClick={() => changePage(page + 1)}>Próxima</Button>
      </nav>}
    </section>
    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}>{selected && <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{selected.titulo}</DialogTitle><DialogDescription>@{selected.autor} · {selected.segundos.toFixed(1)} s de áudio</DialogDescription></DialogHeader><div className="lab-checker overflow-hidden bg-muted"><img className="max-h-[65vh] w-full object-contain" src={selected.imageUrl} alt={selected.titulo} /></div><audio className="w-full" src={selected.soundUrl} controls preload="metadata" /><ShareStickerButton item={selected} /></DialogContent>}</Dialog>
  </div>;
}
