import { randomUUID } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { BASE_PATH, VISITOR_COOKIE } from '@/lib/constants';
import type { ApiErrorBody } from '@/lib/types';

export function apiError(status: number, message: string, code = 'ERRO'): NextResponse<ApiErrorBody> {
  return NextResponse.json({ erro: message, codigo: code }, { status });
}

export function visitorId(request: NextRequest): string | null {
  const id = request.cookies.get(VISITOR_COOKIE)?.value;
  return isValidVisitorId(id) ? id : null;
}

export function isValidVisitorId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function ensureVisitor(request: NextRequest): { id: string; isNew: boolean } {
  const existing = visitorId(request);
  return existing ? { id: existing, isNew: false } : { id: randomUUID(), isNew: true };
}

export function setVisitorCookie(response: NextResponse, visitor: { id: string; isNew: boolean }): void {
  if (!visitor.isNew) return;
  response.cookies.set(VISITOR_COOKIE, visitor.id, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 31_536_000,
    path: BASE_PATH,
  });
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
