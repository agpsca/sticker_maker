'use client';

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  FileImage,
  ImagePlus,
  Info,
  LoaderCircle,
  Music2,
  RotateCcw,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import {
  MAX_SOURCE_FILES_BYTES,
  MAX_SOURCE_IMAGE_BYTES,
  MAX_SOURCE_SOUND_BYTES,
  MAX_SOURCE_SOUND_DURATION_MS,
} from '@/lib/constants';
import {
  DEFAULT_IMAGE_EDIT,
  MAX_IMAGE_ZOOM,
  MIN_IMAGE_ZOOM,
  resolveImagePlacement,
  STICKER_OUTPUT_SIZE,
  type StickerAudioEdit,
  type StickerImageEdit,
} from '@/lib/sticker-edits';
import type { StickerView } from '@/lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';

type MessageKind = '' | 'erro' | 'ok';

interface SelectedImage {
  file: File;
  url: string;
  animated: boolean;
}

interface SelectedSound {
  file: File;
  url: string;
}

interface ImageDimensions {
  width: number;
  height: number;
}

interface DragStart {
  clientX: number;
  clientY: number;
  edit: StickerImageEdit;
}

const DEFAULT_AUDIO_EDIT: StickerAudioEdit = { startMs: 0, endMs: 10_000, volume: 1 };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'A operação falhou.';
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function formatSeconds(milliseconds: number): string {
  return `${(milliseconds / 1000).toFixed(1).replace('.', ',')} s`;
}

async function isAnimatedImage(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'webp' || file.type === 'image/webp') {
    for (let offset = 12; offset + 8 <= bytes.length;) {
      const chunk = String.fromCharCode(...bytes.subarray(offset, offset + 4));
      if (chunk === 'ANIM') return true;
      const view = new DataView(bytes.buffer, bytes.byteOffset + offset + 4, 4);
      const size = view.getUint32(0, true);
      offset += 8 + size + (size % 2);
    }
    return false;
  }
  if (extension === 'gif' || file.type === 'image/gif') {
    if (bytes.length < 13) return false;
    const globalTableSize = bytes[10] & 0x80 ? 3 * 2 ** ((bytes[10] & 0x07) + 1) : 0;
    let offset = 13 + globalTableSize;
    let frames = 0;
    const skipBlocks = () => {
      while (offset < bytes.length) {
        const size = bytes[offset++];
        if (!size) break;
        offset += size;
      }
    };
    while (offset < bytes.length) {
      const marker = bytes[offset++];
      if (marker === 0x3b) break;
      if (marker === 0x21) {
        offset += 1;
        skipBlocks();
        continue;
      }
      if (marker !== 0x2c || offset + 9 > bytes.length) break;
      frames += 1;
      if (frames > 1) return true;
      const packed = bytes[offset + 8];
      offset += 9;
      if (packed & 0x80) offset += 3 * 2 ** ((packed & 0x07) + 1);
      offset += 1;
      skipBlocks();
    }
  }
  return false;
}

export function StickerCreator() {
  const router = useRouter();
  const operationController = useRef<AbortController | null>(null);
  const redirectTimer = useRef<number | null>(null);
  const imageSelection = useRef(0);
  const sourceImage = useRef<HTMLImageElement | null>(null);
  const previewCanvas = useRef<HTMLCanvasElement | null>(null);
  const audioElement = useRef<HTMLAudioElement | null>(null);
  const dragStart = useRef<DragStart | null>(null);
  const [image, setImage] = useState<SelectedImage | null>(null);
  const [imageDimensions, setImageDimensions] = useState<ImageDimensions | null>(null);
  const [imageEdit, setImageEdit] = useState<StickerImageEdit>({ ...DEFAULT_IMAGE_EDIT });
  const [sound, setSound] = useState<SelectedSound | null>(null);
  const [soundDurationMs, setSoundDurationMs] = useState(0);
  const [audioEdit, setAudioEdit] = useState<StickerAudioEdit>(DEFAULT_AUDIO_EDIT);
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

  useEffect(() => {
    if (!image || image.animated || !imageDimensions || !sourceImage.current || !previewCanvas.current) return;
    const context = previewCanvas.current.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, STICKER_OUTPUT_SIZE, STICKER_OUTPUT_SIZE);
    if (imageEdit.background === 'solid') {
      context.fillStyle = imageEdit.backgroundColor;
      context.fillRect(0, 0, STICKER_OUTPUT_SIZE, STICKER_OUTPUT_SIZE);
    }
    const placement = resolveImagePlacement(imageDimensions.width, imageDimensions.height, imageEdit);
    context.drawImage(sourceImage.current, placement.left, placement.top, placement.width, placement.height);
  }, [image, imageDimensions, imageEdit]);

  useEffect(() => {
    if (audioElement.current) audioElement.current.volume = audioEdit.volume;
  }, [audioEdit.volume]);

  async function selectImage(file: File | undefined) {
    const selection = ++imageSelection.current;
    setMessage('');
    setMessageKind('');
    setImageDimensions(null);
    setImageEdit({ ...DEFAULT_IMAGE_EDIT });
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
    const animated = await isAnimatedImage(file);
    if (selection !== imageSelection.current) return;
    setImage({ file, url: URL.createObjectURL(file), animated });
  }

  function selectSound(file: File | undefined) {
    setMessage('');
    setMessageKind('');
    setSoundDurationMs(0);
    setAudioEdit(DEFAULT_AUDIO_EDIT);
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

  function loadSoundMetadata() {
    const duration = audioElement.current?.duration;
    if (!duration || !Number.isFinite(duration)) {
      setMessage('Não foi possível ler a duração do áudio.');
      setMessageKind('erro');
      return;
    }
    const durationMs = Math.round(duration * 1000);
    if (durationMs > MAX_SOURCE_SOUND_DURATION_MS) {
      setSoundDurationMs(0);
      setMessage('O áudio de origem deve durar no máximo 5 minutos.');
      setMessageKind('erro');
      return;
    }
    setSoundDurationMs(durationMs);
    setAudioEdit({ startMs: 0, endMs: Math.min(durationMs, 10_000), volume: 1 });
  }

  function changeAudioStart(startMs: number) {
    const currentLength = audioEdit.endMs - audioEdit.startMs;
    const endMs = Math.min(soundDurationMs, startMs + Math.min(currentLength, 10_000));
    setAudioEdit((current) => ({ ...current, startMs, endMs: Math.max(startMs + 1, endMs) }));
    if (audioElement.current) audioElement.current.currentTime = startMs / 1000;
  }

  function changeAudioEnd(endMs: number) {
    setAudioEdit((current) => ({ ...current, endMs }));
    if (audioElement.current && audioElement.current.currentTime > endMs / 1000) {
      audioElement.current.currentTime = audioEdit.startMs / 1000;
    }
  }

  function keepPlaybackInSelection() {
    const audio = audioElement.current;
    if (!audio) return;
    const currentMs = audio.currentTime * 1000;
    if (currentMs + 50 < audioEdit.startMs) {
      audio.currentTime = audioEdit.startMs / 1000;
    } else if (currentMs >= audioEdit.endMs) {
      audio.pause();
      audio.currentTime = audioEdit.startMs / 1000;
    }
  }

  function startPlaybackInSelection() {
    const audio = audioElement.current;
    if (!audio) return;
    const currentMs = audio.currentTime * 1000;
    if (currentMs < audioEdit.startMs || currentMs >= audioEdit.endMs) {
      audio.currentTime = audioEdit.startMs / 1000;
    }
  }

  function beginImageDrag(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!imageDimensions) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = { clientX: event.clientX, clientY: event.clientY, edit: imageEdit };
  }

  function dragImage(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!dragStart.current || !imageDimensions) return;
    const rectangle = event.currentTarget.getBoundingClientRect();
    const placement = resolveImagePlacement(imageDimensions.width, imageDimensions.height, dragStart.current.edit);
    const overflowX = placement.width - STICKER_OUTPUT_SIZE;
    const overflowY = placement.height - STICKER_OUTPUT_SIZE;
    const outputDeltaX = (event.clientX - dragStart.current.clientX) * STICKER_OUTPUT_SIZE / rectangle.width;
    const outputDeltaY = (event.clientY - dragStart.current.clientY) * STICKER_OUTPUT_SIZE / rectangle.height;
    setImageEdit((current) => ({
      ...current,
      positionX: overflowX ? clamp(dragStart.current!.edit.positionX + outputDeltaX * 2 / overflowX, -1, 1) : 0,
      positionY: overflowY ? clamp(dragStart.current!.edit.positionY + outputDeltaY * 2 / overflowY, -1, 1) : 0,
    }));
  }

  function endImageDrag(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    dragStart.current = null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!image || !sound) {
      setMessage('Escolha a imagem e o áudio.');
      setMessageKind('erro');
      return;
    }
    if (!soundDurationMs || audioEdit.endMs <= audioEdit.startMs) {
      setMessage('Escolha um trecho de áudio válido.');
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
    setMessage('Preparando os arquivos…');
    setMessageKind('');

    try {
      const body = new FormData();
      body.append('name', name);
      body.append('image', image.file);
      body.append('sound', sound.file);
      if (!image.animated) {
        body.append('imageEdit', '1');
        body.append('imageZoom', String(imageEdit.zoom));
        body.append('imagePositionX', String(imageEdit.positionX));
        body.append('imagePositionY', String(imageEdit.positionY));
        body.append('imageBackground', imageEdit.background);
        body.append('imageBackgroundColor', imageEdit.backgroundColor);
      }
      body.append('audioStartMs', String(Math.round(audioEdit.startMs)));
      body.append('audioEndMs', String(Math.round(audioEdit.endMs)));
      body.append('audioVolume', String(audioEdit.volume));

      await apiRequest<{ item: StickerView }>('/stickers/create', {
        method: 'POST',
        signal: controller.signal,
        body,
      });

      setMessage('Envio concluído. A análise automática começará em seguida. Abrindo a galeria…');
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

  const selectedDuration = audioEdit.endMs - audioEdit.startMs;
  const canEditImage = image && !image.animated;

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Badge variant="secondary">Editor 512 × 512</Badge>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">Crie uma figurinha com som</h1>
        <p className="max-w-2xl text-pretty text-muted-foreground">Recorte uma imagem estática e escolha até 10 segundos de áudio. O servidor aplica os ajustes antes de publicar.</p>
      </div>

      <form className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start" onSubmit={submit}>
        <div className="min-w-0 space-y-4">
          <Card className="overflow-hidden py-0">
            <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-[repeating-conic-gradient(var(--muted)_0_25%,var(--card)_0_50%)] bg-[length:24px_24px]">
              {!image ? (
                <div className="flex flex-col items-center gap-3 p-6 text-center text-muted-foreground">
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-background/90"><FileImage className="size-7" /></span>
                  <span>A prévia exata de 512 × 512 aparece aqui.</span>
                </div>
              ) : image.animated ? (
                // A prévia usa uma URL blob criada no navegador.
                // eslint-disable-next-line @next/next/no-img-element
                <img className="size-full object-contain" src={image.url} alt="Prévia da animação" />
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    ref={sourceImage}
                    className="hidden"
                    src={image.url}
                    alt=""
                    onLoad={(event) => setImageDimensions({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
                    onError={() => {
                      setMessage('Não foi possível abrir a imagem.');
                      setMessageKind('erro');
                    }}
                  />
                  <canvas
                    ref={previewCanvas}
                    width={STICKER_OUTPUT_SIZE}
                    height={STICKER_OUTPUT_SIZE}
                    className="size-full touch-none cursor-move"
                    role="img"
                    aria-label="Prévia da figurinha em 512 por 512 pixels"
                    onPointerDown={beginImageDrag}
                    onPointerMove={dragImage}
                    onPointerUp={endImageDrag}
                    onPointerCancel={endImageDrag}
                  />
                </>
              )}
            </div>
            {image && <CardContent className="flex items-center justify-between gap-3 py-3"><span className="min-w-0 truncate text-sm">{image.file.name}</span><Badge variant="outline"><FileImage />{Math.ceil(image.file.size / 1024)} KB</Badge></CardContent>}
          </Card>

          {canEditImage && (
            <Card size="sm">
              <CardHeader>
                <CardTitle>Recorte da imagem</CardTitle>
                <CardDescription>Arraste a prévia ou use os controles de posição. A saída terá exatamente 512 × 512 pixels.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-4"><Label htmlFor="image-zoom">Zoom</Label><output className="text-xs tabular-nums text-muted-foreground">{imageEdit.zoom.toFixed(2)}×</output></div>
                  <input id="image-zoom" className="h-8 w-full accent-primary" type="range" min={MIN_IMAGE_ZOOM} max={MAX_IMAGE_ZOOM} step="0.01" value={imageEdit.zoom} disabled={submitting} onChange={(event) => setImageEdit((current) => ({ ...current, zoom: Number(event.target.value) }))} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2"><Label htmlFor="image-x">Posição horizontal</Label><input id="image-x" className="h-8 w-full accent-primary" type="range" min="-1" max="1" step="0.01" value={imageEdit.positionX} disabled={submitting} onChange={(event) => setImageEdit((current) => ({ ...current, positionX: Number(event.target.value) }))} /></div>
                  <div className="space-y-2"><Label htmlFor="image-y">Posição vertical</Label><input id="image-y" className="h-8 w-full accent-primary" type="range" min="-1" max="1" step="0.01" value={imageEdit.positionY} disabled={submitting} onChange={(event) => setImageEdit((current) => ({ ...current, positionY: Number(event.target.value) }))} /></div>
                </div>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Fundo</legend>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex min-h-9 items-center gap-2"><input type="radio" name="image-background" value="transparent" checked={imageEdit.background === 'transparent'} disabled={submitting} onChange={() => setImageEdit((current) => ({ ...current, background: 'transparent' }))} />Transparente</label>
                    <label className="flex min-h-9 items-center gap-2"><input type="radio" name="image-background" value="solid" checked={imageEdit.background === 'solid'} disabled={submitting} onChange={() => setImageEdit((current) => ({ ...current, background: 'solid' }))} />Cor sólida</label>
                    <label className="flex min-h-9 items-center gap-2 text-sm">Cor<input className="size-9 rounded border bg-transparent p-1" type="color" value={imageEdit.backgroundColor} aria-label="Cor de fundo" disabled={submitting || imageEdit.background !== 'solid'} onChange={(event) => setImageEdit((current) => ({ ...current, backgroundColor: event.target.value }))} /></label>
                  </div>
                </fieldset>
                <Button type="button" variant="outline" disabled={submitting} onClick={() => setImageEdit({ ...DEFAULT_IMAGE_EDIT })}><RotateCcw />Restaurar recorte</Button>
              </CardContent>
            </Card>
          )}

          {image?.animated && (
            <Alert><Info /><AlertTitle>Animação sem edição</AlertTitle><AlertDescription>GIFs e WebPs animados mantêm os quadros e não usam recorte, zoom ou fundo. O servidor só ajusta o formato e os limites do arquivo.</AlertDescription></Alert>
          )}

          {sound && (
            <Card size="sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Music2 className="size-4 text-primary" />Trecho do áudio</CardTitle>
                <CardDescription>Escolha o início, o fim e o volume. O trecho pode ter até 10 segundos.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center justify-between gap-3"><span className="min-w-0 truncate text-sm">{sound.file.name}</span><Badge variant="outline">{Math.ceil(sound.file.size / 1024)} KB</Badge></div>
                <audio ref={audioElement} className="w-full" src={sound.url} controls preload="metadata" onLoadedMetadata={loadSoundMetadata} onPlay={startPlaybackInSelection} onTimeUpdate={keepPlaybackInSelection} />
                {soundDurationMs > 0 && (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <div className="flex justify-between gap-3"><Label htmlFor="audio-start">Início</Label><output className="text-xs tabular-nums text-muted-foreground">{formatSeconds(audioEdit.startMs)}</output></div>
                        <input id="audio-start" className="h-8 w-full accent-primary" type="range" min="0" max={Math.max(0, soundDurationMs - 1)} step="100" value={audioEdit.startMs} disabled={submitting} onChange={(event) => changeAudioStart(Number(event.target.value))} />
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between gap-3"><Label htmlFor="audio-end">Fim</Label><output className="text-xs tabular-nums text-muted-foreground">{formatSeconds(audioEdit.endMs)}</output></div>
                        <input id="audio-end" className="h-8 w-full accent-primary" type="range" min={audioEdit.startMs + 1} max={Math.min(soundDurationMs, audioEdit.startMs + 10_000)} step="100" value={audioEdit.endMs} disabled={submitting} onChange={(event) => changeAudioEnd(Number(event.target.value))} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between gap-3"><Label htmlFor="audio-volume">Volume</Label><output className="text-xs tabular-nums text-muted-foreground">{Math.round(audioEdit.volume * 100)}%</output></div>
                      <input id="audio-volume" className="h-8 w-full accent-primary" type="range" min="0" max="1" step="0.05" value={audioEdit.volume} disabled={submitting} onChange={(event) => setAudioEdit((current) => ({ ...current, volume: Number(event.target.value) }))} />
                    </div>
                    <p className="text-sm text-muted-foreground" aria-live="polite">Trecho selecionado: {formatSeconds(selectedDuration)}.</p>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ImagePlus className="size-5 text-primary" />Arquivos da figurinha</CardTitle>
            <CardDescription>O servidor gera uma imagem WebP de 512 × 512 e um áudio Opus com os ajustes selecionados.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="sticker-image">Imagem</Label>
              <Input id="sticker-image" type="file" accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif" required disabled={submitting} onChange={(event) => void selectImage(event.target.files?.[0])} />
              <p className="text-xs text-muted-foreground">JPEG, PNG, WebP ou GIF, até 3 MB. Imagens estáticas podem ser recortadas.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="sticker-sound">Áudio</Label>
              <Input id="sticker-sound" type="file" accept="audio/opus,audio/ogg,audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/webm,.opus,.ogg,.mp3,.wav,.m4a,.aac,.webm" required disabled={submitting} onChange={(event) => selectSound(event.target.files?.[0])} />
              <p className="text-xs text-muted-foreground">Opus, Ogg, MP3, WAV, M4A, AAC ou WebM, até 3 MB e 5 minutos.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="sticker-name">Nome</Label>
              <Input id="sticker-name" type="text" maxLength={60} required placeholder="Ex.: risada do cachorro" value={name} disabled={submitting} onChange={(event) => setName(event.target.value)} />
            </div>
            <Alert><Info /><AlertTitle>Análise antes da publicação</AlertTitle><AlertDescription>Você acompanha o envio enquanto a automação verifica conteúdo NSFW. Casos incertos seguem para a curadoria.</AlertDescription></Alert>
            {submitting && <div className="space-y-2"><Progress value={66} /><p className="text-xs text-muted-foreground" aria-live="polite">{message}</p></div>}
            {message && messageKind === 'erro' && <Alert variant="destructive"><XCircle /><AlertTitle>Não foi possível enviar</AlertTitle><AlertDescription>{message}</AlertDescription></Alert>}
            {message && messageKind === 'ok' && <Alert><CheckCircle2 className="text-primary" /><AlertTitle>Envio concluído</AlertTitle><AlertDescription>{message}</AlertDescription></Alert>}

            <Button className="w-full" type="submit" size="lg" disabled={submitting}>
              {submitting ? <><LoaderCircle className="animate-spin" />Enviando…</> : <><Upload data-icon="inline-start" />Enviar para o hub</>}
            </Button>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
