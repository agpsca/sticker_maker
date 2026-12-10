'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest } from '@/lib/client/api';
import { BASE_PATH, MAX_UPLOAD_BYTES, type MediaType, isMediaType } from '@/lib/constants';
import type { StickerView, UploadResponse } from '@/lib/types';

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
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<MessageKind>('');

  useEffect(() => {
    if (authorInput.current) {
      authorInput.current.value = localStorage.getItem('figurinhas-autor') || '';
    }
    return () => {
      operationController.current?.abort();
      if (redirectTimer.current !== null) window.clearTimeout(redirectTimer.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  function selectFile(file: File | undefined) {
    mediaElement.current = null;
    setMessage('');
    setMessageKind('');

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
    setMessageKind('');

    try {
      setMessage('Enviando… 0%');
      const uploaded = await uploadFile(preview.file, preview.mediaType, controller.signal, (percentage) => {
        setMessage(`Enviando… ${percentage}%`);
      });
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

      setMessage('Publicado gratuitamente! Abrindo a galeria…');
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
    <>
      <span className="gratuito">Grátis · sem cadastro</span>
      <h1>Crie e publique sua figurinha</h1>
      <p className="sub">Escolha um arquivo do aparelho, confira a prévia e publique. Você poderá apagar o upload depois usando este mesmo navegador.</p>
      <div className="editor">
        <div className="previa">
          {!preview && <span>Escolha uma imagem ou um vídeo</span>}
          {preview && isVideo && (
            <video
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

        <form className="controles painel" onSubmit={submit}>
          <label className="arquivo">
            Escolher imagem ou vídeo de até 60 MB
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
              required
              disabled={submitting}
              onChange={(event) => selectFile(event.target.files?.[0])}
            />
          </label>
          <label>
            Título
            <input
              type="text"
              maxLength={60}
              placeholder="Ex.: reação surpresa"
              value={title}
              disabled={submitting}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label>
            Crédito do autor
            <input ref={authorInput} type="text" maxLength={30} placeholder="Seu nome ou @ (opcional)" disabled={submitting} />
          </label>
          <label className="linha">
            <input
              type="checkbox"
              checked={sound}
              disabled={!isVideo || submitting}
              onChange={(event) => setSound(event.target.checked)}
            />
            Indicar que o vídeo tem som
          </label>
          <div className="aviso">Ao publicar, a figurinha ficará visível para qualquer pessoa neste hub. Não é necessário criar conta e nada será cobrado.</div>
          <button className="primario" type="submit" disabled={submitting}>
            {submitting ? 'Publicando…' : 'Publicar gratuitamente no hub'}
          </button>
          <div className={`msg ${messageKind}`} role="status">{message}</div>
        </form>
      </div>
    </>
  );
}
