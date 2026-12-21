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
    if (userError || !user) return apiError(401, 'O link expirou. Solicite outro e-mail.', 'RECOVERY_EXPIRED');

    await enforceRateLimit({ scope: 'password:user', identity: user.id, limit: 5, windowSeconds: 3600 });

    const body = await request.json() as { password?: unknown };
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 12 || password.length > 72) {
      return apiError(400, 'Use uma senha com 12 a 72 caracteres.', 'INVALID_PASSWORD');
    }

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      console.error('Falha ao redefinir senha:', error.message);
      return apiError(400, 'Não foi possível usar essa senha.', 'PASSWORD_UPDATE_FAILED');
    }
    await supabase.auth.signOut({ scope: 'local' });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
