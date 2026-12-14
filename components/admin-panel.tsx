'use client';

import { useEffect, useState } from 'react';
import { Check, LoaderCircle, ShieldCheck, Trash2, TriangleAlert, X } from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import type { GalleryResponse, StickerView } from '@/lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function AdminPanel() {
  const [items, setItems] = useState<StickerView[]>([]);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<GalleryResponse>('/admin/stickers', { signal: controller.signal })
      .then((result) => setItems(result.itens))
      .catch((failure: unknown) => {
        if (!(failure instanceof DOMException && failure.name === 'AbortError')) setError(failure instanceof Error ? failure.message : 'Falha ao carregar.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  async function moderate(item: StickerView, action: 'approved' | 'rejected' | 'deleted') {
    setWorkingId(item.id);
    setError('');
    try {
      if (action === 'deleted') await apiRequest<{ ok: true }>(`/figurinhas/${item.id}`, { method: 'DELETE' });
      else await apiRequest<{ ok: true }>(`/admin/stickers/${item.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: action }) });
      setItems((current) => current.filter((candidate) => candidate.id !== item.id));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'A operação falhou.');
    } finally {
      setWorkingId('');
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2"><Badge variant="secondary"><ShieldCheck />Administração</Badge><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Moderação</h1><p className="text-muted-foreground">Aprove, rejeite ou exclua os envios pendentes.</p></div>
      {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Falha na moderação</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {loading && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-96 rounded-xl" />)}</div>}
      {!loading && items.length === 0 && <Card className="border-dashed py-12 text-center"><CardHeader><CardTitle>Nenhum envio pendente</CardTitle><CardDescription>A fila de moderação está vazia.</CardDescription></CardHeader></Card>}
      {!loading && items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <Card key={item.id} className="py-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="aspect-square w-full bg-black object-contain" src={item.imageUrl} alt={item.titulo} />
              <CardHeader><CardTitle>{item.titulo}</CardTitle><CardDescription>Enviado por: @{item.autor} · {item.segundos.toFixed(1)} s</CardDescription></CardHeader>
              <CardContent><audio className="w-full" src={item.soundUrl} controls preload="metadata" /></CardContent>
              <CardFooter className="grid grid-cols-3 gap-2 py-3">
                <Button size="sm" disabled={Boolean(workingId)} onClick={() => moderate(item, 'approved')}>{workingId === item.id ? <LoaderCircle className="animate-spin" /> : <Check />}Aprovar</Button>
                <Button size="sm" variant="outline" disabled={Boolean(workingId)} onClick={() => moderate(item, 'rejected')}><X />Rejeitar</Button>
                <Button size="sm" variant="destructive" disabled={Boolean(workingId)} onClick={() => moderate(item, 'deleted')}><Trash2 />Excluir</Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
