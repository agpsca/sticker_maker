import type { User } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getSupabaseAdmin } from '@/lib/server/supabase';

export async function getCurrentUser(): Promise<User | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data.user;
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

export async function getAuthContext(): Promise<{ user: User | null; admin: boolean; username: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { user: null, admin: false, username: null };
  const [admin, username] = await Promise.all([isAdmin(user.id), getUsername(user.id)]);
  return { user, admin, username };
}
