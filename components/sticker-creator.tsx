'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  FileImage,
  ImagePlus,
  Info,
  LoaderCircle,
  Music2,
  Upload,
  UserRound,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import { MAX_ANIMATED_STICKER_BYTES, MAX_SOUND_BYTES } from '@/lib/constants';
import type { StickerView } from '@/lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';

type MessageKind = '' | 'erro' | 'ok';

interface SelectedFile {
  file: File;
  url: string;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'A operação falhou.';
}

export function StickerCreator() {
  const router = useRouter();
  const uploaderInput = useRef<HTMLInputElement>(null);
  const operationController = useRef<AbortController | null>(null);
  const redirectTimer = useRef<number | null>(null);
  const [image, setImage] = useState<SelectedFile | null>(null);
  const [sound, setSound] = useState<SelectedFile | null>(null);
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<MessageKind>('');

  useEffect(() => {
    if (uploaderInput.current) uploaderInput.current.value = localStorage.getItem('figurinhas-autor') || '';
    return () => {
      operationController.current?.abort();
      if (redirectTimer.current !== null) window.clearTimeout(redirectTimer.current);
    };
  }, []);

  useEffect(() => () => {
    if (image) URL.revokeObjectURL(image.url);
  }, [image]);

  useEffect(() => () => {
    if (sound) URL.revokeObjectURL(sound.url);
  }, [sound]);

  function selectImage(file: File | undefined) {
    setMessage('');
    setMessageKind('');
    if (!file) return setImage(null);
    if (!file.name.toLowerCase().endsWith('.webp')) {
      setImage(null);
      setMessage('A figurinha precisa ser um arquivo .webp.');
      setMessageKind('erro');
      return;
    }
    if (file.size > MAX_ANIMATED_STICKER_BYTES) {
      setImage(null);
      setMessage('A figurinha deve ter no máximo 500 KB.');
      setMessageKind('erro');
      return;
    }
    setImage({ file, url: URL.createObjectURL(file) });
  }

  function selectSound(file: File | undefined) {
    setMessage('');
    setMessageKind('');
    if (!file) return setSound(null);
    if (!file.name.toLowerCase().endsWith('.opus')) {
      setSound(null);
      setMessage('O som precisa ser um arquivo .opus.');
      setMessageKind('erro');
      return;
    }
    if (file.size > MAX_SOUND_BYTES) {
      setSound(null);
      setMessage('O som deve ter no máximo 1 MB.');
      setMessageKind('erro');
      return;
    }
    setSound({ file, url: URL.createObjectURL(file) });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!image || !sound) {
      setMessage('Escolha a figurinha WebP e o som Opus.');
      setMessageKind('erro');
      return;
    }

    const controller = new AbortController();
    operationController.current = controller;
    setSubmitting(true);
    setMessage('Validando e enviando para o Supabase…');
    setMessageKind('');

    try {
      const uploaderName = uploaderInput.current?.value.trim() || '';
      if (uploaderName) localStorage.setItem('figurinhas-autor', uploaderName);
      const body = new FormData();
      body.append('name', name);
      body.append('uploaderName', uploaderName);
      body.append('image', image.file);
      body.append('sound', sound.file);

      await apiRequest<{ item: StickerView }>('/figurinhas', {
        method: 'POST',
        signal: controller.signal,
        body,
      });

      setMessage('Figurinha enviada e aguardando aprovação. Abrindo a galeria…');
      setMessageKind('ok');
      redirectTimer.current = window.setTimeout(() => router.push('/'), 900);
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

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Badge variant="secondary">WebP + Opus · conta autenticada</Badge>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">Publique uma figurinha com som</h1>
        <p className="max-w-2xl text-pretty text-muted-foreground">Envie uma figurinha compatível com o WhatsApp e um áudio Opus de até 10 segundos.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
        <div className="space-y-4">
          <Card className="overflow-hidden py-0">
            <div className="flex aspect-square items-center justify-center bg-[repeating-conic-gradient(var(--muted)_0_25%,var(--card)_0_50%)] bg-[length:24px_24px]">
              {!image ? (
                <div className="flex flex-col items-center gap-3 text-center text-muted-foreground">
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-background/90"><FileImage className="size-7" /></span>
                  <span>Prévia da figurinha WebP</span>
                </div>
              ) : (
                // A prévia usa uma URL blob criada no navegador.
                // eslint-disable-next-line @next/next/no-img-element
                <img className="size-full bg-black/70 object-contain" src={image.url} alt="Prévia da figurinha" />
              )}
            </div>
            {image && <CardContent className="flex items-center justify-between gap-3 py-3"><span className="min-w-0 truncate text-sm">{image.file.name}</span><Badge variant="outline"><FileImage />{Math.ceil(image.file.size / 1024)} KB</Badge></CardContent>}
          </Card>

          {sound && (
            <Card size="sm">
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3"><span className="min-w-0 truncate text-sm">{sound.file.name}</span><Badge variant="outline"><Music2 />{Math.ceil(sound.file.size / 1024)} KB</Badge></div>
                <audio className="w-full" src={sound.url} controls preload="metadata" />
              </CardContent>
            </Card>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ImagePlus className="size-5 text-primary" />Dados da figurinha</CardTitle>
            <CardDescription>O servidor valida formato, dimensões, tamanho, codec e duração.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-5" onSubmit={submit}>
              <div className="space-y-2">
                <Label htmlFor="sticker-image">Figurinha WebP, 512 × 512</Label>
                <Input id="sticker-image" type="file" accept="image/webp,.webp" required disabled={submitting} onChange={(event) => selectImage(event.target.files?.[0])} />
                <p className="text-xs text-muted-foreground">Até 100 KB estática ou 500 KB animada.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="sticker-sound">Som Opus, até 10 segundos</Label>
                <Input id="sticker-sound" type="file" accept="audio/opus,audio/ogg,.opus" required disabled={submitting} onChange={(event) => selectSound(event.target.files?.[0])} />
                <p className="text-xs text-muted-foreground">Até 1 MB, codec Opus em contêiner Ogg.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="sticker-name">Nome</Label>
                <Input id="sticker-name" type="text" maxLength={60} required placeholder="Ex.: risada do cachorro" value={name} disabled={submitting} onChange={(event) => setName(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sticker-uploader">Crédito de quem enviou</Label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input className="pl-9" id="sticker-uploader" ref={uploaderInput} type="text" maxLength={30} placeholder="Seu nome ou @ (opcional)" disabled={submitting} />
                </div>
              </div>

              <Alert><Info /><AlertTitle>Moderação</AlertTitle><AlertDescription>O envio fica visível para você enquanto aguarda aprovação para aparecer publicamente.</AlertDescription></Alert>
              {submitting && <div className="space-y-2"><Progress value={66} /><p className="text-xs text-muted-foreground">{message}</p></div>}
              {message && messageKind === 'erro' && <Alert variant="destructive"><XCircle /><AlertTitle>Não foi possível enviar</AlertTitle><AlertDescription>{message}</AlertDescription></Alert>}
              {message && messageKind === 'ok' && <Alert><CheckCircle2 className="text-primary" /><AlertTitle>Envio concluído</AlertTitle><AlertDescription>{message}</AlertDescription></Alert>}

              <Button className="w-full" type="submit" size="lg" disabled={submitting}>
                {submitting ? <><LoaderCircle className="animate-spin" />Enviando…</> : <><Upload data-icon="inline-start" />Enviar para o hub</>}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
