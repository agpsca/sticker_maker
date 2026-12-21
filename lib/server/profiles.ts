import { getSupabaseAdmin } from '@/lib/server/supabase';

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

export class ProfileServiceError extends Error {
  constructor(message: string, readonly status: number, readonly code = 'PROFILE_ERROR') {
    super(message);
  }
}

export function normalizeUsername(value: unknown): string {
  const username = String(value ?? '').trim().toLowerCase();
  if (!USERNAME_PATTERN.test(username)) {
    throw new ProfileServiceError('Use de 3 a 20 letras minúsculas, números ou _.', 400, 'INVALID_USERNAME');
  }
  return username;
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('profiles')
    .select('user_id')
    .eq('username', username)
    .maybeSingle();
  if (error) throw new ProfileServiceError(`Não foi possível consultar o nome de usuário: ${error.message}`, 502);
  return !data;
}

export async function saveUsername(userId: string, value: unknown): Promise<string> {
  const username = normalizeUsername(value);
  const { data, error } = await getSupabaseAdmin()
    .from('profiles')
    .upsert(
      { user_id: userId, username, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    )
    .select('username')
    .single();

  if (error?.code === '23505') {
    throw new ProfileServiceError('Esse nome de usuário já está em uso.', 409, 'USERNAME_TAKEN');
  }
  if (error) throw new ProfileServiceError(`Não foi possível atualizar o perfil: ${error.message}`, 502);
  return data.username as string;
}
