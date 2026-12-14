import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/server/auth';
import { apiError, rejectInvalidOrigin } from '@/lib/server/http';
import { ProfileServiceError, saveUsername } from '@/lib/server/profiles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;

  try {
    const user = await getCurrentUser();
    if (!user) return apiError(401, 'Entre na sua conta para editar o perfil.', 'AUTH_REQUIRED');
    const body = await request.json() as { username?: unknown };
    const username = await saveUsername(user.id, body.username);
    return NextResponse.json({ username });
  } catch (error) {
    if (error instanceof ProfileServiceError) return apiError(error.status, error.message, error.code);
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
