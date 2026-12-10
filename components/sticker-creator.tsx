'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  FileImage,
  ImagePlus,
  Info,
  LoaderCircle,
  Upload,
  UserRound,
  Video,
  Volume2,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import { BASE_PATH, MAX_UPLOAD_BYTES, type MediaType, isMediaType } from '@/lib/constants';
import type { StickerView, UploadResponse } from '@/lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';

const MEDIA_TYPES_BY_EXTENSION: Record<string, MediaType> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
};

interface Preview {
  file: File;
  mediaType: MediaType;
  url: string;
}

type MessageKind = '' | 'erro' | 'ok';

function mediaTypeForFile(file: File): MediaType | null {
  if (isMediaType(file.type)) return file.type;
  const extension = file.name.toLowerCase().split('.').pop() || '';
  return MEDIA_TYPES_BY_EXTENSION[extension] || null;
}

function uploadFile(
  file: File,
  mediaType: MediaType,
  signal: AbortSignal,
  onProgress: (percentage: number) => void,
): Promise<UploadResponse> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Operação cancelada.', 'AbortError'));
      return;
    }

    const request = new XMLHttpRequest();
    const abort = () => request.abort();
    const finish = () => signal.removeEventListener('abort', abort);
    signal.addEventListener('abort', abort, { once: true });
    request.open('POST', `${BASE_PATH}/api/upload`);
    request.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    request.setRequestHeader('X-File-Type', mediaType);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
    };
    request.onload = () => {
      finish();
      let result: (UploadResponse & { erro?: string }) | null = null;
      try {
        result = JSON.parse(request.responseText) as UploadResponse & { erro?: string };
      } catch {
        // A mensagem genérica abaixo cobre respostas que não sejam JSON.
      }
      if (request.status >= 200 && request.status < 300 && result) resolve(result);
      else reject(new Error(result?.erro || 'Não foi possível enviar o arquivo.'));
    };
    request.onerror = () => {
      finish();
      reject(new Error('A conexão falhou durante o envio.'));
    };
    request.onabort = () => {
      finish();
      reject(new DOMException('Operação cancelada.', 'AbortError'));
    };
    request.send(file);
  });
}

function captureCover(media: HTMLImageElement | HTMLVideoElement): string {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  const width = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
  const height = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  if (!context || !width || !height) return '';

  const scale = Math.max(512 / width, 512 / height);
  const drawnWidth = width * scale;
  const drawnHeight = height * scale;
  context.drawImage(media, (512 - drawnWidth) / 2, (512 - drawnHeight) / 2, drawnWidth, drawnHeight);
  return canvas.toDataURL('image/jpeg', 0.86);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'A operação falhou.';
}

export function StickerCreator() {
  const router = useRouter();
  const authorInput = useRef<HTMLInputElement>(null);
  const mediaElement = useRef<HTMLImageElement | HTMLVideoElement | null>(null);
  const operationController = useRef<AbortController | null>(null);
  const redirectTimer = useRef<number | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [title, setTitle] = useState('');
  const [sound, setSound] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<MessageKind>('');

  useEffect(() => {
    if (authorInput.current) authorInput.current.value = localStorage.getItem('figurinhas-autor') || '';
    return () => {
      operationController.current?.abort();
      if (redirectTimer.current !== null) window.clearTimeout(redirectTimer.current);
    };
  }, []);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  function selectFile(file: File | undefined) {
    mediaElement.current = null;
    setMessage('');
    setMessageKind('');
    setProgress(0);

    if (!file) {
      setPreview(null);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setPreview(null);
      setMessage('O limite é 60 MB.');
      setMessageKind('erro');
      return;
    }

    const mediaType = mediaTypeForFile(file);
    if (!mediaType) {
      setPreview(null);
      setMessage('Use JPG, PNG, WebP, MP4, WebM ou MOV.');
      setMessageKind('erro');
      return;
    }

    setSound(mediaType.startsWith('video/'));
    setPreview({ file, mediaType, url: URL.createObjectURL(file) });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || !mediaElement.current) {
      setMessage('Escolha um arquivo primeiro.');
      setMessageKind('erro');
      return;
    }

    const controller = new AbortController();
    operationController.current = controller;
    setSubmitting(true);
    setProgress(0);
    setMessageKind('');

    try {
      setMessage('Enviando o arquivo…');
      const uploaded = await uploadFile(preview.file, preview.mediaType, controller.signal, setProgress);
      setProgress(100);
      setMessage('Publicando no hub…');

      const author = authorInput.current?.value.trim() || '';
      if (author) localStorage.setItem('figurinhas-autor', author);
      const duration = mediaElement.current instanceof HTMLVideoElement
        ? Math.min(15, Number(mediaElement.current.duration) || 0)
        : 0;

      await apiRequest<{ item: StickerView }>('/figurinhas', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          titulo: title,
          autor: author,
          mediaUrl: uploaded.url,
          mediaType: uploaded.mediaType,
          cover: captureCover(mediaElement.current),
          som: sound,
          duracao: duration,
        }),
      });

      setMessage('Publicado gratuitamente. Abrindo a galeria…');
      setMessageKind('ok');
      redirectTimer.current = window.setTimeout(() => router.push('/'), 700);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setMessage(errorMessage(error));
        setMessageKind('erro');
        setSubmitting(false);
      }
    } finally {
      if (operationController.current === controller) operationController.current = null;
    }
  }

  const isVideo = preview?.mediaType.startsWith('video/') ?? false;

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Badge variant="secondary">Grátis · sem cadastro</Badge>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">Crie e publique sua figurinha</h1>
        <p className="max-w-2xl text-pretty text-muted-foreground">Escolha um arquivo, confira a prévia e publique. Você poderá apagar o upload depois usando este navegador.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
        <Card className="overflow-hidden py-0">
          <div className="flex aspect-square items-center justify-center bg-[repeating-conic-gradient(var(--muted)_0_25%,var(--card)_0_50%)] bg-[length:24px_24px]">
            {!preview && (
              <div className="flex flex-col items-center gap-3 text-center text-muted-foreground">
                <span className="flex size-14 items-center justify-center rounded-2xl bg-background/90"><FileImage className="size-7" /></span>
                <span>Escolha uma imagem ou um vídeo</span>
              </div>
            )}
            {preview && isVideo && (
              <video
                className="size-full bg-black/70 object-contain"
                ref={(element) => { mediaElement.current = element; }}
                src={preview.url}
                controls
                muted
                playsInline
                onError={() => {
                  setMessage('O navegador não conseguiu abrir esse arquivo.');
                  setMessageKind('erro');
                }}
              />
            )}
            {preview && !isVideo && (
              // A prévia usa uma URL blob criada no navegador.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className="size-full bg-black/70 object-contain"
                ref={(element) => { mediaElement.current = element; }}
                src={preview.url}
                alt="Prévia do arquivo"
                onError={() => {
                  setMessage('O navegador não conseguiu abrir esse arquivo.');
                  setMessageKind('erro');
                }}
              />
            )}
          </div>
          {preview && (
            <CardContent className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0 truncate text-sm">{preview.file.name}</span>
              <Badge variant="outline">{isVideo ? <Video /> : <FileImage />}{Math.ceil(preview.file.size / 1024)} KB</Badge>
            </CardContent>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ImagePlus className="size-5 text-primary" />Dados da figurinha</CardTitle>
            <CardDescription>Formatos aceitos: JPG, PNG, WebP, MP4, WebM e MOV.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-5" onSubmit={submit}>
              <div className="space-y-2">
                <Label htmlFor="sticker-file">Arquivo de até 60 MB</Label>
                <Input id="sticker-file" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" required disabled={submitting} onChange={(event) => selectFile(event.target.files?.[0])} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sticker-title">Título</Label>
                <Input id="sticker-title" type="text" maxLength={60} placeholder="Ex.: reação surpresa" value={title} disabled={submitting} onChange={(event) => setTitle(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sticker-author">Crédito do autor</Label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input className="pl-9" id="sticker-author" ref={authorInput} type="text" maxLength={30} placeholder="Seu nome ou @ (opcional)" disabled={submitting} />
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-lg border p-3">
                <Checkbox id="sticker-sound" checked={sound} disabled={!isVideo || submitting} onCheckedChange={(checked) => setSound(checked === true)} />
                <Label className="flex-1" htmlFor="sticker-sound"><Volume2 className="size-4" />Indicar que o vídeo tem som</Label>
              </div>

              <Alert>
                <Info />
                <AlertTitle>Publicação visível</AlertTitle>
                <AlertDescription>A figurinha ficará disponível para qualquer pessoa com acesso a este hub.</AlertDescription>
              </Alert>

              {submitting && <div className="space-y-2"><Progress value={progress} /><p className="text-xs text-muted-foreground">{message}</p></div>}
              {message && messageKind === 'erro' && <Alert variant="destructive"><XCircle /><AlertTitle>Não foi possível publicar</AlertTitle><AlertDescription>{message}</AlertDescription></Alert>}
              {message && messageKind === 'ok' && <Alert><CheckCircle2 className="text-primary" /><AlertTitle>Figurinha publicada</AlertTitle><AlertDescription>{message}</AlertDescription></Alert>}

              <Button className="w-full" type="submit" size="lg" disabled={submitting}>
                {submitting ? <><LoaderCircle className="animate-spin" />Publicando…</> : <><Upload data-icon="inline-start" />Publicar no hub</>}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
