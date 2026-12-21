import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import type { ApiErrorBody } from '@/lib/types';
import { RateLimitError } from '@/lib/server/rate-limit';

export function apiError(status: number, message: string, code = 'ERRO'): NextResponse<ApiErrorBody> {
  return NextResponse.json({ erro: message, codigo: code }, { status });
}

export function rateLimitError(error: unknown): NextResponse<ApiErrorBody> | null {
  if (!(error instanceof RateLimitError)) return null;
  const response = apiError(429, error.message, error.code);
  response.headers.set('Retry-After', String(error.retryAfterSeconds));
  return response;
}

export function rejectInvalidOrigin(request: NextRequest): NextResponse<ApiErrorBody> | null {
  const origin = request.headers.get('origin');
  if (!origin) return apiError(403, 'A origem da requisição é obrigatória.', 'ORIGEM_AUSENTE');
  try {
    if (new URL(origin).host === request.headers.get('host')) return null;
  } catch {
    // A resposta abaixo trata origens malformadas.
  }
  return apiError(403, 'Origem da requisição não permitida.', 'ORIGEM_INVALIDA');
}
