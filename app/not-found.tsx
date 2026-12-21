import Link from 'next/link';
import { ArrowLeft, FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return <section className="mx-auto grid min-h-[55vh] max-w-2xl place-items-center text-center"><div className="space-y-5"><span className="mx-auto flex size-14 items-center justify-center rounded-full border border-border bg-card text-primary"><FileQuestion className="size-6" /></span><p className="lab-kicker">Erro 404</p><h1 className="lab-display">Esta página não entrou no acervo.</h1><p className="mx-auto max-w-md leading-relaxed text-muted-foreground">Confira o endereço ou volte para a galeria.</p><Button asChild size="lg"><Link href="/"><ArrowLeft data-icon="inline-start" />Voltar para a galeria</Link></Button></div></section>;
}
