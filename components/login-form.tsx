'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, LoaderCircle, LogIn, TriangleAlert } from 'lucide-react';
import { apiRequest } from '@/lib/client/api';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function LoginForm({ nextPath, notice }: { nextPath: string; notice?: string }) {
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
      await apiRequest<{ ok: true }>('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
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
          {notice && <Alert><AlertTitle>{notice}</AlertTitle></Alert>}
          {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Falha no login</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
          <div className="flex justify-end"><Link className="text-sm text-primary underline-offset-4 hover:underline" href="/forgot-password">Esqueci minha senha</Link></div>
          <Button className="w-full" type="submit" size="lg" disabled={loading}>
            {loading ? <><LoaderCircle className="animate-spin" />Entrando…</> : <><LogIn data-icon="inline-start" />Entrar</>}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
