import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getUsername } from '@/lib/server/auth';
import { safeInternalPath } from '@/lib/safe-path';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const code = request.nextUrl.searchParams.get('code');
  const next = safeInternalPath(request.nextUrl.searchParams.get('next'));
  if (code) {
    const supabase = await createSupabaseServerClient();
    const flowId = request.nextUrl.searchParams.get('sb_flow_id');
    const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (!error && data.user) {
      const pending = data.user.app_metadata.provider === 'google' && !await getUsername(data.user.id);
      return NextResponse.redirect(new URL(pending ? `/register/google?next=${encodeURIComponent(next)}` : next, request.url));
    }
  }
  return NextResponse.redirect(new URL(request.nextUrl.searchParams.get('provider') === 'google' ? '/login?google=invalid' : '/login?recovery=invalid', request.url));
}
