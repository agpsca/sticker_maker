# Hub de Figurinhas

Hub local, gratuito e sem login para acessar e publicar figurinhas da comunidade.

## Executar

Requer Node.js 20 ou mais recente.

```bash
cd /home/agpsca/projects/sticker_maker
npm start
```

Abra: <http://127.0.0.1:4173/figurinhas/>

Para permitir acesso de outros aparelhos na mesma rede:

```bash
HOST=0.0.0.0 npm start
```

Depois, abra `http://IP-DO-COMPUTADOR:4173/figurinhas/`. Não exponha essa versão diretamente à internet sem adicionar moderação e rate limiting.

Não existe conta, senha, votação ou pagamento.

## O que funciona

- galeria pública de figurinhas;
- busca por título ou autor;
- upload gratuito de JPG, PNG, WebP, MP4, WebM ou MOV, até 60 MB;
- prévia e captura da capa;
- reprodução do arquivo original;
- crédito opcional com nome ou `@` do autor;
- exclusão do próprio upload no mesmo navegador;
- persistência dos metadados em `data/db.json`;
- cancelamento de operações antigas ao trocar de página.

## Identificação anônima

Não há login. O servidor cria um cookie `HttpOnly` chamado `fig_visitor`, com um identificador aleatório. Ele é usado somente para reconhecer os uploads feitos pelo mesmo navegador e liberar o botão de exclusão.

Se o cookie for apagado, o navegador deixa de ser reconhecido como dono dos uploads anteriores.

## Source das figurinhas

O source é um arquivo escolhido no computador ou celular:

- upload: `POST /figurinhas/api/upload`;
- arquivo original: `data/uploads/`;
- metadados: `data/db.json`;
- acesso no navegador: `/figurinhas/media/<arquivo>`.

No código original, links de TikTok, Instagram ou YouTube eram processados por `/figurinhas/api/baixar`, e os resultados eram servidos em `/figurinhas/arq/{id}.capa.webp`, `/figurinhas/arq/{id}.webp` e `/figurinhas/arq/{id}.ogg`.

## Limites desta versão

O backend original não foi fornecido. Esta versão local não:

- baixa vídeos de redes sociais;
- corta ou converte mídia para WebP/Ogg;
- gera um pacote real de figurinha do WhatsApp;
- publica em canal do WhatsApp;
- conecta com serviços de pagamento ou autenticação.

Ela funciona como hub e armazenamento local de arquivos. Para publicar o servidor na internet, ainda será necessário adicionar moderação, rate limiting, armazenamento externo e uma política de remoção de conteúdo.

## Segurança aplicada

- não existe endpoint de login ou votação;
- valores vindos da API entram no DOM como texto;
- uploads e JSON têm limite de tamanho;
- nome, MIME e assinatura binária são verificados;
- uploads abandonados são removidos depois de uma hora;
- somente o navegador anônimo que enviou uma figurinha pode apagá-la;
- banco inválido interrompe a inicialização sem sobrescrever os dados;
- requisições mutáveis conferem a origem;
- o banco é gravado por arquivo temporário e renomeação;
- o servidor envia Content Security Policy e outros cabeçalhos de segurança.

O servidor escuta somente em `127.0.0.1` e é destinado ao desenvolvimento local.

## Testes

```bash
npm test
```

## Limpar os dados

Pare o servidor e apague `data/db.json` e os arquivos dentro de `data/uploads/`, preservando `.gitkeep`. No próximo início, um banco vazio será criado.
