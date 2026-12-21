import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { apiError, rateLimitError, rejectInvalidOrigin } from '@/lib/server/http';
import { enforceRateLimit, getClientAddress } from '@/lib/server/rate-limit';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { TURNSTILE_SITE_KEY } from '@/lib/turnstile';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;

  try {
    const body = await request.json() as { email?: unknown; captchaToken?: unknown };
    const email = String(body.email ?? '').trim().toLowerCase();
    const captchaToken = typeof body.captchaToken === 'string' && body.captchaToken.length <= 4096 ? body.captchaToken : '';
    if (!email || email.length > 254) return apiError(400, 'Informe um e-mail válido.', 'INVALID_EMAIL');
    if (TURNSTILE_SITE_KEY && !captchaToken) {
      return apiError(400, 'Conclua a verificação anti-bot.', 'CAPTCHA_REQUIRED');
    }

    const address = getClientAddress(request);
    await Promise.all([
      enforceRateLimit({ scope: 'recovery:ip', identity: address, limit: 5, windowSeconds: 3600 }),
      enforceRateLimit({ scope: 'recovery:account', identity: email, limit: 3, windowSeconds: 3600 }),
    ]);

    const callbackUrl = new URL('/auth/callback?next=/reset-password', request.url).toString();
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: callbackUrl,
      ...(captchaToken ? { captchaToken } : {}),
    });
    if (error?.message.toLowerCase().includes('captcha')) {
      return apiError(400, 'A verificação anti-bot expirou. Tente novamente.', 'CAPTCHA_FAILED');
    }
    if (error) console.error('Falha ao solicitar recuperação de senha:', error.message);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
