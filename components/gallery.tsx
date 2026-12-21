'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent, type MouseEvent } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Flag,
  ImageIcon,
  ImagePlus,
  LoaderCircle,
  Search,
  Send,
  Trash2,
  TriangleAlert,
  UserRound,
  Volume2,
} from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import type { GalleryResponse, StickerStatus, StickerView } from '@/lib/types';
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'data desconhecida'
    : date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'A operação falhou.';
}

const STATUS_LABELS: Record<Exclude<StickerStatus, 'approved'>, string> = {
  pending: 'Na fila de análise',
  processing: 'Analisando conteúdo',
  manual_review: 'Em revisão manual',
  blocked: 'Bloqueada pela análise',
  rejected: 'Rejeitada pela curadoria',
};

const REPORT_REASONS = [
  ['nsfw', 'Conteúdo sexual ou nudez'],
  ['spam', 'Spam ou conteúdo enganoso'],
  ['violence', 'Violência'],
  ['hate', 'Ódio ou assédio'],
  ['copyright', 'Direitos autorais'],
  ['privacy', 'Exposição de dados pessoais'],
  ['other', 'Outro motivo'],
] as const;

function ReportStickerDialog({ item }: { item: StickerView }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('nsfw');
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError('');
    try {
      await apiRequest<{ ok: true }>(`/stickers/${item.id}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, details }),
      });
      setSent(true);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSending(false);
    }
  }

  function changeOpen(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setReason('nsfw');
      setDetails('');
      setError('');
      setSent(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild><Button className="w-full" type="button" variant="outline" size="sm"><Flag data-icon="inline-start" />Denunciar</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Denunciar figurinha</DialogTitle><DialogDescription>A denúncia será analisada pela curadoria. A figurinha não é ocultada automaticamente.</DialogDescription></DialogHeader>
        {sent ? (
          <Alert><CheckCircle2 className="text-primary" /><AlertTitle>Denúncia recebida</AlertTitle><AlertDescription>Você não precisa enviar outra denúncia para esta figurinha.</AlertDescription></Alert>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-2"><Label htmlFor={`report-reason-${item.id}`}>Motivo</Label><select id={`report-reason-${item.id}`} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={reason} disabled={sending} onChange={(event) => setReason(event.target.value)}>{REPORT_REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
            <div className="space-y-2"><Label htmlFor={`report-details-${item.id}`}>Detalhes opcionais</Label><textarea id={`report-details-${item.id}`} className="min-h-24 w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm" maxLength={500} value={details} disabled={sending} onChange={(event) => setDetails(event.target.value)} /><p className="text-xs text-muted-foreground">Até 500 caracteres. Não inclua dados pessoais.</p></div>
            {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Não foi possível denunciar</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
            <Button className="w-full" type="submit" disabled={sending}>{sending ? <><LoaderCircle className="animate-spin" />Enviando…</> : <><Send data-icon="inline-start" />Enviar denúncia</>}</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StickerCard({ item, onOpen, onDelete }: { item: StickerView; onOpen: () => void; onDelete: () => Promise<void> }) {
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
      <Button type="button" variant="ghost" className="relative h-auto w-full overflow-hidden rounded-b-none rounded-t-xl p-0" aria-label={`Abrir e ouvir ${item.titulo}`} onClick={onOpen}>
        <span className="flex aspect-square w-full items-center justify-center bg-muted">
          {/* As imagens são WebP públicos servidos pelo Supabase Storage. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="size-full object-contain transition-transform duration-300 group-hover/button:scale-105" src={item.imageUrl} alt="" loading="lazy" />
        </span>
        <Badge className="absolute right-2 bottom-2"><Volume2 className="size-3" />Ouvir</Badge>
        {item.animada && <Badge className="absolute bottom-2 left-2" variant="secondary">Animada</Badge>}
      </Button>
      <CardHeader className="pt-4">
        <CardTitle className="line-clamp-2">{item.titulo}</CardTitle>
        <CardDescription className="flex items-center gap-1"><UserRound className="size-3.5" />Enviado por: @{item.autor}</CardDescription>
        <CardDescription className="flex items-center gap-1"><CalendarDays className="size-3.5" />{formatDate(item.quando)}</CardDescription>
        {item.meu && item.status !== 'approved' && <Badge className="mt-1 w-fit" variant={item.status === 'blocked' || item.status === 'rejected' ? 'destructive' : 'outline'}>{STATUS_LABELS[item.status]}</Badge>}
      </CardHeader>
      {(item.podeDenunciar || item.podeApagar) && (
        <CardContent className="mt-auto space-y-2 pb-4">
          {item.podeDenunciar && <ReportStickerDialog item={item} />}
          {item.podeApagar && (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button className="w-full" variant="destructive" size="sm"><Trash2 data-icon="inline-start" />Apagar envio</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Apagar esta figurinha?</AlertDialogTitle>
                  <AlertDialogDescription>O WebP, o som Opus e o registro serão removidos. Esta ação não pode ser desfeita.</AlertDialogDescription>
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
          )}
        </CardContent>
      )}
    </Card>
  );
}

function GallerySkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" role="status" aria-live="polite" aria-label="Carregando figurinhas">
      {Array.from({ length: 4 }, (_, index) => (
        <Card key={index} className="gap-4 py-0 pb-4"><Skeleton className="aspect-square w-full rounded-b-none rounded-t-xl" /><CardContent className="space-y-2"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-2/3" /></CardContent></Card>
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
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setRefreshVersion((current) => current + 1), 50 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const route = `/stickers${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`;
        const result = await apiRequest<GalleryResponse>(route, { signal: controller.signal });
        setItems(result.itens);
        setSelected((current) => current ? result.itens.find((item) => item.id === current.id) || null : null);
      } catch (requestError) {
        if (!(requestError instanceof DOMException && requestError.name === 'AbortError')) setError(errorMessage(requestError));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query ? 250 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, refreshVersion]);

  async function deleteItem(item: StickerView): Promise<void> {
    await apiRequest<{ ok: true }>(`/stickers/${item.id}`, { method: 'DELETE' });
    setItems((current) => current.filter((candidate) => candidate.id !== item.id));
    if (selected?.id === item.id) setSelected(null);
  }

  const emptyMessage = query.trim() ? 'Nenhuma figurinha corresponde à busca.' : 'O hub ainda está vazio. Envie a primeira figurinha com som.';

  return (
    <div className="space-y-8">
      <section className="grid gap-6 rounded-3xl border bg-gradient-to-br from-primary/15 via-card to-card p-6 shadow-sm sm:p-10 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="space-y-4">
          <Badge variant="secondary">Figurinhas com som · comunidade</Badge>
          <div className="space-y-2">
            <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">Hub comunitário de figurinhas com som</h1>
            <p className="max-w-2xl text-pretty text-muted-foreground">Descubra figurinhas da comunidade, toque para ouvir e envie suas combinações de WebP com Opus.</p>
          </div>
        </div>
        <Button asChild size="lg"><Link href="/create"><ImagePlus data-icon="inline-start" />Enviar figurinha</Link></Button>
      </section>

      <section className="space-y-5" aria-labelledby="gallery-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><h2 id="gallery-heading" className="text-xl font-semibold">Galeria</h2><p className="text-sm text-muted-foreground">Pesquise por nome ou por quem enviou.</p></div>
          <div className="relative w-full sm:max-w-sm"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nome ou autor…" aria-label="Procurar figurinha" /></div>
        </div>

        {!loading && <p className="sr-only" role="status" aria-live="polite">{error ? 'A galeria não pôde ser carregada.' : `${items.length} figurinha${items.length === 1 ? '' : 's'} encontrada${items.length === 1 ? '' : 's'}.`}</p>}
        {loading && <GallerySkeleton />}
        {!loading && error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Não foi possível carregar a galeria</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
        {!loading && !error && items.length === 0 && (
          <Card className="border-dashed py-12 text-center"><CardHeader className="items-center"><span className="flex size-12 items-center justify-center rounded-xl bg-muted"><ImageIcon className="size-6 text-muted-foreground" /></span><CardTitle>{emptyMessage}</CardTitle><CardDescription>Escolha uma imagem e um áudio; o editor prepara os formatos finais.</CardDescription></CardHeader>{!query.trim() && <CardContent><Button asChild variant="outline"><Link href="/create">Enviar a primeira</Link></Button></CardContent>}</Card>
        )}
        {!loading && !error && items.length > 0 && (
          <ul className="grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">{items.map((item) => <li key={item.id}><StickerCard item={item} onOpen={() => setSelected(item)} onDelete={() => deleteItem(item)} /></li>)}</ul>
        )}
      </section>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        {selected && (
          <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader><DialogTitle>{selected.titulo}</DialogTitle><DialogDescription>Enviado por: @{selected.autor} · som de {selected.segundos.toFixed(1)} s</DialogDescription></DialogHeader>
            <div className="overflow-hidden rounded-xl bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="max-h-[65vh] w-full object-contain" src={selected.imageUrl} alt={selected.titulo} />
            </div>
            <audio className="w-full" src={selected.soundUrl} controls preload="metadata" />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
