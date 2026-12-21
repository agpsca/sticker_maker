import type { Metadata } from 'next';
import { CircleDollarSign, FileWarning, Flag, MessageCircleOff, ShieldCheck, UserRound } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TERMS_VERSION } from '@/lib/terms';

export const metadata: Metadata = { title: 'Termos de uso' };

export default function TermsPage() {
  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Termos de uso</h1>
        <p className="text-muted-foreground">Regras para criar uma conta e publicar no hub.</p>
        <p className="text-xs text-muted-foreground">Versão {TERMS_VERSION}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileWarning className="size-5 text-primary" />Conteúdo compartilhado</CardTitle>
          <CardDescription>Publique somente imagem e áudio que você possui ou tem autorização para compartilhar.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Alert><UserRound /><AlertTitle>Conta</AlertTitle><AlertDescription>Proteja sua senha e não use a conta para automatizar envios ou contornar limites.</AlertDescription></Alert>
          <Alert><ShieldCheck /><AlertTitle>Moderação</AlertTitle><AlertDescription>Administradores podem aprovar, rejeitar ou excluir conteúdo que viole estas regras.</AlertDescription></Alert>
          <Alert><CircleDollarSign /><AlertTitle>Uso gratuito</AlertTitle><AlertDescription>O aplicativo não processa pagamentos nem vende conteúdo.</AlertDescription></Alert>
          <Alert><MessageCircleOff /><AlertTitle>Sem publicação direta</AlertTitle><AlertDescription>O aplicativo não cria pacotes nem envia figurinhas ao WhatsApp.</AlertDescription></Alert>
          <Alert><Flag /><AlertTitle>Análise e denúncias</AlertTitle><AlertDescription>Envios passam por análise NSFW. Usuários autenticados podem denunciar conteúdo publicado, e a curadoria decide a ação.</AlertDescription></Alert>
        </CardContent>
      </Card>
      <Alert variant="destructive">
        <FileWarning />
        <AlertTitle>Conteúdo proibido</AlertTitle>
        <AlertDescription>Não publique conteúdo ilegal, abusivo, enganoso ou que exponha dados pessoais de terceiros sem autorização.</AlertDescription>
      </Alert>
    </section>
  );
}
