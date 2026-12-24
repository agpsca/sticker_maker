import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Como enviar pelo WhatsApp' };

export default function SharingGuide() {
  return <div className="mx-auto max-w-2xl space-y-8">
    <PageHeading eyebrow="Guia da galeria" title="Como enviar pelo WhatsApp" description="A figurinha chega à conversa como um vídeo MP4 com som." />
    <ol className="list-decimal space-y-5 pl-6 marker:font-bold marker:text-primary">
      <li className="pl-2">Na galeria, toque na figurinha que você quer enviar. Se quiser ouvir antes, use o controle de áudio.</li>
      <li className="pl-2">Toque em <strong>Compartilhar com som</strong> e aguarde o vídeo ficar pronto.</li>
      <li className="pl-2">Na lista de aplicativos, escolha <strong>WhatsApp</strong>. Selecione a conversa e toque em <strong>Enviar</strong>.</li>
    </ol>
    <section className="space-y-2 border-l-2 border-primary pl-4">
      <h2 className="text-lg font-semibold">Se o navegador baixar o vídeo</h2>
      <p>Abra a conversa no WhatsApp, toque em anexar e escolha o arquivo MP4 na pasta de downloads.</p>
    </section>
    <Button asChild><Link href="/">Abrir a galeria</Link></Button>
  </div>;
}
