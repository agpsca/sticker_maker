'use client';
/* eslint-disable @next/next/no-img-element -- URLs assinadas do Storage são exibidas sem otimização do Next. */

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ImageIcon, ImagePlus, Search, TriangleAlert } from 'lucide-react';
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
  return <div className="grid grid-cols-2 gap-px overflow-hidden border border-border bg-border sm:grid-cols-3 lg:grid-cols-4" role="status" aria-live="polite" aria-label="Carregando figurinhas">
    {Array.from({ length: 8 }, (_, index) => <div key={index} className="bg-card p-3"><Skeleton className="aspect-square w-full rounded-none" /><Skeleton className="mt-3 h-4 w-4/5" /><Skeleton className="mt-2 h-3 w-3/5" /></div>)}
  </div>;
}

export function Gallery() {
  const [query, setQuery] = useState(''); const [items, setItems] = useState<StickerView[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [selected, setSelected] = useState<StickerView | null>(null); const [refreshVersion, setRefreshVersion] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => setRefreshVersion((current) => current + 1), 50 * 60 * 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { const controller = new AbortController(); const timer = window.setTimeout(async () => { setLoading(true); setError(''); try { const route = `/stickers${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`; const result = await apiRequest<GalleryResponse>(route, { signal: controller.signal }); setItems(result.itens); setSelected((current) => current ? result.itens.find((item) => item.id === current.id) || null : null); } catch (requestError) { if (!(requestError instanceof DOMException && requestError.name === 'AbortError')) setError(errorMessage(requestError)); } finally { if (!controller.signal.aborted) setLoading(false); } }, query ? 250 : 0); return () => { window.clearTimeout(timer); controller.abort(); }; }, [query, refreshVersion]);
  async function deleteItem(item: StickerView): Promise<void> { await apiRequest<{ ok: true }>(`/stickers/${item.id}`, { method: 'DELETE' }); setItems((current) => current.filter((candidate) => candidate.id !== item.id)); if (selected?.id === item.id) setSelected(null); }
  const emptyTitle = query.trim() ? 'Nenhuma figurinha encontrada' : 'Ainda não há figurinhas publicadas';
  const emptyDescription = query.trim() ? 'Tente outro nome ou autor.' : 'Envie uma imagem e um trecho de áudio para abrir a galeria.';

  return <div className="space-y-8">
    <PageHeading eyebrow="Laboratório comunitário" title="Figurinhas com som, feitas para circular." description="Veja o que foi publicado pela comunidade. Toque em uma figurinha para ouvir o áudio." action={<Button asChild size="lg"><Link href="/create"><ImagePlus data-icon="inline-start" />Enviar figurinha</Link></Button>} />
    <section className="space-y-4" aria-labelledby="gallery-heading">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="lab-kicker">Acervo</p><h2 id="gallery-heading" className="mt-1 text-xl font-semibold">Galeria</h2></div><div className="relative w-full sm:max-w-sm"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nome ou autor" aria-label="Buscar figurinhas" /></div></div>
      {!loading && <p className="sr-only" role="status" aria-live="polite">{error ? 'A galeria não pôde ser carregada.' : `${items.length} figurinha${items.length === 1 ? '' : 's'} encontrada${items.length === 1 ? '' : 's'}.`}</p>}
      {loading && <GallerySkeleton />}
      {!loading && error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Não foi possível carregar a galeria</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {!loading && !error && items.length === 0 && <EmptyState icon={<ImageIcon className="size-5" />} title={emptyTitle} action={!query.trim() ? <Button asChild variant="outline"><Link href="/create">Enviar a primeira figurinha</Link></Button> : undefined}>{emptyDescription}</EmptyState>}
      {!loading && !error && items.length > 0 && <ul className="grid list-none grid-cols-2 gap-px overflow-hidden border border-border bg-border p-0 sm:grid-cols-3 lg:grid-cols-4">{items.map((item) => <li className="bg-background" key={item.id}><StickerCard item={item} onOpen={() => setSelected(item)} onDelete={() => deleteItem(item)} /></li>)}</ul>}
    </section>
    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}>{selected && <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{selected.titulo}</DialogTitle><DialogDescription>@{selected.autor} · {selected.segundos.toFixed(1)} s de áudio</DialogDescription></DialogHeader><div className="lab-checker overflow-hidden bg-muted"><img className="max-h-[65vh] w-full object-contain" src={selected.imageUrl} alt={selected.titulo} /></div><audio className="w-full" src={selected.soundUrl} controls preload="metadata" /><ShareStickerButton item={selected} /></DialogContent>}</Dialog>
  </div>;
}
