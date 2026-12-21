import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { apiError, rateLimitError, rejectInvalidOrigin } from '@/lib/server/http';
import { normalizeUsername, ProfileServiceError } from '@/lib/server/profiles';
import { enforceRateLimit, getClientAddress } from '@/lib/server/rate-limit';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { TERMS_VERSION } from '@/lib/terms';
import { TURNSTILE_SITE_KEY } from '@/lib/turnstile';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function captchaToken(value: unknown): string | null {
  return typeof value === 'string' && value.length >= 20 && value.length <= 4096 ? value : null;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  if (!TURNSTILE_SITE_KEY) {
    return apiError(503, 'O cadastro ainda não está disponível.', 'REGISTRATION_NOT_CONFIGURED');
  }

  try {
    const body = await request.json() as { email?: unknown; password?: unknown; username?: unknown; captchaToken?: unknown; acceptedTerms?: unknown };
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const username = normalizeUsername(body.username);
    const token = captchaToken(body.captchaToken);
    if (!email || email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) return apiError(400, 'Informe um e-mail válido.', 'INVALID_EMAIL');
    if (password.length < 12 || password.length > 72) return apiError(400, 'Use uma senha com 12 a 72 caracteres.', 'INVALID_PASSWORD');
    if (body.acceptedTerms !== true) return apiError(400, 'Aceite os termos e a política de privacidade.', 'TERMS_REQUIRED');
    if (!token) return apiError(400, 'Conclua a verificação anti-bot.', 'CAPTCHA_REQUIRED');

    const address = getClientAddress(request);
    await Promise.all([
      enforceRateLimit({ scope: 'register:ip', identity: address, limit: 5, windowSeconds: 3600 }),
      enforceRateLimit({ scope: 'register:account', identity: email, limit: 3, windowSeconds: 3600 }),
      enforceRateLimit({ scope: 'register:username', identity: username, limit: 3, windowSeconds: 3600 }),
    ]);

    const supabase = await createSupabaseServerClient();
    const emailRedirectTo = new URL('/auth/callback?next=/profile', request.url).toString();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        captchaToken: token,
        emailRedirectTo,
        data: { username, terms_version: TERMS_VERSION },
      },
    });

    if (error) {
      const message = error.message.toLowerCase();
      if (message.includes('captcha')) return apiError(400, 'A verificação anti-bot expirou. Tente novamente.', 'CAPTCHA_FAILED');
      if (message.includes('signup') && message.includes('disabled')) {
        return apiError(503, 'O cadastro ainda não foi habilitado.', 'REGISTRATION_DISABLED');
      }
      if (message.includes('password') && (message.includes('weak') || message.includes('contain') || message.includes('breach') || message.includes('pwned'))) {
        return apiError(400, 'A senha não atende aos requisitos de segurança.', 'WEAK_PASSWORD');
      }
      if (message.includes('username') || message.includes('database error saving new user')) {
        return apiError(409, 'Esse nome de usuário já está em uso.', 'USERNAME_TAKEN');
      }
      if (message.includes('already registered') || message.includes('already exists')) {
        return NextResponse.json({ ok: true }, { status: 202 });
      }
      console.error('Falha no cadastro do Supabase:', error.message);
      return apiError(502, 'Não foi possível criar a conta agora.', 'REGISTRATION_FAILED');
    }

    if (data.session) await supabase.auth.signOut({ scope: 'local' });
    return NextResponse.json({ ok: true }, { status: 202 });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    if (error instanceof ProfileServiceError) return apiError(error.status, error.message, error.code);
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
