import type { Metadata } from 'next';
import { Cookie, Database, Trash2 } from 'lucide-react';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Privacidade' };

const topics = [
  {
    icon: Cookie,
    title: 'Identificação anônima',
    text: 'Não há login. Um UUID fica em cookie HttpOnly e o banco recebe somente um hash usado para reconhecer os envios deste navegador.',
  },
  {
    icon: Database,
    title: 'Armazenamento no Supabase',
    text: 'Os metadados ficam no PostgreSQL. As figurinhas WebP e os sons Opus ficam em buckets separados no Supabase Storage.',
  },
  {
    icon: Trash2,
    title: 'Exclusão dos dados',
    text: 'O mesmo navegador pode apagar seus envios pela galeria. A exclusão remove o registro, a imagem e o som associados.',
  },
];

export default function PrivacyPage() {
  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2"><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Privacidade</h1><p className="text-muted-foreground">Como o hub identifica o navegador e armazena os arquivos.</p></div>
      <div className="grid gap-4">
        {topics.map(({ icon: Icon, title, text }) => (
          <Card key={title}><CardHeader className="grid grid-cols-[auto_1fr] items-center gap-x-3"><span className="row-span-2 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-5" /></span><CardTitle>{title}</CardTitle><CardDescription>{text}</CardDescription></CardHeader></Card>
        ))}
      </div>
    </section>
  );
}
