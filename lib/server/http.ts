import { randomUUID } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { BASE_PATH, MAX_JSON_BYTES, VISITOR_COOKIE } from '@/lib/constants';
import type { ApiErrorBody } from '@/lib/types';

export class RequestBodyError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function apiError(status: number, message: string, code = 'ERRO'): NextResponse<ApiErrorBody> {
  return NextResponse.json({ erro: message, codigo: code }, { status });
}

export async function readBody(request: Request, limit: number): Promise<Buffer> {
  if (!request.body) return Buffer.alloc(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new RequestBodyError('O corpo da requisição é grande demais.', 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)), size);
}

export async function readJson(request: Request): Promise<unknown> {
  const body = await readBody(request, MAX_JSON_BYTES);
  if (!body.length) return {};
  try {
    return JSON.parse(body.toString('utf8')) as unknown;
  } catch {
    throw new RequestBodyError('JSON inválido.', 400);
  }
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
