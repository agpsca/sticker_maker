'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, LoaderCircle, Mail, TriangleAlert, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiRequest } from '@/lib/client/api';
import { BASE_PATH } from '@/lib/constants';
import { getSupabaseBrowser } from '@/lib/supabase/client';

interface ProfileFormProps {
  initialEmail: string;
  initialUsername: string;
}

export function ProfileForm({ initialEmail, initialUsername }: ProfileFormProps) {
  const router = useRouter();
  const [username, setUsername] = useState(initialUsername);
  const [savedUsername, setSavedUsername] = useState(initialUsername);
  const [email, setEmail] = useState(initialEmail);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    const normalizedUsername = username.trim().toLowerCase();
    const normalizedEmail = email.trim();
    const usernameChanged = normalizedUsername !== savedUsername;
    const emailChanged = normalizedEmail.toLowerCase() !== initialEmail.toLowerCase();

    try {
      if (usernameChanged) {
        const result = await apiRequest<{ username: string }>('/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: normalizedUsername }),
        });
        setUsername(result.username);
        setSavedUsername(result.username);
      }

      if (emailChanged) {
        const emailRedirectTo = `${window.location.origin}${BASE_PATH}/perfil`;
        const { error: emailError } = await getSupabaseBrowser().auth.updateUser(
          { email: normalizedEmail },
          { emailRedirectTo },
        );
        if (emailError) {
          if (emailError.message.toLowerCase().includes('already registered')) {
            throw new Error('Esse e-mail já está associado a outra conta.');
          }
          throw new Error(emailError.message);
        }
      }

      if (usernameChanged) router.refresh();
      setSuccess(emailChanged
        ? 'Perfil salvo. Confirme a alteração pelos e-mails enviados pelo Supabase antes de usar o novo endereço.'
        : usernameChanged
          ? 'Nome de usuário atualizado.'
          : 'Nenhuma alteração para salvar.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível atualizar o perfil.');
      if (usernameChanged) router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="w-full max-w-xl">
      <CardHeader>
        <CardTitle>Editar perfil</CardTitle>
        <CardDescription>Seu nome aparece nos envios. A alteração de e-mail só termina depois da confirmação exigida pelo Supabase.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-5" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="profile-username">Nome de usuário</Label>
            <div className="relative">
              <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                id="profile-username"
                type="text"
                minLength={3}
                maxLength={20}
                pattern="[a-z0-9_]{3,20}"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                value={username}
                disabled={saving}
                onChange={(event) => setUsername(event.target.value.toLowerCase())}
              />
            </div>
            <p className="text-xs text-muted-foreground">De 3 a 20 letras minúsculas, números ou _. Os envios antigos mantêm o nome original.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="profile-email">E-mail</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                id="profile-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                disabled={saving}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <p className="text-xs text-muted-foreground">O endereço atual continua válido até a confirmação da troca.</p>
          </div>

          {error && <Alert variant="destructive"><TriangleAlert /><AlertTitle>Não foi possível salvar</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
          {success && <Alert><CheckCircle2 className="text-primary" /><AlertTitle>Perfil atualizado</AlertTitle><AlertDescription>{success}</AlertDescription></Alert>}

          <Button className="w-full" type="submit" size="lg" disabled={saving}>
            {saving ? <><LoaderCircle className="animate-spin" />Salvando…</> : 'Salvar alterações'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
