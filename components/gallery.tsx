'use client';

import Link from 'next/link';
import { useEffect, useState, type MouseEvent } from 'react';
import {
  CalendarDays,
  ImageIcon,
  ImagePlus,
  LoaderCircle,
  Search,
  Trash2,
  TriangleAlert,
  UserRound,
  Volume2,
} from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import type { GalleryResponse, StickerView } from '@/lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

function formatDate(value: number): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'data desconhecida'
    : date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'A operação falhou.';
}

function StickerCard({
  item,
  onOpen,
  onDelete,
}: {
  item: StickerView;
  onOpen: () => void;
  onDelete: () => Promise<void>;
}) {
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  async function handleDelete(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDeleting(true);
    setDeleteError('');
    try {
      await onDelete();
    } catch (error) {
      setDeleteError(errorMessage(error));
      setDeleting(false);
    }
  }

  return (
    <Card className="h-full gap-0 py-0">
      <Button
        type="button"
        variant="ghost"
        className="relative h-auto w-full overflow-hidden rounded-b-none rounded-t-xl p-0"
        aria-label={`Abrir ${item.titulo}`}
        onClick={onOpen}
      >
        <span className="flex aspect-square w-full items-center justify-center bg-muted">
          {item.coverUrl ? (
            // As capas são uploads locais servidos por uma rota protegida.
            // eslint-disable-next-line @next/next/no-img-element
            <img className="size-full object-cover transition-transform duration-300 group-hover/button:scale-105" src={item.coverUrl} alt="" loading="lazy" />
          ) : (
            <ImageIcon className="size-12 text-muted-foreground" aria-hidden="true" />
          )}
        </span>
        {item.som && <Badge className="absolute right-2 bottom-2"><Volume2 className="size-3" />Som</Badge>}
      </Button>
      <CardHeader className="pt-4">
        <CardTitle className="line-clamp-2">{item.titulo}</CardTitle>
        <CardDescription className="flex items-center gap-1"><UserRound className="size-3.5" />@{item.autor}</CardDescription>
        <CardDescription className="flex items-center gap-1"><CalendarDays className="size-3.5" />{formatDate(item.quando)}</CardDescription>
      </CardHeader>
      {item.meu && (
        <CardContent className="mt-auto pb-4">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button className="w-full" variant="destructive" size="sm"><Trash2 data-icon="inline-start" />Apagar upload</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Apagar esta figurinha?</AlertDialogTitle>
                <AlertDialogDescription>O arquivo e a capa serão removidos do hub. Esta ação não pode ser desfeita.</AlertDialogDescription>
              </AlertDialogHeader>
              {deleteError && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Não foi possível apagar</AlertTitle><AlertDescription>{deleteError}</AlertDescription></Alert>}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
                <AlertDialogAction variant="destructive" disabled={deleting} onClick={handleDelete}>
                  {deleting ? <><LoaderCircle className="animate-spin" />Apagando…</> : 'Apagar definitivamente'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      )}
    </Card>
  );
}

function GallerySkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Carregando figurinhas">
      {Array.from({ length: 4 }, (_, index) => (
        <Card key={index} className="gap-4 py-0 pb-4">
          <Skeleton className="aspect-square w-full rounded-b-none rounded-t-xl" />
          <CardContent className="space-y-2">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-2/3" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function Gallery() {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<StickerView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<StickerView | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const route = `/figurinhas${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`;
        const result = await apiRequest<GalleryResponse>(route, { signal: controller.signal });
        setItems(result.itens);
      } catch (requestError) {
        if (!(requestError instanceof DOMException && requestError.name === 'AbortError')) {
          setError(errorMessage(requestError));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query ? 250 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  async function deleteItem(item: StickerView): Promise<void> {
    await apiRequest<{ ok: true }>(`/figurinhas/${item.id}`, { method: 'DELETE' });
    setItems((current) => current.filter((candidate) => candidate.id !== item.id));
    if (selected?.id === item.id) setSelected(null);
  }

  const emptyMessage = query.trim()
    ? 'Nenhuma figurinha corresponde à busca.'
    : 'O hub ainda está vazio. Envie a primeira figurinha.';

  return (
    <div className="space-y-8">
      <section className="grid gap-6 rounded-3xl border bg-gradient-to-br from-primary/15 via-card to-card p-6 shadow-sm sm:p-10 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="space-y-4">
          <Badge variant="secondary">100% gratuito · sem login</Badge>
          <div className="space-y-2">
            <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">Hub de figurinhas da comunidade</h1>
            <p className="max-w-2xl text-pretty text-muted-foreground">Encontre criações da comunidade e publique as suas usando uma imagem ou um vídeo.</p>
          </div>
        </div>
        <Button asChild size="lg"><Link href="/criar"><ImagePlus data-icon="inline-start" />Criar figurinha</Link></Button>
      </section>

      <section className="space-y-5" aria-labelledby="gallery-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="gallery-heading" className="text-xl font-semibold">Galeria</h2>
            <p className="text-sm text-muted-foreground">Pesquise por título ou pelo nome do autor.</p>
          </div>
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Título ou autor…" aria-label="Procurar figurinha" />
          </div>
        </div>

        {loading && <GallerySkeleton />}
        {!loading && error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Não foi possível carregar a galeria</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
        {!loading && !error && items.length === 0 && (
          <Card className="border-dashed py-12 text-center">
            <CardHeader className="items-center">
              <span className="flex size-12 items-center justify-center rounded-xl bg-muted"><ImageIcon className="size-6 text-muted-foreground" /></span>
              <CardTitle>{emptyMessage}</CardTitle>
              <CardDescription>Você pode adicionar imagens ou vídeos de até 60 MB.</CardDescription>
            </CardHeader>
            {!query.trim() && <CardContent><Button asChild variant="outline"><Link href="/criar">Enviar a primeira</Link></Button></CardContent>}
          </Card>
        )}
        {!loading && !error && items.length > 0 && (
          <ul className="grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item) => (
              <li key={item.id}>
                <StickerCard item={item} onOpen={() => setSelected(item)} onDelete={() => deleteItem(item)} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        {selected && (
          <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>{selected.titulo}</DialogTitle>
              <DialogDescription>Publicado por @{selected.autor}</DialogDescription>
            </DialogHeader>
            <div className="overflow-hidden rounded-xl bg-black">
              {selected.mediaType.startsWith('video/') ? (
                <video className="max-h-[70vh] w-full object-contain" src={selected.mediaUrl} controls autoPlay playsInline />
              ) : (
                // O arquivo é dinâmico e não tem dimensões conhecidas antes do carregamento.
                // eslint-disable-next-line @next/next/no-img-element
                <img className="max-h-[70vh] w-full object-contain" src={selected.mediaUrl} alt={selected.titulo} />
              )}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
