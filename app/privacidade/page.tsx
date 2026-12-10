import type { Metadata } from 'next';
import { Cookie, Database, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Privacidade' };

const topics = [
  {
    icon: Cookie,
    title: 'Identificação anônima',
    text: 'Não há login. Um UUID fica em um cookie HttpOnly somente para permitir que este navegador apague as próprias figurinhas.',
  },
  {
    icon: Database,
    title: 'Armazenamento local',
    text: 'Os arquivos ficam em data/uploads e os metadados em data/db.json. O aplicativo não envia esses dados a serviços externos.',
  },
  {
    icon: Trash2,
    title: 'Exclusão dos dados',
    text: 'Pare o servidor e execute ./scripts/cleanup.sh --data. O script pede confirmação antes de remover os arquivos.',
  },
];

export default function PrivacyPage() {
  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Privacidade</h1>
        <p className="text-muted-foreground">Como o Sticker Maker identifica o navegador e armazena os arquivos.</p>
      </div>
      <div className="grid gap-4">
        {topics.map(({ icon: Icon, title, text }) => (
          <Card key={title}>
            <CardHeader className="grid grid-cols-[auto_1fr] items-center gap-x-3">
              <span className="row-span-2 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-5" /></span>
              <CardTitle>{title}</CardTitle>
              <CardDescription>{text}</CardDescription>
            </CardHeader>
            {title === 'Exclusão dos dados' && <CardContent><code className="rounded-md bg-muted px-2 py-1 text-xs">./scripts/cleanup.sh --data</code></CardContent>}
          </Card>
        ))}
      </div>
    </section>
  );
}
