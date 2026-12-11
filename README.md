# Sticker Maker

Hub comunitário, sem login, para publicar figurinhas WebP com som Opus. O projeto usa Next.js, TypeScript, shadcn/ui, PostgreSQL e Storage do Supabase.

## Requisitos

- Node.js 20.9 ou mais recente;
- pnpm;
- um projeto Supabase com a tabela `stickers` e os buckets `sticker-images` e `sticker-sounds`.

## Instalação

```bash
cd /home/agpsca/projects/sticker_maker
./scripts/install.sh
```

O script confere Node.js e pnpm, instala as dependências com lockfile congelado e cria um `.env` seguro quando ele ainda não existe.

## Configuração do Supabase

Preencha `.env` sem enviar seus valores para o Git:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key

SUPABASE_SECRET_KEY=sb_secret_your-key
SUPABASE_IMAGE_BUCKET=sticker-images
SUPABASE_SOUND_BUCKET=sticker-sounds

VISITOR_HASH_SECRET=64-character-random-hex-secret
```

A aplicação usa `SUPABASE_SECRET_KEY` somente no servidor. O valor nunca pode ser exposto em uma variável `NEXT_PUBLIC_*`.

Depois de salvar o `.env`, reinicie o servidor.

## Executar

```bash
pnpm dev
```

Abra <http://127.0.0.1:4173/figurinhas/>.

Para acesso temporário pela rede local:

```bash
pnpm dev:network
```

Não exponha o modo local diretamente à internet sem rate limiting e uma interface de moderação.

## Validação completa

```bash
pnpm check
```

O comando executa ESLint, TypeScript, testes e build de produção.

## Scripts

| Comando | Função |
| --- | --- |
| `pnpm setup` | Executa o instalador local. |
| `pnpm dev` | Inicia em `127.0.0.1:4173`. |
| `pnpm dev:network` | Permite acesso pela rede local. |
| `pnpm build` | Cria o build de produção. |
| `pnpm start` | Executa o build localmente. |
| `pnpm lint` | Executa ESLint. |
| `pnpm typecheck` | Valida os tipos. |
| `pnpm test` | Executa os testes TypeScript. |
| `pnpm check` | Executa todas as validações. |
| `pnpm cleanup` | Remove caches locais sem alterar o Supabase. |

## Formatos aceitos

### Figurinha

- extensão `.webp`;
- formato real WebP;
- exatamente 512 × 512 pixels;
- estática: até 100 KB;
- animada: até 500 KB;
- animação de até 10 segundos;
- cada quadro animado com pelo menos 8 ms.

### Som

- extensão `.opus`;
- codec Opus em contêiner Ogg;
- até 1 MB;
- duração máxima de 10 segundos.

O servidor valida o conteúdo real. Extensão e MIME declarados pelo navegador não são considerados suficientes.

## Fluxo

1. O navegador envia nome, autor, WebP e Opus para `POST /figurinhas/api/figurinhas`.
2. O servidor valida origem, tamanhos, formatos, dimensões, animação, codec e duração.
3. O servidor cria um hash HMAC do cookie anônimo do visitante.
4. O WebP vai para `sticker-images/<uuid>/sticker.webp`.
5. O Opus vai para `sticker-sounds/<uuid>/sound.opus`.
6. Os metadados são inseridos em `public.stickers` com status `pending`.
7. O trigger do banco registra o evento em `public.stickers_logs`.
8. O uploader vê o próprio envio pendente; os demais visitantes veem somente itens `approved`.

Se uma etapa falhar, a API tenta remover os arquivos já enviados para não deixar objetos órfãos.

## Identificação anônima

O servidor cria o cookie HttpOnly `fig_visitor`. O UUID do cookie nunca é salvo diretamente no banco. A API calcula:

```text
HMAC-SHA256(fig_visitor, VISITOR_HASH_SECRET)
```

O resultado vai para `owner_hash` e autoriza a exclusão pelo mesmo navegador. Trocar `VISITOR_HASH_SECRET` invalida o reconhecimento de propriedade dos envios existentes.

## Estrutura principal

| Caminho | Responsabilidade |
| --- | --- |
| `app/api/figurinhas/route.ts` | Lista e cria figurinhas. |
| `app/api/figurinhas/[id]/route.ts` | Exclui um envio do navegador proprietário. |
| `components/gallery.tsx` | Galeria, reprodução do som e exclusão. |
| `components/sticker-creator.tsx` | Formulário WebP + Opus. |
| `lib/server/supabase.ts` | Cliente administrativo e validação do ambiente. |
| `lib/server/stickers.ts` | Regras de banco e Storage. |
| `lib/server/sticker-media.ts` | Validação binária com Sharp e music-metadata. |
| `lib/server/http.ts` | Cookie anônimo, origem e erros HTTP. |
| `components/ui/` | Componentes shadcn/ui. |
| `.env.example` | Modelo de configuração sem segredos. |

## Segurança aplicada

- `SUPABASE_SECRET_KEY` permanece no servidor;
- RLS permite leitura pública apenas de registros aprovados;
- mutações passam pelas Route Handlers do Next.js;
- o proprietário é identificado por hash, não pelo nome público;
- imagem e áudio são validados antes do upload;
- caminhos do Storage usam UUID gerado pelo servidor;
- requisições mutáveis validam o cabeçalho `Origin`;
- CSP permite mídia somente da própria aplicação e do Supabase;
- `.env` é ignorado pelo Git.

## Limites atuais

O hub publica, exibe, reproduz e remove os pares WebP + Opus. Ele ainda não possui painel de moderação, conversão automática de mídia, rate limiting ou aplicativo móvel para adicionar pacotes diretamente ao WhatsApp.
