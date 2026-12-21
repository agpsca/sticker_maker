import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { apiError, rateLimitError, rejectInvalidOrigin } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;

  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return apiError(401, 'Entre na sua conta para alterar o e-mail.', 'AUTH_REQUIRED');
    await enforceRateLimit({ scope: 'profile-email:user', identity: user.id, limit: 5, windowSeconds: 86_400 });

    const body = await request.json() as { email?: unknown };
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!email || email.length > 254 || !email.includes('@')) return apiError(400, 'Informe um e-mail válido.', 'INVALID_EMAIL');

    const emailRedirectTo = new URL('/profile', request.url).toString();
    const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo });
    if (error) {
      if (error.message.toLowerCase().includes('already registered')) {
        return apiError(409, 'Esse e-mail já está associado a outra conta.', 'EMAIL_IN_USE');
      }
      console.error('Falha ao solicitar alteração de e-mail:', error.message);
      return apiError(400, 'Não foi possível alterar o e-mail.', 'EMAIL_UPDATE_FAILED');
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
