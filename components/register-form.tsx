'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, LoaderCircle, RefreshCw, TriangleAlert, UserPlus } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { GoogleAuthButton } from '@/components/google-auth-button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TurnstileField, turnstileConfigured } from '@/components/turnstile-field';
import { apiRequest } from '@/lib/client/api';

function countdownLabel(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = String(seconds % 60).padStart(2, '0');
  return `${minutes}:${remainder}`;
}

export function RegisterForm() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaKey, setCaptchaKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [resending, setResending] = useState(false);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [resendMessage, setResendMessage] = useState('');
  const [resendError, setResendError] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sent || cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [sent, cooldown]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (password !== confirmation) return setError('As senhas não coincidem.');
    if (!accepted) return setError('Leia e aceite os termos e a política de privacidade.');
    if (!captchaToken) return setError('Conclua a verificação anti-bot.');

    setSending(true);
    try {
      await apiRequest<{ ok: true }>('/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password, captchaToken, acceptedTerms: accepted }),
      });
      setSent(true);
      setCaptchaToken('');
      setCaptchaKey((current) => current + 1);
      setCooldown(60);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível criar a conta.');
      setCaptchaToken('');
      setCaptchaKey((current) => current + 1);
    } finally {
      setSending(false);
    }
  }

  async function resendConfirmation() {
    if (cooldown > 0 || !captchaToken) return;
    setResending(true);
    setResendError('');
    setResendMessage('');
    try {
      const result = await apiRequest<{ ok: true; cooldownSeconds: number }>('/auth/resend-confirmation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, captchaToken }),
      });
      setCooldown(result.cooldownSeconds);
      setResendMessage('Se a conta ainda aguarda confirmação, um novo e-mail será enviado.');
    } catch (failure) {
      setResendError(failure instanceof Error ? failure.message : 'Não foi possível reenviar o e-mail.');
    } finally {
      setCaptchaToken('');
      setCaptchaKey((current) => current + 1);
      setResending(false);
    }
  }

  return (
    <Card className="w-full max-w-lg">
      <CardHeader className="items-center text-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><UserPlus className="size-6" /></span>
        <CardTitle className="text-2xl">Criar conta</CardTitle>
        <CardDescription>Use sua conta do Google ou crie uma conta com e-mail e senha.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {!sent && <GoogleAuthButton nextPath="/profile" disabled={sending} onStart={() => { setSending(true); setError(''); }} onError={message => { setSending(false); setError(message); }} />}
        {!sent ? (
          <form className="space-y-5" onSubmit={submit}>
            <div className="space-y-2"><Label htmlFor="register-username">Nome de usuário</Label><Input id="register-username" type="text" minLength={3} maxLength={20} pattern="[a-z0-9_]{3,20}" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" required value={username} disabled={sending} onChange={(event) => setUsername(event.target.value.toLowerCase())} /><p className="text-xs text-muted-foreground">De 3 a 20 letras minúsculas, números ou _.</p></div>
            <div className="space-y-2"><Label htmlFor="register-email">E-mail</Label><Input id="register-email" type="email" autoComplete="email" required value={email} disabled={sending} onChange={(event) => setEmail(event.target.value)} /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="register-password">Senha</Label><Input id="register-password" type="password" minLength={12} maxLength={72} autoComplete="new-password" required value={password} disabled={sending} onChange={(event) => setPassword(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="register-confirmation">Confirmar senha</Label><Input id="register-confirmation" type="password" minLength={12} maxLength={72} autoComplete="new-password" required value={confirmation} disabled={sending} onChange={(event) => setConfirmation(event.target.value)} /></div>
            </div>
            <p className="text-xs text-muted-foreground">Use de 12 a 72 caracteres. O Supabase também aplica os requisitos definidos no projeto.</p>
            <div className="flex items-start gap-3"><Checkbox id="register-terms" checked={accepted} disabled={sending} onCheckedChange={(value) => setAccepted(value === true)} /><Label className="text-sm leading-5 font-normal" htmlFor="register-terms">Li e aceito os <Link className="text-primary underline-offset-4 hover:underline" href="/terms" target="_blank">termos de uso</Link> e a <Link className="text-primary underline-offset-4 hover:underline" href="/privacy" target="_blank">política de privacidade</Link>.</Label></div>
            {turnstileConfigured ? <TurnstileField key={captchaKey} action="register" onTokenChange={setCaptchaToken} /> : <Alert variant="destructive"><TriangleAlert /><AlertTitle>Cadastro indisponível</AlertTitle><AlertDescription>A proteção anti-bot ainda não foi configurada.</AlertDescription></Alert>}
            {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>A conta não foi criada</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
            <Button className="w-full" type="submit" size="lg" disabled={sending || !accepted || !captchaToken || !turnstileConfigured}>
              {sending ? <><LoaderCircle className="animate-spin" />Criando conta…</> : <><UserPlus data-icon="inline-start" />Criar conta</>}
            </Button>
          </form>
        ) : (
          <div className="space-y-5">
            <Alert><CheckCircle2 className="text-primary" /><AlertTitle>Confirme seu e-mail</AlertTitle><AlertDescription>Se o endereço puder ser cadastrado, você receberá uma mensagem com o link de confirmação.</AlertDescription></Alert>
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">O e-mail não chegou? Aguarde o contador e faça outra verificação anti-bot antes de reenviar.</p>
              <TurnstileField key={captchaKey} action="resend" onTokenChange={setCaptchaToken} />
              {resendMessage && <Alert><CheckCircle2 className="text-primary" /><AlertTitle>Solicitação recebida</AlertTitle><AlertDescription>{resendMessage}</AlertDescription></Alert>}
              {resendError && <Alert variant="destructive"><TriangleAlert /><AlertTitle>O e-mail não foi reenviado</AlertTitle><AlertDescription>{resendError}</AlertDescription></Alert>}
              <Button className="w-full" type="button" variant="outline" disabled={resending || cooldown > 0 || !captchaToken} onClick={() => void resendConfirmation()}>
                {resending ? <><LoaderCircle className="animate-spin" />Reenviando…</> : cooldown > 0 ? <><RefreshCw />Reenviar em {countdownLabel(cooldown)}</> : <><RefreshCw />Reenviar confirmação</>}
              </Button>
            </div>
          </div>
        )}
        <Button asChild className="w-full" variant="ghost"><Link href="/login">Já tenho uma conta</Link></Button>
      </CardContent>
    </Card>
  );
}
