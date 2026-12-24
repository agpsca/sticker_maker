import type { Metadata } from 'next';
import { ChartNoAxesCombined, Cookie, Database, ScanEye, ShieldCheck, Trash2, WandSparkles } from 'lucide-react';
import { PageHeading } from '@/components/page-heading';

export const metadata: Metadata = { title: 'Privacidade' };

const topics = [
  { icon: Cookie, title: 'Autenticação', text: 'O Supabase Auth usa cookies para manter sua sessão. Se você entrar com o Google, ele envia ao Supabase o identificador da conta, o e-mail e os dados básicos do perfil. Usamos o e-mail para identificar sua conta. Na galeria, mostramos seu nome público. Registramos na conta a versão dos termos que você aceitou.' },
  { icon: Database, title: 'Armazenamento no Supabase', text: 'Os metadados e o identificador da conta ficam no PostgreSQL. WebP e Opus ficam em buckets privados; o aplicativo cria links temporários para exibi-los. Eventos de criação e edição expiram após 24 horas.' },
  { icon: WandSparkles, title: 'Conversão dos arquivos', text: 'A imagem e o áudio de origem são processados durante o envio. Somente os arquivos WebP e Opus resultantes são armazenados.' },
  { icon: ScanEye, title: 'Análise NSFW', text: 'Cloudflare Workers AI recebe os bytes WebP da imagem final para avaliar nudez ou conteúdo sexual. E-mail, username, áudio e URLs privadas não são enviados. O modelo declara retenção zero; animações seguem para revisão manual.' },
  { icon: ShieldCheck, title: 'Proteção contra abuso', text: 'Cloudflare Turnstile verifica cadastro, login e recuperação de senha para reduzir ações automatizadas.' },
  { icon: ChartNoAxesCombined, title: 'Métricas de acesso', text: 'Vercel Web Analytics registra acessos e uso agregado sem cookies de terceiros. O aplicativo não envia e-mail, username ou arquivos como eventos personalizados.' },
  { icon: Trash2, title: 'Exclusão dos dados', text: 'Você pode entrar na sua conta para apagar seus envios. Se excluir a conta pelo perfil, as figurinhas aprovadas ficam na galeria sem o seu nome. O site exclui os demais envios junto com a conta. A rotina de limpeza apaga as imagens e os áudios desses envios depois. Administradores podem moderar e excluir qualquer publicação.' },
];

export default function PrivacyPage() {
  return <section className="mx-auto max-w-4xl space-y-8"><PageHeading eyebrow="Informações legais" title="Privacidade" description="Como o hub autentica contas, processa arquivos e trata dados." /><dl className="divide-y divide-border border-y border-border">{topics.map(({ icon: Icon, title, text }, index) => <div key={title} className="grid gap-3 py-5 sm:grid-cols-[3rem_12rem_1fr] sm:gap-5"><div className="flex size-10 items-center justify-center rounded-full bg-secondary text-primary"><Icon className="size-4" /></div><dt className="font-heading font-semibold"><span className="mr-2 text-xs text-primary">0{index + 1}</span>{title}</dt><dd className="leading-relaxed text-muted-foreground">{text}</dd></div>)}</dl></section>;
}
