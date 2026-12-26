import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Como enviar pelo WhatsApp' };

export default function SharingGuide() {
  return <div className="mx-auto max-w-2xl space-y-8">
    <PageHeading title="Como enviar pelo WhatsApp" description="O WhatsApp recebe a figurinha como um vídeo MP4 para manter o som." />
    <ol className="list-decimal space-y-5 pl-6 marker:font-bold marker:text-primary">
      <li className="pl-2">Na galeria, toque no botão de expandir no canto superior direito da figurinha. Para escutar sem abrir, toque na imagem.</li>
      <li className="pl-2">Toque em <strong>Compartilhar com som</strong> e aguarde o vídeo ficar pronto.</li>
      <li className="pl-2">Se a lista de aplicativos abrir, escolha <strong>WhatsApp</strong>. Selecione a conversa e toque em <strong>Enviar</strong>.</li>
    </ol>
    <section className="space-y-2 border-l-2 border-primary pl-4">
      <h2 className="text-lg font-semibold">Se o navegador baixar o vídeo</h2>
      <p>Abra a conversa no WhatsApp e toque em anexar. Escolha o MP4 na pasta de downloads e envie.</p>
    </section>
    <Button asChild><Link href="/">Abrir a galeria</Link></Button>
  </div>;
}
