import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import type { ApiErrorBody } from '@/lib/types';

export function apiError(status: number, message: string, code = 'ERRO'): NextResponse<ApiErrorBody> {
  return NextResponse.json({ erro: message, codigo: code }, { status });
}

export function rejectInvalidOrigin(request: NextRequest): NextResponse<ApiErrorBody> | null {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  try {
    if (new URL(origin).host === request.headers.get('host')) return null;
  } catch {
    // A resposta abaixo trata origens malformadas.
  }
  return apiError(403, 'Origem da requisição não permitida.', 'ORIGEM_INVALIDA');
}
