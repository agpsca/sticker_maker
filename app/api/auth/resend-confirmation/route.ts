import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { apiError, rateLimitError, rejectInvalidOrigin } from '@/lib/server/http';
import { enforceRateLimit, getClientAddress } from '@/lib/server/rate-limit';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { TURNSTILE_SITE_KEY } from '@/lib/turnstile';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COOLDOWN_SECONDS = 60;

export async function POST(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  if (!TURNSTILE_SITE_KEY) return apiError(503, 'O reenvio ainda não está disponível.', 'RESEND_NOT_CONFIGURED');

  try {
    const body = await request.json() as { email?: unknown; captchaToken?: unknown };
    const email = String(body.email ?? '').trim().toLowerCase();
    const captchaToken = typeof body.captchaToken === 'string' && body.captchaToken.length >= 20 && body.captchaToken.length <= 4096
      ? body.captchaToken
      : '';
    if (!email || email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) return apiError(400, 'Informe um e-mail válido.', 'INVALID_EMAIL');
    if (!captchaToken) return apiError(400, 'Conclua a verificação anti-bot.', 'CAPTCHA_REQUIRED');

    const address = getClientAddress(request);
    await Promise.all([
      enforceRateLimit({ scope: 'resend:ip', identity: address, limit: 5, windowSeconds: 3600 }),
      enforceRateLimit({ scope: 'resend:account', identity: email, limit: 3, windowSeconds: 3600 }),
      enforceRateLimit({ scope: 'resend:cooldown', identity: email, limit: 1, windowSeconds: COOLDOWN_SECONDS }),
    ]);

    const supabase = await createSupabaseServerClient();
    const emailRedirectTo = new URL('/auth/callback?next=/profile', request.url).toString();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo, captchaToken },
    });
    if (error?.message.toLowerCase().includes('captcha')) {
      return apiError(400, 'A verificação anti-bot expirou. Tente novamente.', 'CAPTCHA_FAILED');
    }
    if (error) console.warn(JSON.stringify({ event: 'confirmation_resend_failed', code: error.code || 'AUTH_ERROR' }));

    return NextResponse.json({ ok: true, cooldownSeconds: COOLDOWN_SECONDS });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
