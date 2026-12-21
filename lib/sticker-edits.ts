import { MAX_SOUND_DURATION_MS } from '@/lib/constants';

export const STICKER_OUTPUT_SIZE = 512;
export const MIN_IMAGE_ZOOM = 1;
export const MAX_IMAGE_ZOOM = 3;
export const MIN_AUDIO_VOLUME = 0;
export const MAX_AUDIO_VOLUME = 1;

export type StickerBackground = 'transparent' | 'solid';

export interface StickerImageEdit {
  zoom: number;
  positionX: number;
  positionY: number;
  background: StickerBackground;
  backgroundColor: string;
}

export interface StickerAudioEdit {
  startMs: number;
  endMs: number;
  volume: number;
}

export interface StickerImagePlacement {
  width: number;
  height: number;
  left: number;
  top: number;
}

export const DEFAULT_IMAGE_EDIT: StickerImageEdit = {
  zoom: 1,
  positionX: 0,
  positionY: 0,
  background: 'transparent',
  backgroundColor: '#ffffff',
};

export class StickerEditValidationError extends Error {}

function finiteNumber(value: unknown, label: string): number {
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '') {
    throw new StickerEditValidationError(`${label} é inválido.`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new StickerEditValidationError(`${label} é inválido.`);
  return parsed;
}

function inRange(value: number, minimum: number, maximum: number, label: string): number {
  if (value < minimum || value > maximum) {
    throw new StickerEditValidationError(`${label} deve ficar entre ${minimum} e ${maximum}.`);
  }
  return value;
}

export function validateImageEdit(value: Partial<Record<keyof StickerImageEdit, unknown>>): StickerImageEdit {
  const zoom = inRange(finiteNumber(value.zoom, 'O zoom'), MIN_IMAGE_ZOOM, MAX_IMAGE_ZOOM, 'O zoom');
  const positionX = inRange(finiteNumber(value.positionX, 'A posição horizontal'), -1, 1, 'A posição horizontal');
  const positionY = inRange(finiteNumber(value.positionY, 'A posição vertical'), -1, 1, 'A posição vertical');
  const background = value.background;
  if (background !== 'transparent' && background !== 'solid') {
    throw new StickerEditValidationError('O fundo selecionado é inválido.');
  }
  const backgroundColor = String(value.backgroundColor ?? '').toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(backgroundColor)) {
    throw new StickerEditValidationError('A cor de fundo deve usar o formato hexadecimal.');
  }
  return { zoom, positionX, positionY, background, backgroundColor };
}

export function validateAudioEdit(
  value: Partial<Record<keyof StickerAudioEdit, unknown>>,
  sourceDurationMs?: number,
): StickerAudioEdit {
  const startMs = finiteNumber(value.startMs, 'O início do áudio');
  const endMs = finiteNumber(value.endMs, 'O fim do áudio');
  const volume = inRange(finiteNumber(value.volume, 'O volume'), MIN_AUDIO_VOLUME, MAX_AUDIO_VOLUME, 'O volume');
  if (!Number.isInteger(startMs) || startMs < 0) {
    throw new StickerEditValidationError('O início do áudio deve ser um número inteiro maior ou igual a zero.');
  }
  if (!Number.isInteger(endMs) || endMs <= startMs) {
    throw new StickerEditValidationError('O fim do áudio deve ser posterior ao início.');
  }
  if (endMs - startMs > MAX_SOUND_DURATION_MS) {
    throw new StickerEditValidationError('O trecho de áudio deve ter no máximo 10 segundos.');
  }
  if (sourceDurationMs !== undefined && endMs > sourceDurationMs + 50) {
    throw new StickerEditValidationError('O trecho selecionado ultrapassa a duração do áudio.');
  }
  return { startMs, endMs, volume };
}

export function resolveImagePlacement(
  sourceWidth: number,
  sourceHeight: number,
  edit: StickerImageEdit,
): StickerImagePlacement {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth <= 0 || sourceHeight <= 0) {
    throw new StickerEditValidationError('As dimensões da imagem são inválidas.');
  }
  const scale = Math.max(STICKER_OUTPUT_SIZE / sourceWidth, STICKER_OUTPUT_SIZE / sourceHeight) * edit.zoom;
  const width = Math.ceil(sourceWidth * scale);
  const height = Math.ceil(sourceHeight * scale);
  const overflowX = width - STICKER_OUTPUT_SIZE;
  const overflowY = height - STICKER_OUTPUT_SIZE;
  return {
    width,
    height,
    left: Math.round(-overflowX / 2 + edit.positionX * overflowX / 2),
    top: Math.round(-overflowY / 2 + edit.positionY * overflowY / 2),
  };
}
