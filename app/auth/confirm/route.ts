import type { EmailOtpType } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { safeInternalPath } from '@/lib/safe-path';

export const dynamic = 'force-dynamic';

const ALLOWED_TYPES = new Set<EmailOtpType>(['email', 'signup', 'recovery', 'email_change', 'invite']);

export async function GET(request: NextRequest): Promise<NextResponse> {
  const tokenHash = request.nextUrl.searchParams.get('token_hash');
  const type = request.nextUrl.searchParams.get('type') as EmailOtpType | null;
  const fallback = type === 'recovery' ? '/reset-password' : '/profile';
  const next = safeInternalPath(request.nextUrl.searchParams.get('next'), fallback);

  if (tokenHash && type && ALLOWED_TYPES.has(type)) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, request.url));
  }

  return NextResponse.redirect(new URL('/login?verification=invalid', request.url));
}
