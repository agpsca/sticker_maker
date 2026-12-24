'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, LoaderCircle, LogIn, TriangleAlert, UserPlus } from 'lucide-react';
import { GoogleAuthButton } from '@/components/google-auth-button';
import { apiRequest } from '@/lib/client/api';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TurnstileField, turnstileConfigured } from '@/components/turnstile-field';

export function LoginForm({ nextPath, notice }: { nextPath: string; notice?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaKey, setCaptchaKey] = useState(0);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (turnstileConfigured && !captchaToken) {
      setError('Conclua a verificação anti-bot.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await apiRequest<{ ok: true }>('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, captchaToken }),
      });
      router.replace(nextPath);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível entrar.');
      setCaptchaToken('');
      setCaptchaKey((current) => current + 1);
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="items-center text-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><KeyRound className="size-6" /></span>
        <CardTitle className="text-2xl">Entrar</CardTitle>
        <CardDescription>Use sua conta do Google ou entre com e-mail e senha.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <GoogleAuthButton nextPath={nextPath} disabled={loading} onStart={() => { setLoading(true); setError(''); }} onError={message => { setLoading(false); setError(message); }} />
        <form className="space-y-5" onSubmit={submit}>
          <div className="space-y-2"><Label htmlFor="email">E-mail</Label><Input id="email" type="email" autoComplete="email" required value={email} disabled={loading} onChange={(event) => setEmail(event.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="password">Senha</Label><Input id="password" type="password" autoComplete="current-password" required value={password} disabled={loading} onChange={(event) => setPassword(event.target.value)} /></div>
          {notice && <Alert><AlertTitle>{notice}</AlertTitle></Alert>}
          <TurnstileField key={captchaKey} action="login" onTokenChange={setCaptchaToken} />
          {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Falha no login</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
          <div className="flex justify-end"><Link className="text-sm text-primary underline-offset-4 hover:underline" href="/forgot-password">Esqueci minha senha</Link></div>
          <Button className="w-full" type="submit" size="lg" disabled={loading || (turnstileConfigured && !captchaToken)}>
            {loading ? <><LoaderCircle className="animate-spin" />Entrando…</> : <><LogIn data-icon="inline-start" />Entrar</>}
          </Button>
          <Button asChild className="w-full" variant="ghost"><Link href="/register"><UserPlus data-icon="inline-start" />Criar conta</Link></Button>
        </form>
      </CardContent>
    </Card>
  );
}
