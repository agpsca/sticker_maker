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
  XCircle,
} from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import { MAX_SOURCE_FILES_BYTES, MAX_SOURCE_IMAGE_BYTES, MAX_SOURCE_SOUND_BYTES } from '@/lib/constants';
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
  const operationController = useRef<AbortController | null>(null);
  const redirectTimer = useRef<number | null>(null);
  const [image, setImage] = useState<SelectedFile | null>(null);
  const [sound, setSound] = useState<SelectedFile | null>(null);
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<MessageKind>('');

  useEffect(() => {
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
    if (!/\.(?:jpe?g|png|webp|gif)$/i.test(file.name)) {
      setImage(null);
      setMessage('Use uma imagem JPEG, PNG, WebP ou GIF.');
      setMessageKind('erro');
      return;
    }
    if (file.size > MAX_SOURCE_IMAGE_BYTES) {
      setImage(null);
      setMessage('A imagem de origem deve ter no máximo 3 MB.');
      setMessageKind('erro');
      return;
    }
    setImage({ file, url: URL.createObjectURL(file) });
  }

  function selectSound(file: File | undefined) {
    setMessage('');
    setMessageKind('');
    if (!file) return setSound(null);
    if (!/\.(?:opus|ogg|mp3|wav|m4a|aac|webm)$/i.test(file.name)) {
      setSound(null);
      setMessage('Use um áudio Opus, Ogg, MP3, WAV, M4A, AAC ou WebM.');
      setMessageKind('erro');
      return;
    }
    if (file.size > MAX_SOURCE_SOUND_BYTES) {
      setSound(null);
      setMessage('O áudio de origem deve ter no máximo 3 MB.');
      setMessageKind('erro');
      return;
    }
    setSound({ file, url: URL.createObjectURL(file) });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!image || !sound) {
      setMessage('Escolha a imagem e o áudio.');
      setMessageKind('erro');
      return;
    }
    if (image.file.size + sound.file.size > MAX_SOURCE_FILES_BYTES) {
      setMessage('Os dois arquivos juntos devem ter no máximo 4 MB.');
      setMessageKind('erro');
      return;
    }

    const controller = new AbortController();
    operationController.current = controller;
    setSubmitting(true);
    setMessage('Convertendo e enviando para o Supabase…');
    setMessageKind('');

    try {
      const body = new FormData();
      body.append('name', name);
      body.append('image', image.file);
      body.append('sound', sound.file);

      await apiRequest<{ item: StickerView }>('/stickers/create', {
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
        <Badge variant="secondary">Conversão para WebP + Opus</Badge>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">Publique uma figurinha com som</h1>
        <p className="max-w-2xl text-pretty text-muted-foreground">Escolha uma imagem e um áudio de até 10 segundos. O servidor prepara os dois arquivos para o WhatsApp.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
        <div className="space-y-4">
          <Card className="overflow-hidden py-0">
            <div className="flex aspect-square items-center justify-center bg-[repeating-conic-gradient(var(--muted)_0_25%,var(--card)_0_50%)] bg-[length:24px_24px]">
              {!image ? (
                <div className="flex flex-col items-center gap-3 text-center text-muted-foreground">
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-background/90"><FileImage className="size-7" /></span>
                  <span>Prévia da imagem</span>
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
            <CardDescription>A imagem vira WebP 512 × 512. O áudio vira Opus. Arquivos que excedam os limites após a conversão são recusados.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-5" onSubmit={submit}>
              <div className="space-y-2">
                <Label htmlFor="sticker-image">Imagem</Label>
                <Input id="sticker-image" type="file" accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif" required disabled={submitting} onChange={(event) => selectImage(event.target.files?.[0])} />
                <p className="text-xs text-muted-foreground">JPEG, PNG, WebP ou GIF, até 3 MB. A saída terá 512 × 512 pixels.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="sticker-sound">Áudio, até 10 segundos</Label>
                <Input id="sticker-sound" type="file" accept="audio/opus,audio/ogg,audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/webm,.opus,.ogg,.mp3,.wav,.m4a,.aac,.webm" required disabled={submitting} onChange={(event) => selectSound(event.target.files?.[0])} />
                <p className="text-xs text-muted-foreground">Opus, Ogg, MP3, WAV, M4A, AAC ou WebM, até 3 MB.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="sticker-name">Nome</Label>
                <Input id="sticker-name" type="text" maxLength={60} required placeholder="Ex.: risada do cachorro" value={name} disabled={submitting} onChange={(event) => setName(event.target.value)} />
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
