'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, LoaderCircle, LogIn, TriangleAlert } from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { error: authError } = await getSupabaseBrowser().auth.signInWithPassword({ email, password });
      if (authError) throw new Error(authError.message === 'Invalid login credentials' ? 'E-mail ou senha inválidos.' : authError.message);
      router.replace(nextPath);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível entrar.');
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="items-center text-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><KeyRound className="size-6" /></span>
        <CardTitle className="text-2xl">Entrar</CardTitle>
        <CardDescription>Use uma conta criada pelo administrador. O cadastro público ainda não está disponível.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-5" onSubmit={submit}>
          <div className="space-y-2"><Label htmlFor="email">E-mail</Label><Input id="email" type="email" autoComplete="email" required value={email} disabled={loading} onChange={(event) => setEmail(event.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="password">Senha</Label><Input id="password" type="password" autoComplete="current-password" required value={password} disabled={loading} onChange={(event) => setPassword(event.target.value)} /></div>
          {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Falha no login</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
          <Button className="w-full" type="submit" size="lg" disabled={loading}>
            {loading ? <><LoaderCircle className="animate-spin" />Entrando…</> : <><LogIn data-icon="inline-start" />Entrar</>}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
