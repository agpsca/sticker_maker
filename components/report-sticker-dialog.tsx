'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, Flag, LoaderCircle, Send, TriangleAlert } from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import type { StickerView } from '@/lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

const REPORT_REASONS = [
  ['nsfw', 'Conteúdo sexual ou nudez'], ['spam', 'Spam ou conteúdo enganoso'], ['violence', 'Violência'], ['hate', 'Ódio ou assédio'], ['copyright', 'Direitos autorais'], ['privacy', 'Exposição de dados pessoais'], ['other', 'Outro motivo'],
] as const;

function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'A operação falhou.'; }

export function ReportStickerDialog({ item }: { item: StickerView }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('nsfw');
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSending(true); setError('');
    try { await apiRequest<{ ok: true }>(`/stickers/${item.id}/report`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason, details }) }); setSent(true); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setSending(false); }
  }
  function changeOpen(nextOpen: boolean) { setOpen(nextOpen); if (!nextOpen) { setReason('nsfw'); setDetails(''); setError(''); setSent(false); } }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button className="w-full" type="button" variant="ghost" size="sm"><Flag data-icon="inline-start" />Denunciar</Button></DialogTrigger>
    <DialogContent className="sm:max-w-md">
      <DialogHeader><DialogTitle>Denunciar figurinha</DialogTitle><DialogDescription>A curadoria analisa a denúncia. O conteúdo continua visível até haver uma decisão.</DialogDescription></DialogHeader>
      {sent ? <Alert><CheckCircle2 className="text-primary" /><AlertTitle>Denúncia enviada</AlertTitle><AlertDescription>Esta figurinha já foi encaminhada para análise.</AlertDescription></Alert> : <form className="space-y-4" onSubmit={submit}>
        <div className="space-y-2"><Label htmlFor={`report-reason-${item.id}`}>Motivo</Label><select id={`report-reason-${item.id}`} className="min-h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:ring-3 focus-visible:ring-ring/30" value={reason} disabled={sending} onChange={(event) => setReason(event.target.value)}>{REPORT_REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor={`report-details-${item.id}`}>Detalhes opcionais</Label><textarea id={`report-details-${item.id}`} className="min-h-24 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:ring-3 focus-visible:ring-ring/30" maxLength={500} value={details} disabled={sending} onChange={(event) => setDetails(event.target.value)} /><p className="text-xs text-muted-foreground">Até 500 caracteres. Não informe dados pessoais.</p></div>
        {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Não foi possível enviar a denúncia</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
        <Button className="w-full" type="submit" disabled={sending}>{sending ? <><LoaderCircle className="animate-spin" />Enviando…</> : <><Send data-icon="inline-start" />Enviar denúncia</>}</Button>
      </form>}
    </DialogContent>
  </Dialog>;
}
