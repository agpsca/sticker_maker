import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacidade' };

export default function PrivacyPage() {
  return (
    <article className="texto painel">
      <h1>Privacidade</h1>
      <p>Não há login. Um identificador anônimo fica em um cookie HttpOnly somente para permitir que este navegador apague as próprias figurinhas.</p>
      <p>Os arquivos ficam em <code>data/uploads</code> e os metadados em <code>data/db.json</code>. O aplicativo não envia esses dados a serviços externos.</p>
      <p>Para apagar todos os dados, pare o servidor e execute <code>npm run cleanup -- --data</code>. O script pede confirmação antes de remover os arquivos.</p>
    </article>
  );
}
