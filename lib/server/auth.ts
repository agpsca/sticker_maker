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
    .from('admin_users')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(`Não foi possível verificar o administrador: ${error.message}`);
  return Boolean(data);
}

export async function getAuthContext(): Promise<{ user: User | null; admin: boolean }> {
  const user = await getCurrentUser();
  return { user, admin: user ? await isAdmin(user.id) : false };
}
