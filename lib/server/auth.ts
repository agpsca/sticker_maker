import type { User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getSupabaseAdmin } from '@/lib/server/supabase';

export interface AuthContext {
  user: User | null;
  admin: boolean;
  username: string | null;
  mfaVerified: boolean;
}

async function hasSupabaseSessionCookie(): Promise<boolean> {
  const cookieStore = await cookies();
  return cookieStore.getAll().some(({ name }) => name.startsWith('sb-') && name.includes('-auth-token'));
}

export async function getSessionUser(): Promise<User | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return null;
  if (!await hasSupabaseSessionCookie()) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user;
}

export async function getCurrentUser(): Promise<User | null> {
  const user = await getSessionUser();
  if (user?.app_metadata.provider === 'google' && !await getUsername(user.id)) return null;
  return user;
}

export async function isAdmin(userId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('user_roles')
    .select('user_id')
    .eq('user_id', userId)
    .eq('role', 'admin')
    .maybeSingle();
  if (error) throw new Error(`Não foi possível verificar o administrador: ${error.message}`);
  return Boolean(data);
}

export async function getUsername(userId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('profiles')
    .select('username')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(`Não foi possível consultar o perfil: ${error.message}`);
  return data?.username || null;
}

export async function getAuthContext(): Promise<AuthContext> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return { user: null, admin: false, username: null, mfaVerified: false };
  }
  if (!await hasSupabaseSessionCookie()) {
    return { user: null, admin: false, username: null, mfaVerified: false };
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userError ? null : userData.user;
  if (!user) return { user: null, admin: false, username: null, mfaVerified: false };

  const [admin, username, assurance] = await Promise.all([
    isAdmin(user.id),
    getUsername(user.id),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  if (user.app_metadata.provider === 'google' && !username) return { user: null, admin: false, username: null, mfaVerified: false };
  return {
    user,
    admin,
    username,
    mfaVerified: !assurance.error && assurance.data.currentLevel === 'aal2',
  };
}
