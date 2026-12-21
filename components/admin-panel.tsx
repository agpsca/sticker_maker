'use client';

import { useEffect, useState } from 'react';
import { Check, EyeOff, Flag, LoaderCircle, ShieldCheck, Trash2, TriangleAlert, X } from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import type { GalleryResponse, StickerView } from '@/lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

type ReportReason = 'nsfw' | 'spam' | 'violence' | 'hate' | 'copyright' | 'privacy' | 'other';

interface AdminReportItem {
  id: string;
  motivo: ReportReason;
  detalhes: string | null;
  criadaEm: string;
  figurinha: {
    id: string;
    titulo: string;
    autor: string;
    imageUrl: string | null;
    soundUrl: string | null;
    animada: boolean;
    segundos: number;
    status: string;
    quando: string;
  };
}

const REPORT_LABELS: Record<ReportReason, string> = {
  nsfw: 'Conteúdo sexual ou nudez',
  spam: 'Spam ou conteúdo enganoso',
  violence: 'Violência',
  hate: 'Ódio ou assédio',
  copyright: 'Direitos autorais',
  privacy: 'Exposição de dados pessoais',
  other: 'Outro motivo',
};

export function AdminPanel() {
  const [reviewItems, setReviewItems] = useState<StickerView[]>([]);
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      apiRequest<GalleryResponse>('/admin/stickers', { signal: controller.signal }),
      apiRequest<{ itens: AdminReportItem[] }>('/admin/reports', { signal: controller.signal }),
    ])
      .then(([reviewResult, reportResult]) => {
        setReviewItems(reviewResult.itens);
        setReports(reportResult.itens);
      })
      .catch((failure: unknown) => {
        if (!(failure instanceof DOMException && failure.name === 'AbortError')) setError(failure instanceof Error ? failure.message : 'Falha ao carregar.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  async function moderateReview(item: StickerView, action: 'approved' | 'rejected' | 'deleted') {
    setWorkingId(`review:${item.id}`);
    setError('');
    try {
      if (action === 'deleted') await apiRequest<{ ok: true }>(`/stickers/${item.id}`, { method: 'DELETE' });
      else await apiRequest<{ ok: true }>(`/admin/stickers/${item.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: action }) });
      setReviewItems((current) => current.filter((candidate) => candidate.id !== item.id));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'A operação falhou.');
    } finally {
      setWorkingId('');
    }
  }

  async function resolveReport(report: AdminReportItem, action: 'dismiss' | 'hide' | 'deleted') {
    setWorkingId(`report:${report.id}`);
    setError('');
    try {
      if (action === 'deleted') {
        await apiRequest<{ ok: true }>(`/stickers/${report.figurinha.id}`, { method: 'DELETE' });
      } else {
        if (action === 'hide') {
          await apiRequest<{ ok: true }>(`/admin/stickers/${report.figurinha.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'rejected' }),
          });
        }
        await apiRequest<{ ok: true }>(`/admin/reports/${report.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: action === 'dismiss' ? 'dismiss' : 'actioned',
            moderatorNote: action === 'hide' ? 'Ocultada pela curadoria.' : null,
          }),
        });
      }
      setReports((current) => current.filter((candidate) => action === 'dismiss'
        ? candidate.id !== report.id
        : candidate.figurinha.id !== report.figurinha.id));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'A operação falhou.');
    } finally {
      setWorkingId('');
    }
  }

  return (
    <div className="space-y-10">
      <div className="space-y-2"><Badge variant="secondary"><ShieldCheck />Curadoria</Badge><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Moderação</h1><p className="text-muted-foreground">Analise denúncias e resultados incertos da automação NSFW.</p></div>
      {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Falha na moderação</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {loading && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Carregando moderação">{Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-96 rounded-xl" />)}</div>}

      {!loading && (
        <section className="space-y-4" aria-labelledby="reports-heading">
          <div><h2 id="reports-heading" className="text-2xl font-semibold">Denúncias abertas</h2><p className="text-sm text-muted-foreground">Denúncias não ocultam conteúdo automaticamente.</p></div>
          {reports.length === 0 ? <Card className="border-dashed py-10 text-center"><CardHeader><CardTitle>Nenhuma denúncia aberta</CardTitle><CardDescription>A fila de denúncias está vazia.</CardDescription></CardHeader></Card> : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{reports.map((report) => (
              <Card key={report.id} className="py-0">
                {report.figurinha.imageUrl ? <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="aspect-square w-full bg-black object-contain" src={report.figurinha.imageUrl} alt={report.figurinha.titulo} />
                </> : <div className="flex aspect-square items-center justify-center bg-muted text-sm text-muted-foreground">Imagem indisponível</div>}
                <CardHeader><Badge className="w-fit" variant="destructive"><Flag />{REPORT_LABELS[report.motivo]}</Badge><CardTitle>{report.figurinha.titulo}</CardTitle><CardDescription>Enviado por: @{report.figurinha.autor} · {report.figurinha.segundos.toFixed(1)} s</CardDescription></CardHeader>
                <CardContent className="space-y-3">{report.detalhes && <p className="whitespace-pre-wrap text-sm">{report.detalhes}</p>}{report.figurinha.soundUrl && <audio className="w-full" src={report.figurinha.soundUrl} controls preload="metadata" />}</CardContent>
                <CardFooter className="grid grid-cols-3 gap-2 py-3"><Button size="sm" variant="outline" disabled={Boolean(workingId)} onClick={() => resolveReport(report, 'dismiss')}><Check />Manter</Button><Button size="sm" variant="outline" disabled={Boolean(workingId)} onClick={() => resolveReport(report, 'hide')}><EyeOff />Ocultar</Button><Button size="sm" variant="destructive" disabled={Boolean(workingId)} onClick={() => resolveReport(report, 'deleted')}>{workingId === `report:${report.id}` ? <LoaderCircle className="animate-spin" /> : <Trash2 />}Excluir</Button></CardFooter>
              </Card>
            ))}</div>
          )}
        </section>
      )}

      {!loading && (
        <section className="space-y-4" aria-labelledby="ai-review-heading">
          <div><h2 id="ai-review-heading" className="text-2xl font-semibold">Revisão da automação</h2><p className="text-sm text-muted-foreground">Somente animações e resultados NSFW incertos aparecem aqui.</p></div>
          {reviewItems.length === 0 ? <Card className="border-dashed py-10 text-center"><CardHeader><CardTitle>Nenhuma revisão pendente</CardTitle><CardDescription>A automação não deixou casos para análise manual.</CardDescription></CardHeader></Card> : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{reviewItems.map((item) => (
              <Card key={item.id} className="py-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="aspect-square w-full bg-black object-contain" src={item.imageUrl} alt={item.titulo} />
                <CardHeader><CardTitle>{item.titulo}</CardTitle><CardDescription>Enviado por: @{item.autor} · {item.segundos.toFixed(1)} s</CardDescription></CardHeader>
                <CardContent><audio className="w-full" src={item.soundUrl} controls preload="metadata" /></CardContent>
                <CardFooter className="grid grid-cols-3 gap-2 py-3"><Button size="sm" disabled={Boolean(workingId)} onClick={() => moderateReview(item, 'approved')}>{workingId === `review:${item.id}` ? <LoaderCircle className="animate-spin" /> : <Check />}Aprovar</Button><Button size="sm" variant="outline" disabled={Boolean(workingId)} onClick={() => moderateReview(item, 'rejected')}><X />Rejeitar</Button><Button size="sm" variant="destructive" disabled={Boolean(workingId)} onClick={() => moderateReview(item, 'deleted')}><Trash2 />Excluir</Button></CardFooter>
              </Card>
            ))}</div>
          )}
        </section>
      )}
    </div>
  );
}
