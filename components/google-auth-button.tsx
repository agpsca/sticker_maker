'use client';

import { Button } from '@/components/ui/button';
import { getSupabaseBrowser } from '@/lib/supabase/client';

export function GoogleAuthButton({ nextPath, disabled, onStart, onError }: {
  nextPath: string;
  disabled: boolean;
  onStart: () => void;
  onError: (message: string) => void;
}) {
  async function enterWithGoogle() {
    onStart();
    try {
      const callback = new URL('/auth/callback', window.location.origin);
      callback.searchParams.set('provider', 'google');
      callback.searchParams.set('next', nextPath);
      const { error } = await getSupabaseBrowser().auth.signInWithOAuth({
        provider: 'google', options: { redirectTo: callback.href, queryParams: { prompt: 'select_account' } },
      });
      if (error) throw error;
    } catch {
      onError('Não foi possível entrar com o Google. Tente novamente.');
    }
  }

  return <Button className="w-full" type="button" variant="outline" disabled={disabled} onClick={enterWithGoogle}>Continuar com o Google</Button>;
}
