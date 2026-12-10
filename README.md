# Sticker Maker

Hub local, gratuito e sem login para publicar e visualizar imagens e vídeos que podem ser usados como figurinhas. O projeto usa Next.js, React, App Router, TypeScript, Tailwind CSS e componentes shadcn/ui.

## Requisitos

- Node.js 20.9 ou mais recente;
- pnpm;
- Linux ou macOS para executar os scripts Shell fornecidos.

## Instalação

```bash
cd /home/agpsca/projects/sticker_maker
./scripts/install.sh
```

O script `scripts/install.sh`:

1. confere as versões de Node.js e pnpm;
2. cria `data/uploads/` quando necessário;
3. cria um `data/db.json` vazio sem sobrescrever um banco existente;
4. instala as dependências com `pnpm install`;
5. mostra o comando e o endereço para iniciar o projeto.

O mesmo script pode ser executado com:

```bash
pnpm run setup
```

## Executar

Ambiente de desenvolvimento, acessível somente neste computador:

```bash
pnpm run dev
```

Abra <http://127.0.0.1:4173/figurinhas/>.

Para permitir acesso de outros aparelhos na mesma rede local:

```bash
pnpm run dev:network
```

Depois, abra `http://IP-DO-COMPUTADOR:4173/figurinhas/`. Não exponha essa versão diretamente à internet sem adicionar moderação, rate limiting e armazenamento apropriado.

Produção local:

```bash
pnpm run build
pnpm start
```

Use `pnpm run start:network` somente quando o build precisar ficar acessível na rede local.

## Scripts pnpm

| Comando | Função |
| --- | --- |
| `pnpm run setup` | Executa `scripts/install.sh` e prepara o projeto sem apagar dados. |
| `pnpm run dev` | Inicia o Next.js em desenvolvimento em `127.0.0.1:4173`. |
| `pnpm run dev:network` | Inicia o desenvolvimento em `0.0.0.0:4173` para a rede local. |
| `pnpm run build` | Cria o build de produção do Next.js. |
| `pnpm start` | Executa o build em `127.0.0.1:4173`. |
| `pnpm run start:network` | Executa o build em `0.0.0.0:4173`. |
| `pnpm run lint` | Verifica os arquivos com ESLint e as regras do Next.js. |
| `pnpm run typecheck` | Valida os tipos TypeScript sem gerar arquivos. |
| `pnpm test` | Executa os testes TypeScript com `tsx` e `node:test`. |
| `pnpm run check` | Executa lint, tipos, testes e build, nesta ordem. |
| `pnpm run cleanup` | Remove somente caches e artefatos gerados. Preserva dependências e dados. |

## Limpeza

Limpeza segura de `.next/`, `out/`, `coverage/` e arquivos `*.tsbuildinfo`:

```bash
./scripts/cleanup.sh
# ou
pnpm run cleanup
```

Para apagar todas as figurinhas, uploads e metadados locais:

```bash
./scripts/cleanup.sh --data
```

A opção `--data` pede confirmação. Em automação sem terminal interativo, a confirmação precisa ser explícita:

```bash
./scripts/cleanup.sh --data --yes
```

Essa operação não pode ser desfeita fora de um backup. O script preserva `data/uploads/.gitkeep` e recria um banco vazio válido.

## Estrutura do projeto

| Caminho | O que contém |
| --- | --- |
| `app/` | Rotas, páginas, layout, estilos globais e endpoints do App Router. |
| `app/api/figurinhas/route.ts` | Lista e cria figurinhas. |
| `app/api/figurinhas/[id]/route.ts` | Exclui uma figurinha pertencente ao navegador atual. |
| `app/api/upload/route.ts` | Recebe e valida imagens ou vídeos de até 60 MB. |
| `app/media/[fileName]/route.ts` | Entrega mídia autorizada e aceita requisições HTTP Range para vídeos. |
| `components/` | Componentes React da galeria, formulário de criação e navegação. |
| `components/ui/` | Componentes shadcn/ui instalados como código-fonte TypeScript. |
| `components.json` | Configuração do shadcn/ui com o preset Radix Nova. |
| `lib/client/` | Cliente HTTP usado no navegador. |
| `lib/server/` | Banco JSON, regras de negócio, validação de mídia e utilitários HTTP do servidor. |
| `lib/constants.ts` | Caminho-base, limites e tipos de mídia compartilhados. |
| `lib/types.ts` | Contratos TypeScript compartilhados entre cliente e servidor. |
| `data/db.json` | Metadados locais. O arquivo não entra no Git. |
| `data/uploads/` | Arquivos enviados e capas geradas. Os uploads não entram no Git. |
| `scripts/install.sh` | Instala dependências e prepara os diretórios de dados. |
| `scripts/cleanup.sh` | Remove artefatos; com `--data`, redefine também os dados locais. |
| `test/` | Testes unitários TypeScript. |
| `pnpm-lock.yaml` | Versões exatas das dependências instaladas pelo pnpm. |
| `pnpm-workspace.yaml` | Permissões de build de dependências e políticas do pnpm. |
| `postcss.config.mjs` | Integra Tailwind CSS ao processamento de estilos. |
| `next.config.ts` | Configura `/figurinhas` como caminho-base e aplica cabeçalhos de segurança. |
| `tsconfig.json` | Ativa checagem TypeScript estrita e os tipos do Next.js. |
| `eslint.config.mjs` | Configura ESLint com as regras recomendadas do Next.js. |

## Fluxo dos dados

1. O navegador envia o arquivo para `POST /figurinhas/api/upload`.
2. O servidor confere tamanho, MIME e assinatura binária e grava o arquivo em `data/uploads/`.
3. O navegador envia título, autor, capa e referência do upload para `POST /figurinhas/api/figurinhas`.
4. O servidor registra os metadados em `data/db.json` por arquivo temporário e renomeação atômica.
5. A galeria consulta `GET /figurinhas/api/figurinhas`.
6. A mídia é entregue por `/figurinhas/media/<arquivo>` somente quando o item é público ou pertence ao navegador atual.

## Identificação anônima

Não há conta nem senha. O servidor cria um cookie `HttpOnly` chamado `fig_visitor`, com um UUID aleatório. Esse identificador reconhece os uploads do mesmo navegador e libera a exclusão.

Se o cookie for apagado, o navegador deixa de ser reconhecido como dono dos uploads anteriores.

## O que funciona

- galeria pública de figurinhas;
- busca por título ou autor;
- upload de JPG, PNG, WebP, MP4, WebM ou MOV, até 60 MB;
- prévia e captura de capa no navegador;
- reprodução do arquivo original;
- crédito opcional com nome ou `@` do autor;
- exclusão do próprio upload no mesmo navegador;
- persistência local em JSON;
- remoção de uploads abandonados há mais de uma hora;
- cancelamento de upload e requisições quando a tela é desmontada.

## Segurança aplicada

- valores dinâmicos são renderizados pelo React, sem HTML injetado;
- uploads e JSON têm limite de tamanho;
- MIME e assinatura binária do arquivo são validados;
- somente o navegador proprietário pode excluir o item ou abrir um upload ainda não publicado;
- requisições mutáveis conferem a origem quando o cabeçalho `Origin` está presente;
- o banco é gravado por arquivo temporário e renomeação;
- o Next.js envia CSP, `nosniff`, bloqueio de frames e política de referência;
- o servidor local escuta somente em `127.0.0.1` nos comandos padrão.

## Limites atuais

Esta versão funciona como hub e armazenamento local. Ela ainda não:

- baixa vídeos de redes sociais;
- corta ou converte mídia para WebP animado;
- gera um pacote real de figurinhas do WhatsApp;
- publica em canais do WhatsApp;
- oferece moderação, autenticação, rate limiting ou armazenamento externo.
