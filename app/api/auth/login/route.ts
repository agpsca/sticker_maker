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
    const body = await request.json() as { email?: unknown; password?: unknown; captchaToken?: unknown };
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const captchaToken = typeof body.captchaToken === 'string' && body.captchaToken.length <= 4096 ? body.captchaToken : '';
    if (!email || !password || email.length > 254 || password.length > 256) {
      return apiError(400, 'Informe o e-mail e a senha.', 'INVALID_CREDENTIALS');
    }

    if (TURNSTILE_SITE_KEY && !captchaToken) {
      return apiError(400, 'Conclua a verificação anti-bot.', 'CAPTCHA_REQUIRED');
    }

    const address = getClientAddress(request);
    await Promise.all([
      enforceRateLimit({ scope: 'login:ip', identity: address, limit: 10, windowSeconds: 600 }),
      enforceRateLimit({ scope: 'login:account', identity: email, limit: 5, windowSeconds: 600 }),
    ]);

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: captchaToken ? { captchaToken } : undefined,
    });
    if (error) {
      if (error.message.toLowerCase().includes('captcha')) {
        return apiError(400, 'A verificação anti-bot expirou. Tente novamente.', 'CAPTCHA_FAILED');
      }
      if (error.message === 'Invalid login credentials' || error.status === 400) {
        return apiError(401, 'E-mail ou senha inválidos.', 'INVALID_CREDENTIALS');
      }
      console.error('Falha no login do Supabase:', error.message);
      return apiError(502, 'Não foi possível entrar agora.', 'AUTH_UNAVAILABLE');
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
