import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Termos de uso local' };

export default function TermsPage() {
  return (
    <article className="texto painel">
      <h1>Termos de uso local</h1>
      <p>O hub é gratuito. Envie somente conteúdo que você pode compartilhar.</p>
      <p>Esta versão local armazena e exibe os arquivos. Ela ainda não converte a mídia para o formato de sticker, não cria pacotes do WhatsApp e não processa pagamentos.</p>
      <p>Quem executar o servidor é responsável por controlar o acesso e remover conteúdo indevido.</p>
    </article>
  );
}
