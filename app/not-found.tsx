import Link from 'next/link';
import { ArrowLeft, FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function NotFound() {
  return (
    <Card className="mx-auto max-w-lg text-center">
      <CardHeader className="items-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-muted"><FileQuestion className="size-6" /></span>
        <CardTitle className="text-2xl">Página não encontrada</CardTitle>
        <CardDescription>O endereço acessado não existe neste hub.</CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild><Link href="/"><ArrowLeft data-icon="inline-start" />Voltar para a galeria</Link></Button>
      </CardContent>
    </Card>
  );
}
