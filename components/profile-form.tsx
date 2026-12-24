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

  const [confirmation, setConfirmation] = useState('');
  const [deletionError, setDeletionError] = useState('');

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmation !== 'EXCLUIR' || saving) return;
    setSaving(true);
    setDeletionError('');
    try {
      await apiRequest('/profile', { method: 'DELETE', headers: { 'X-Confirm-Deletion': confirmation } });
      window.location.replace('/');
    } catch (failure) {
      setDeletionError(failure instanceof Error ? failure.message : 'Não foi possível excluir a conta.');
      setSaving(false);
    }
  }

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
        await apiRequest<{ ok: true }>('/profile/email', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: normalizedEmail }),
        });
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
        <form className="mt-8 space-y-3 border-t pt-5" onSubmit={deleteAccount}>
          <h2 className="font-semibold">Excluir minha conta</h2>
          <p className="text-sm text-muted-foreground">Você não poderá recuperar a conta. As figurinhas aprovadas ficam na galeria sem o seu nome. O site exclui os outros envios e apaga os arquivos de imagem e áudio.</p>
          <Label htmlFor="confirm-delete">Digite EXCLUIR para confirmar</Label>
          <Input id="confirm-delete" autoComplete="off" value={confirmation} disabled={saving} onChange={event => setConfirmation(event.target.value)} />
          {deletionError && <p role="alert" className="text-sm text-destructive">{deletionError}</p>}
          <Button type="submit" variant="destructive" disabled={saving || confirmation !== 'EXCLUIR'}>Excluir minha conta</Button>
        </form>
      </CardContent>
    </Card>
  );
}
