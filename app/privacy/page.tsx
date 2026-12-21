import type { Metadata } from 'next';
import { ChartNoAxesCombined, Cookie, Database, ScanEye, ShieldCheck, Trash2, WandSparkles } from 'lucide-react';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Privacidade' };

const topics = [
  {
    icon: Cookie,
    title: 'Autenticação',
    text: 'O Supabase Auth mantém a sessão em cookies. O e-mail identifica a conta; a galeria exibe o nome público. A versão aceita dos termos fica vinculada ao usuário.',
  },
  {
    icon: Database,
    title: 'Armazenamento no Supabase',
    text: 'Os metadados e o identificador da conta ficam no PostgreSQL. WebP e Opus ficam em buckets privados; o aplicativo cria links temporários para exibi-los. Eventos de criação e edição expiram após 24 horas.',
  },
  {
    icon: WandSparkles,
    title: 'Conversão dos arquivos',
    text: 'A imagem e o áudio de origem são processados durante o envio. Somente os arquivos WebP e Opus resultantes são armazenados.',
  },
  {
    icon: ScanEye,
    title: 'Análise NSFW',
    text: 'Cloudflare Workers AI recebe os bytes WebP da imagem final para avaliar nudez ou conteúdo sexual. E-mail, username, áudio e URLs privadas não são enviados. O modelo declara retenção zero; animações seguem para revisão manual.',
  },
  {
    icon: ShieldCheck,
    title: 'Proteção contra abuso',
    text: 'Cloudflare Turnstile verifica cadastro, login e recuperação de senha para reduzir ações automatizadas.',
  },
  {
    icon: ChartNoAxesCombined,
    title: 'Métricas de acesso',
    text: 'Vercel Web Analytics registra acessos e uso agregado sem cookies de terceiros. O aplicativo não envia e-mail, username ou arquivos como eventos personalizados.',
  },
  {
    icon: Trash2,
    title: 'Exclusão dos dados',
    text: 'A pessoa autenticada pode apagar os próprios envios. Administradores podem moderar e excluir qualquer publicação.',
  },
];

export default function PrivacyPage() {
  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2"><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Privacidade</h1><p className="text-muted-foreground">Como o hub autentica usuários e armazena os arquivos.</p></div>
      <div className="grid gap-4">{topics.map(({ icon: Icon, title, text }) => <Card key={title}><CardHeader className="grid grid-cols-[auto_1fr] items-center gap-x-3"><span className="row-span-2 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-5" /></span><CardTitle>{title}</CardTitle><CardDescription>{text}</CardDescription></CardHeader></Card>)}</div>
    </section>
  );
}
