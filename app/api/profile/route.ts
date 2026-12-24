import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getCurrentUser, getSessionUser, isAdmin } from '@/lib/server/auth';
import { apiError, rateLimitError, rejectInvalidOrigin } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { ProfileServiceError, saveUsername } from '@/lib/server/profiles';

import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getSupabaseAdmin } from '@/lib/server/supabase';
import { hasRecentLogin } from '@/lib/server/account-deletion';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;

  try {
    const user = await getCurrentUser();
    if (!user) return apiError(401, 'Entre na sua conta para editar o perfil.', 'AUTH_REQUIRED');
    await enforceRateLimit({ scope: 'profile:user', identity: user.id, limit: 10, windowSeconds: 3600 });
    const body = await request.json() as { username?: unknown };
    const username = await saveUsername(user.id, body.username);
    return NextResponse.json({ username });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    if (error instanceof ProfileServiceError) return apiError(error.status, error.message, error.code);
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  try {
    const user = await getSessionUser();
    if (!user) return apiError(401, 'Entre na sua conta para excluí-la.', 'AUTH_REQUIRED');
    if (request.headers.get('X-Confirm-Deletion') !== 'EXCLUIR') {
      return apiError(400, 'Digite EXCLUIR para confirmar.', 'CONFIRMATION_REQUIRED');
    }
    await enforceRateLimit({ scope: 'account-delete:user', identity: user.id, limit: 5, windowSeconds: 600 });
    const session = await createSupabaseServerClient();
    const { data, error } = await session.auth.getClaims();
    const claims = data?.claims;
    if (error || claims?.sub !== user.id || !hasRecentLogin(claims.amr)) {
      return apiError(403, 'Saia e entre novamente com sua senha ou com o Google. Depois, confirme a exclusão em até dez minutos.', 'RECENT_LOGIN_REQUIRED');
    }
    if (claims.aal !== 'aal2' && (user.factors?.some(f => f.status === 'verified') || await isAdmin(user.id))) {
      return apiError(403, 'Confirme o segundo fator antes de excluir sua conta.', 'MFA_REQUIRED');
    }
    const result = await getSupabaseAdmin().rpc('delete_sticker_account', { p_user_id: user.id });
    if (result.error) throw result.error;
    // Uma falha no logout não desfaz a exclusão.
    await session.auth.signOut({ scope: 'local' }).catch(() => undefined);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    console.error(JSON.stringify({ event: 'account_deletion_failed' }));
    return apiError(502, 'Não foi possível concluir a exclusão da conta.');
  }
}
