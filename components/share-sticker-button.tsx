'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Download, LoaderCircle, Share2 } from 'lucide-react';
import type { StickerView } from '@/lib/types';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

function canShareFiles(files: File[]): boolean {
  return typeof navigator !== 'undefined'
    && typeof navigator.canShare === 'function'
    && navigator.canShare({ files });
}

function saveToDevice(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(url);
}

export function ShareStickerButton({ item }: { item: StickerView }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleShare() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/stickers/${item.id}/video`);
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.erro || 'Não foi possível preparar o vídeo.');
      }
      const name = `${item.titulo.replace(/[^\p{L}\p{N} ]/gu, '').trim() || 'figurinha'}.mp4`;
      const file = new File([await response.blob()], name, { type: 'video/mp4' });

      // ponytail: o fetch antes do share consome o gesto do usuário no Safari iOS, que pode
      // recusar o share sheet. A queda para download cobre esse caso; resolver de vez exigiria
      // pré-renderizar o MP4 no envio e guardá-lo no Storage.
      if (!canShareFiles([file])) {
        saveToDevice(file);
        return;
      }
      await navigator.share({ files: [file], title: item.titulo });
    } catch (cause) {
      // Fechar a folha de compartilhamento dispara AbortError e não é falha.
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      setError(cause instanceof Error ? cause.message : 'O compartilhamento falhou.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-2">
    <Button type="button" className="w-full" variant="secondary" disabled={busy} onClick={handleShare}>
      {busy
        ? <><LoaderCircle className="animate-spin" />Preparando vídeo…</>
        : <><Share2 data-icon="inline-start" />Compartilhar com som</>}
    </Button>
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Download className="size-3.5 shrink-0" />
      O WhatsApp não aceita som em figurinha de terceiros, então enviamos um vídeo MP4.
    </p>
    <Link className="inline-block py-1 text-sm text-primary underline underline-offset-4" href="/como-enviar">Como enviar pelo WhatsApp</Link>
    {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
  </div>;
}
