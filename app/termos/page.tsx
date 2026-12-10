import type { Metadata } from 'next';
import { CircleDollarSign, FileWarning, MessageCircleOff } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Termos de uso local' };

export default function TermsPage() {
  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Termos de uso local</h1>
        <p className="text-muted-foreground">Regras simples para usar este hub no seu computador ou na sua rede.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileWarning className="size-5 text-primary" />Conteúdo compartilhado</CardTitle>
          <CardDescription>Envie somente conteúdo que você possui ou pode compartilhar.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Alert><CircleDollarSign /><AlertTitle>Uso gratuito</AlertTitle><AlertDescription>Não há pagamentos, assinaturas ou venda de conteúdo.</AlertDescription></Alert>
          <Alert><MessageCircleOff /><AlertTitle>Sem integração</AlertTitle><AlertDescription>O app ainda não cria pacotes nem publica no WhatsApp.</AlertDescription></Alert>
        </CardContent>
      </Card>
      <Alert variant="destructive">
        <FileWarning />
        <AlertTitle>Responsabilidade local</AlertTitle>
        <AlertDescription>Quem executar o servidor deve controlar o acesso e remover conteúdo indevido.</AlertDescription>
      </Alert>
    </section>
  );
}
