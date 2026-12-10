import type { MediaType } from '@/lib/constants';

export interface StickerView {
  id: string;
  titulo: string;
  autor: string;
  mediaUrl: string;
  coverUrl: string | null;
  mediaType: MediaType;
  som: boolean;
  segundos: number;
  quando: number;
  meu: boolean;
}

export interface GalleryResponse {
  itens: StickerView[];
}

export interface UploadResponse {
  id: string;
  nome: string;
  mediaType: MediaType;
  url: string;
}

export interface CreateStickerInput {
  titulo?: unknown;
  autor?: unknown;
  mediaUrl?: unknown;
  mediaType?: unknown;
  cover?: unknown;
  som?: unknown;
  duracao?: unknown;
}

export interface ApiErrorBody {
  erro: string;
  codigo: string;
}
