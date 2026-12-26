import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { safeInternalPath } from '@/lib/safe-path';
import { getSessionUser, getUsername } from '@/lib/server/auth';
import { normalizeUsername, ProfileServiceError } from '@/lib/server/profiles';
import { enforceRateLimit, RateLimitError } from '@/lib/server/rate-limit';
import { getSupabaseAdmin } from '@/lib/server/supabase';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { TERMS_VERSION } from '@/lib/terms';

const notices: Record<string, string> = {
  terms: 'Leia e aceite os termos de uso e a política de privacidade para concluir o cadastro.', username: 'Use de 3 a 20 letras minúsculas, números ou _.',
  taken: 'Esse nome já está em uso. Escolha outro.', limited: 'Muitas tentativas. Aguarde antes de tentar novamente.',
  failed: 'Não foi possível concluir o cadastro. Tente novamente.',
};

export const metadata = { title: 'Concluir cadastro com o Google' };

async function finish(next: string, form: FormData) {
  'use server';
  const user = await getSessionUser();
  if (!user || user.app_metadata.provider !== 'google') redirect('/login');
  const destination = safeInternalPath(next);
  let message = '';
  try {
    const username = normalizeUsername(form.get('username'));
    if (form.get('terms') !== TERMS_VERSION) throw new ProfileServiceError(notices.terms, 400, 'terms');
    await enforceRateLimit({ scope: 'google-signup:user', identity: user.id, limit: 10, windowSeconds: 600 });
    const { error } = await getSupabaseAdmin().rpc('complete_google_signup', {
      p_user_id: user.id, p_username: username, p_terms_version: TERMS_VERSION,
    });
    if (error?.code === '23505') throw new ProfileServiceError(notices.taken, 409, 'taken');
    if (error) throw error;
  } catch (error) {
    message = error instanceof ProfileServiceError ? (error.code === 'INVALID_USERNAME' ? 'username' : error.code) : error instanceof RateLimitError ? 'limited' : 'failed';
  }
  if (message) redirect(`/register/google?${new URLSearchParams({ next: destination, erro: message })}`);
  revalidatePath('/', 'layout');
  redirect(destination);
}

async function cancel() {
  'use server';
  const session = await createSupabaseServerClient();
  await session.auth.signOut({ scope: 'local' });
  redirect('/login');
}

export default async function GoogleRegistration({ searchParams }: { searchParams: Promise<{ next?: string; erro?: string }> }) {
  const { next, erro } = await searchParams;
  const destination = safeInternalPath(next);
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (user.app_metadata.provider !== 'google' || await getUsername(user.id)) redirect(destination);
  return <section className="mx-auto max-w-md space-y-5">
    <h1 className="text-2xl font-semibold">Concluir cadastro com o Google</h1>
    <p>Seu nome público aparece nas figurinhas que você envia.</p>
    <form action={finish.bind(null, destination)} className="space-y-4">
      <Label htmlFor="google-username">Nome público</Label>
      <p id="username-format" className="text-sm text-muted-foreground">Use de 3 a 20 caracteres: letras minúsculas, números ou _, sem espaços.</p>
      <Input aria-describedby="username-format" id="google-username" name="username" autoComplete="username" pattern="[a-z0-9_]{3,20}" maxLength={20} required />
      <label className="block"><input type="checkbox" name="terms" value={TERMS_VERSION} required /> Li e aceito os <Link className="underline" href="/terms" target="_blank">termos de uso</Link> e a <Link className="underline" href="/privacy" target="_blank">política de privacidade</Link>.</label>
      {erro && <p role="alert" className="text-destructive">{Object.hasOwn(notices, erro) ? notices[erro] : notices.failed}</p>}
      <Button type="submit">Concluir cadastro</Button>
    </form>
    <form action={cancel}><Button variant="ghost" type="submit">Sair sem concluir</Button></form>
  </section>;
}
