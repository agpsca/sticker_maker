'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, KeyRound, LoaderCircle, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiRequest } from '@/lib/client/api';

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (password !== confirmation) {
      setError('As senhas não coincidem.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest<{ ok: true }>('/auth/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      setSaved(true);
      window.setTimeout(() => router.replace('/login?recovery=complete'), 1000);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível alterar a senha.');
      setSaving(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="items-center text-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><KeyRound className="size-6" /></span>
        <CardTitle className="text-2xl">Escolher nova senha</CardTitle>
        <CardDescription>Use de 12 a 72 caracteres. Depois da alteração, entre novamente na sua conta.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-5" onSubmit={submit}>
          <div className="space-y-2"><Label htmlFor="new-password">Nova senha</Label><Input id="new-password" type="password" minLength={12} maxLength={72} autoComplete="new-password" required value={password} disabled={saving || saved} onChange={(event) => setPassword(event.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="confirm-password">Confirmar senha</Label><Input id="confirm-password" type="password" minLength={12} maxLength={72} autoComplete="new-password" required value={confirmation} disabled={saving || saved} onChange={(event) => setConfirmation(event.target.value)} /></div>
          {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>A senha não foi alterada</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
          {saved && <Alert><CheckCircle2 className="text-primary" /><AlertTitle>Senha alterada</AlertTitle><AlertDescription>Redirecionando para o login…</AlertDescription></Alert>}
          <Button className="w-full" type="submit" size="lg" disabled={saving || saved}>
            {saving ? <><LoaderCircle className="animate-spin" />Salvando…</> : 'Salvar nova senha'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
