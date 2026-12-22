import type { Metadata } from 'next';
import { CircleDollarSign, FileWarning, Flag, MessageCircleOff, ShieldCheck, UserRound } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { PageHeading } from '@/components/page-heading';
import { TERMS_VERSION } from '@/lib/terms';

export const metadata: Metadata = { title: 'Termos de uso' };

const rules = [
  { icon: UserRound, title: 'Conta', text: 'Proteja sua senha e não use a conta para automatizar envios ou contornar limites.' },
  { icon: ShieldCheck, title: 'Moderação', text: 'Administradores podem aprovar, rejeitar ou excluir conteúdo que viole estas regras.' },
  { icon: CircleDollarSign, title: 'Uso gratuito', text: 'O aplicativo não processa pagamentos nem vende conteúdo.' },
  { icon: MessageCircleOff, title: 'Sem publicação direta', text: 'O aplicativo não cria pacotes nem envia figurinhas ao WhatsApp.' },
  { icon: Flag, title: 'Análise e denúncias', text: 'Envios passam por análise NSFW. Usuários autenticados podem denunciar conteúdo publicado, e a curadoria decide a ação.' },
];

export default function TermsPage() {
  return <section className="mx-auto max-w-4xl space-y-8"><PageHeading eyebrow={`Termos · versão ${TERMS_VERSION}`} title="Regras de publicação" description="Crie uma conta e publique no hub dentro destas regras." /><div className="border-y border-border py-5"><div className="flex gap-3"><FileWarning className="mt-0.5 size-5 shrink-0 text-primary" /><div><h2 className="font-heading font-semibold">Conteúdo compartilhado</h2><p className="mt-1 leading-relaxed text-muted-foreground">Publique somente imagem e áudio que você possui ou tem autorização para compartilhar.</p></div></div></div><dl className="grid gap-px border border-border bg-border sm:grid-cols-2">{rules.map(({ icon: Icon, title, text }) => <div key={title} className="bg-card p-5"><dt className="flex items-center gap-2 font-heading font-semibold"><Icon className="size-4 text-primary" />{title}</dt><dd className="mt-2 leading-relaxed text-muted-foreground">{text}</dd></div>)}</dl><Alert variant="destructive"><FileWarning /><AlertTitle>Conteúdo proibido</AlertTitle><AlertDescription>Não publique conteúdo ilegal, abusivo, enganoso ou que exponha dados pessoais de terceiros sem autorização.</AlertDescription></Alert></section>;
}
