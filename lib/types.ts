export type StickerStatus = 'pending' | 'approved' | 'rejected';

export interface StickerView {
  id: string;
  titulo: string;
  autor: string;
  imageUrl: string;
  soundUrl: string;
  animada: boolean;
  segundos: number;
  quando: string;
  meu: boolean;
  podeApagar: boolean;
  status: StickerStatus;
}

export interface GalleryResponse {
  itens: StickerView[];
}

export interface ApiErrorBody {
  erro: string;
  codigo: string;
}
