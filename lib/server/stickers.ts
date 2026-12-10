import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BASE_PATH, MEDIA_EXTENSIONS, type MediaType, isMediaType } from '@/lib/constants';
import type { CreateStickerInput, StickerView, UploadResponse } from '@/lib/types';
import {
  mutateDatabase,
  readDatabase,
  UPLOADS_DIR,
  type StoredSticker,
  type StoredUpload,
} from '@/lib/server/database';
import { isMediaContent, safeFileName } from '@/lib/server/media';

const ABANDONED_UPLOAD_MS = 60 * 60 * 1000;

export class StickerServiceError extends Error {
  constructor(message: string, readonly status: number, readonly code = 'ERRO') {
    super(message);
  }
}

function ownerOf(item: StoredSticker | StoredUpload): string | null {
  return item.ownerId || item.userId || null;
}

function cleanText(value: unknown, maximum: number, fallback = ''): string {
  const result = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maximum);
  return result || fallback;
}

function stickerView(sticker: StoredSticker, viewerId: string | null): StickerView {
  return {
    id: sticker.id,
    titulo: sticker.title,
    autor: sticker.author || 'Comunidade',
    mediaUrl: sticker.mediaUrl,
    coverUrl: sticker.coverUrl,
    mediaType: sticker.mediaType,
    som: sticker.hasSound,
    segundos: sticker.duration,
    quando: sticker.createdAt,
    meu: ownerOf(sticker) === viewerId,
  };
}

export async function listStickers(viewerId: string, search: string): Promise<StickerView[]> {
  const database = await readDatabase();
  const query = cleanText(search, 80).toLocaleLowerCase('pt-BR');
  let items = database.stickers
    .filter((item) => item.status === 'aprovada' && item.kind !== 'pessoal')
    .sort((first, second) => second.createdAt - first.createdAt);

  if (query) {
    items = items.filter((item) => `${item.title} ${item.author || 'Comunidade'}`.toLocaleLowerCase('pt-BR').includes(query));
  }

  return items.map((item) => stickerView(item, viewerId));
}

export async function saveUpload(
  contents: Buffer,
  mediaType: MediaType,
  originalName: unknown,
  ownerId: string,
): Promise<UploadResponse> {
  const id = randomUUID();
  const file = `${id}${MEDIA_EXTENSIONS[mediaType]}`;

  await mutateDatabase(async (database) => {
    await writeFile(path.join(UPLOADS_DIR, file), contents, { flag: 'wx', mode: 0o600 });
    database.uploads.push({ id, file, ownerId, mediaType, createdAt: Date.now() });
  });

  return {
    id,
    nome: safeFileName(originalName),
    mediaType,
    url: `${BASE_PATH}/media/${file}`,
  };
}

export async function createSticker(input: CreateStickerInput, ownerId: string): Promise<StickerView> {
  const mediaUrl = String(input.mediaUrl || '');
  const requestedMediaType = String(input.mediaType || '');
  if (!mediaUrl.startsWith(`${BASE_PATH}/media/`) || !isMediaType(requestedMediaType)) {
    throw new StickerServiceError('Envie primeiro um arquivo válido.', 400);
  }

  return mutateDatabase(async (database) => {
    const mediaFile = path.basename(mediaUrl);
    const upload = database.uploads.find((item) => item.file === mediaFile && ownerOf(item) === ownerId);
    if (!upload || upload.mediaType !== requestedMediaType || !existsSync(path.join(UPLOADS_DIR, mediaFile))) {
      throw new StickerServiceError('O arquivo enviado não foi encontrado neste navegador.', 400);
    }

    const id = randomUUID().replaceAll('-', '').slice(0, 16);
    let coverUrl: string | null = null;
    const coverMatch = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(input.cover || ''));

    if (coverMatch) {
      const cover = Buffer.from(coverMatch[2], 'base64');
      const coverType = `image/${coverMatch[1]}`;
      if (cover.length <= 1_000_000 && isMediaContent(cover, coverType)) {
        const extension = coverMatch[1] === 'jpeg' ? 'jpg' : coverMatch[1];
        const coverFile = `${id}.cover.${extension}`;
        await writeFile(path.join(UPLOADS_DIR, coverFile), cover, { flag: 'wx', mode: 0o600 });
        coverUrl = `${BASE_PATH}/media/${coverFile}`;
      }
    }

    const author = cleanText(input.autor, 30).replace(/^@+/, '') || 'Comunidade';
    const sticker: StoredSticker = {
      id,
      ownerId,
      author,
      title: cleanText(input.titulo, 60, 'Sem título'),
      mediaUrl,
      coverUrl,
      mediaType: requestedMediaType,
      hasSound: Boolean(input.som) && requestedMediaType.startsWith('video/'),
      duration: Math.max(0, Math.min(15, Number(input.duracao) || 0)),
      status: 'aprovada',
      kind: 'hub',
      createdAt: Date.now(),
    };
    database.stickers.push(sticker);
    return stickerView(sticker, ownerId);
  });
}

export async function deleteSticker(id: string, viewerId: string | null): Promise<void> {
  if (!viewerId) throw new StickerServiceError('Este navegador não é o dono da figurinha.', 403);

  const files = await mutateDatabase((database) => {
    const index = database.stickers.findIndex((item) => item.id === id);
    if (index < 0) throw new StickerServiceError('Figurinha não encontrada.', 404);

    const removed = database.stickers[index];
    if (ownerOf(removed) !== viewerId) {
      throw new StickerServiceError('Você só pode apagar figurinhas enviadas neste navegador.', 403);
    }

    database.stickers.splice(index, 1);
    const mediaStillUsed = database.stickers.some((item) => item.mediaUrl === removed.mediaUrl);
    if (!mediaStillUsed) {
      database.uploads = database.uploads.filter((item) => item.file !== path.basename(removed.mediaUrl));
    }

    return [removed.coverUrl, mediaStillUsed ? null : removed.mediaUrl]
      .filter((value): value is string => Boolean(value))
      .map((value) => path.join(UPLOADS_DIR, path.basename(value)));
  });

  await Promise.all(files.map((file) => unlink(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') console.error('Não foi possível apagar', file, error);
  })));
}

export async function mediaAccess(fileName: string, viewerId: string | null): Promise<{ allowed: boolean; isPublic: boolean }> {
  if (path.basename(fileName) !== fileName) return { allowed: false, isPublic: false };
  const database = await readDatabase();
  const mediaPath = `${BASE_PATH}/media/${fileName}`;
  const linked = database.stickers.find((item) => item.mediaUrl === mediaPath || item.coverUrl === mediaPath);

  if (linked) {
    const isPublic = linked.status === 'aprovada' && linked.kind !== 'pessoal';
    return { allowed: isPublic || ownerOf(linked) === viewerId, isPublic };
  }

  const upload = database.uploads.find((item) => item.file === fileName);
  return { allowed: Boolean(upload && ownerOf(upload) === viewerId), isPublic: false };
}

export async function cleanupAbandonedUploads(): Promise<number> {
  const cutoff = Date.now() - ABANDONED_UPLOAD_MS;
  const database = await readDatabase();
  const usedFiles = new Set(database.stickers.flatMap((item) => [item.mediaUrl, item.coverUrl])
    .filter((value): value is string => Boolean(value))
    .map((value) => path.basename(value)));
  const hasAbandoned = database.uploads.some((item) => !usedFiles.has(item.file) && Number(item.createdAt || 0) < cutoff);
  if (!hasAbandoned) return 0;

  const files = await mutateDatabase((workingDatabase) => {
    const currentUsedFiles = new Set(workingDatabase.stickers.flatMap((item) => [item.mediaUrl, item.coverUrl])
      .filter((value): value is string => Boolean(value))
      .map((value) => path.basename(value)));
    const abandoned = workingDatabase.uploads.filter((item) => !currentUsedFiles.has(item.file) && Number(item.createdAt || 0) < cutoff);
    const abandonedFiles = new Set(abandoned.map((item) => item.file));
    workingDatabase.uploads = workingDatabase.uploads.filter((item) => !abandonedFiles.has(item.file));
    return [...abandonedFiles];
  });

  await Promise.all(files.map((file) => unlink(path.join(UPLOADS_DIR, path.basename(file))).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') console.error('Não foi possível limpar upload abandonado', file, error);
  })));
  return files.length;
}
