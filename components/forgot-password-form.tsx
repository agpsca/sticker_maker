'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, LoaderCircle, Mail, Send, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TurnstileField, turnstileConfigured } from '@/components/turnstile-field';
import { apiRequest } from '@/lib/client/api';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaKey, setCaptchaKey] = useState(0);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (turnstileConfigured && !captchaToken) {
      setError('Conclua a verificação anti-bot.');
      return;
    }
    setSending(true);
    setError('');
    try {
      await apiRequest<{ ok: true }>('/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, captchaToken }),
      });
      setSent(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível enviar o e-mail.');
      setCaptchaToken('');
      setCaptchaKey((current) => current + 1);
    } finally {
      setSending(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="items-center text-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><Mail className="size-6" /></span>
        <CardTitle className="text-2xl">Recuperar senha</CardTitle>
        <CardDescription>Digite o e-mail da conta. Se ele estiver cadastrado, você receberá um link para escolher outra senha.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {!sent ? (
          <form className="space-y-5" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="recovery-email">E-mail</Label>
              <Input id="recovery-email" type="email" autoComplete="email" required value={email} disabled={sending} onChange={(event) => setEmail(event.target.value)} />
            </div>
            <TurnstileField key={captchaKey} action="recovery" onTokenChange={setCaptchaToken} />
            {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>O e-mail não foi enviado</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
            <Button className="w-full" type="submit" size="lg" disabled={sending || (turnstileConfigured && !captchaToken)}>
              {sending ? <><LoaderCircle className="animate-spin" />Enviando…</> : <><Send data-icon="inline-start" />Enviar link</>}
            </Button>
          </form>
        ) : (
          <Alert><CheckCircle2 className="text-primary" /><AlertTitle>Confira seu e-mail</AlertTitle><AlertDescription>Se o endereço estiver cadastrado, o link chegará em alguns minutos.</AlertDescription></Alert>
        )}
        <Button asChild className="w-full" variant="ghost"><Link href="/login"><ArrowLeft data-icon="inline-start" />Voltar para o login</Link></Button>
      </CardContent>
    </Card>
  );
}
