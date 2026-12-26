'use client';
/* eslint-disable @next/next/no-img-element -- URLs assinadas do Storage são exibidas sem otimização do Next. */

import { useState, type MouseEvent } from 'react';
import { CalendarDays, Expand, Pause, LoaderCircle, Trash2, UserRound, Volume2 } from 'lucide-react';
import type { StickerStatus, StickerView } from '@/lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ReportStickerDialog } from '@/components/report-sticker-dialog';

const STATUS_LABELS: Record<Exclude<StickerStatus, 'approved'>, string> = { pending: 'Na fila de análise', processing: 'Em análise automática', manual_review: 'Em revisão manual', blocked: 'Bloqueada pela análise', rejected: 'Rejeitada pela curadoria' };
function formatDate(value: string): string { const date = new Date(value); return Number.isNaN(date.getTime()) ? 'data desconhecida' : date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }); }
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'A operação falhou.'; }

export function StickerCard({ item, playing, onListen, onOpen, onDelete }: { item: StickerView; playing: boolean; onListen: () => void; onOpen: () => void; onDelete: () => Promise<void> }) {
  const [deleting, setDeleting] = useState(false); const [deleteError, setDeleteError] = useState('');
  async function handleDelete(event: MouseEvent<HTMLButtonElement>) { event.preventDefault(); setDeleting(true); setDeleteError(''); try { await onDelete(); } catch (error) { setDeleteError(errorMessage(error)); setDeleting(false); } }
  return <article className="group relative flex h-full flex-col overflow-hidden border border-border bg-card">
    <Button type="button" variant="ghost" className="relative h-auto w-full overflow-hidden rounded-none p-0" aria-label={`${playing ? 'Pausar' : 'Ouvir'} ${item.titulo}`} onClick={onListen}>
      <span className="lab-checker flex aspect-[5/4] w-full items-center justify-center bg-muted"><img className="size-full object-contain transition-transform duration-200 group-hover:scale-[1.025]" src={item.imageUrl} alt="" loading="lazy" /></span>
      <span className="absolute right-2 bottom-2 rounded-full bg-black/55 p-1 text-white group-hover:bg-black/75">{playing ? <Pause className="size-4" /> : <Volume2 className="size-4" />}</span>
      {item.animada && <span className="absolute top-2 left-2 rounded bg-black/55 px-1 text-xs text-white">Animada</span>}
    </Button>
    <Button type="button" size="icon-sm" variant="ghost" className="absolute right-0 top-0 text-white hover:bg-transparent" aria-haspopup="dialog" aria-label={`Abrir ${item.titulo}`} title="Abrir figurinha" onClick={onOpen}><Expand aria-hidden="true" className="size-5 rounded bg-black/55 p-1 group-hover:bg-black/75" /></Button>
    <div className="flex flex-1 flex-col gap-2 p-2">
      <div className="space-y-1.5"><h3 className="line-clamp-2 text-sm font-heading font-semibold leading-snug">{item.titulo}</h3><p className="flex items-center gap-1.5 text-xs text-muted-foreground"><UserRound className="size-3.5" />@{item.autor}</p><p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="size-3.5" />{formatDate(item.quando)} · {item.segundos.toFixed(1)} s</p></div>
      {item.meu && item.status !== 'approved' && <Badge className="mt-auto" variant={item.status === 'blocked' || item.status === 'rejected' ? 'destructive' : 'outline'}>{STATUS_LABELS[item.status]}</Badge>}
      {(item.podeDenunciar || item.podeApagar) && <div className="mt-auto border-t border-border pt-2">{item.podeDenunciar && <ReportStickerDialog item={item} />}{item.podeApagar && <AlertDialog><AlertDialogTrigger asChild><Button className="w-full" variant="ghost" size="sm"><Trash2 data-icon="inline-start" />Excluir meu envio</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Excluir esta figurinha?</AlertDialogTitle><AlertDialogDescription>O WebP, o áudio Opus e o registro serão removidos. Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader>{deleteError && <Alert variant="destructive"><AlertTitle>Não foi possível excluir</AlertTitle><AlertDescription>{deleteError}</AlertDescription></Alert>}<AlertDialogFooter><AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={deleting} onClick={handleDelete}>{deleting ? <><LoaderCircle className="animate-spin" />Excluindo…</> : 'Excluir definitivamente'}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>}</div>}
    </div>
  </article>;
}
