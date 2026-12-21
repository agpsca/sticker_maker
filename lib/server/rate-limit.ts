import { createHmac } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { getSupabaseAdmin, getSupabaseConfig } from '@/lib/server/supabase';

export interface RateLimitRule {
  scope: string;
  identity: string;
  limit: number;
  windowSeconds: number;
}

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retry_after_seconds: number;
}

export class RateLimitError extends Error {
  constructor(
    message: string,
    readonly retryAfterSeconds: number,
    readonly code = 'RATE_LIMITED',
  ) {
    super(message);
  }
}

function normalizedAddress(value: string | null): string | null {
  const address = value?.split(',')[0]?.trim();
  return address && address.length <= 128 ? address : null;
}

export function getClientAddress(request: NextRequest): string {
  const cloudflareAddress = request.headers.has('cf-ray')
    ? normalizedAddress(request.headers.get('cf-connecting-ip'))
    : null;
  return cloudflareAddress
    || normalizedAddress(request.headers.get('x-vercel-forwarded-for'))
    || normalizedAddress(request.headers.get('x-real-ip'))
    || normalizedAddress(request.headers.get('x-forwarded-for'))
    || 'unknown';
}

function keyHash(scope: string, identity: string): string {
  return createHmac('sha256', getSupabaseConfig().ownerHashSecret)
    .update(`${scope}\0${identity}`)
    .digest('hex');
}

export async function enforceRateLimit(rule: RateLimitRule): Promise<void> {
  if (!/^[a-z0-9:_-]{1,64}$/i.test(rule.scope)) throw new Error('Escopo de rate limit inválido.');
  if (!rule.identity || rule.identity.length > 256) throw new Error('Identidade de rate limit inválida.');
  if (!Number.isInteger(rule.limit) || rule.limit < 1 || !Number.isInteger(rule.windowSeconds) || rule.windowSeconds < 1) {
    throw new Error('Política de rate limit inválida.');
  }

  const { data, error } = await getSupabaseAdmin().rpc('consume_rate_limit', {
    p_scope: rule.scope,
    p_key_hash: keyHash(rule.scope, rule.identity),
    p_limit: rule.limit,
    p_window_seconds: rule.windowSeconds,
  });
  if (error) throw new Error(`Não foi possível aplicar o limite de requisições: ${error.message}`);

  const result = (Array.isArray(data) ? data[0] : data) as RateLimitResult | null;
  if (!result || typeof result.allowed !== 'boolean') throw new Error('O Supabase retornou um rate limit inválido.');
  if (!result.allowed) {
    const retryAfter = Math.max(1, Number(result.retry_after_seconds) || rule.windowSeconds);
    console.warn(JSON.stringify({ event: 'rate_limit_exceeded', scope: rule.scope, retryAfter }));
    throw new RateLimitError(
      'Muitas tentativas. Aguarde antes de tentar novamente.',
      retryAfter,
    );
  }
}
