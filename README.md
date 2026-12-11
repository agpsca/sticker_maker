# Sticker Maker

Hub comunitário para publicar figurinhas WebP com som Opus. O projeto usa Next.js, TypeScript, shadcn/ui, Supabase Auth, PostgreSQL e Supabase Storage.

## Requisitos

- Node.js 20.9 ou mais recente;
- pnpm;
- projeto Supabase com a tabela `stickers`, a tabela `stickers_logs` e os buckets `sticker-images` e `sticker-sounds`.

## Instalação

```bash
cd /home/agpsca/projects/sticker_maker
./scripts/install.sh
```

O script confere Node.js e pnpm, instala as dependências e cria um `.env` quando necessário.

## Variáveis de ambiente

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key

SUPABASE_SECRET_KEY=sb_secret_your-key
SUPABASE_IMAGE_BUCKET=sticker-images
SUPABASE_SOUND_BUCKET=sticker-sounds

OWNER_HASH_SECRET=64-character-random-hex-secret
```

`SUPABASE_SECRET_KEY` é usada somente nas Route Handlers e nunca pode ser exposta ao navegador.

## Preparar a autenticação

Execute `supabase/auth.sql` no SQL Editor. A migração:

- adiciona `user_id` à tabela `stickers`;
- cria o índice de propriedade;
- cria a tabela `admin_users`;
- bloqueia o acesso público à lista de administradores.

No painel do Supabase:

1. acesse **Authentication → Providers → Email**;
2. desative novos cadastros públicos;
3. acesse **Authentication → Users**;
4. crie manualmente cada usuário com e-mail e senha.

Para transformar um usuário em administrador:

```sql
insert into public.admin_users (user_id)
select id
from auth.users
where email = 'admin@example.com'
on conflict (user_id) do nothing;
```

Não existe página nem endpoint de cadastro no aplicativo.

## Executar

```bash
pnpm dev
```

Abra <http://127.0.0.1:4173/figurinhas/>.

A galeria é pública. Login é obrigatório para publicar ou excluir. O painel de moderação fica em:

```text
http://127.0.0.1:4173/figurinhas/admin
```

Para acesso temporário pela rede local:

```bash
pnpm dev:network
```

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
| `pnpm test` | Executa os testes. |
| `pnpm check` | Executa lint, tipos, testes e build. |
| `pnpm cleanup` | Remove caches locais sem alterar o Supabase. |

## Formatos aceitos

### Figurinha

- `.webp` real;
- exatamente 512 × 512 pixels;
- estática: até 100 KB;
- animada: até 500 KB e 10 segundos;
- cada quadro animado com pelo menos 8 ms.

### Som

- `.opus` real;
- codec Opus em contêiner Ogg;
- até 1 MB;
- duração máxima de 10 segundos.

O servidor valida o conteúdo binário. Extensão e MIME informados pelo navegador não são suficientes.

## Autorização

- visitante sem sessão: consulta somente figurinhas `approved`;
- usuário autenticado: publica e exclui os próprios envios;
- administrador em `admin_users`: aprova, rejeita e exclui qualquer envio;
- novas figurinhas entram como `pending`;
- o uploader enxerga o próprio item enquanto ele aguarda moderação.

A API usa `auth.getUser()` no servidor. A autorização não depende de estado enviado pelo cliente.

## Fluxo de publicação

1. a página `/criar` exige sessão válida;
2. o navegador envia nome, WebP e Opus para `POST /figurinhas/api/figurinhas`;
3. o servidor identifica `auth.users.id` pela sessão;
4. o servidor valida origem, formatos, dimensões, codec, duração e tamanhos;
5. WebP e Opus são enviados aos buckets usando um UUID;
6. os metadados são inseridos em `stickers` com `user_id` e status `pending`;
7. o trigger do banco registra o evento em `stickers_logs`;
8. um administrador decide pela aprovação ou rejeição.

## Estrutura principal

| Caminho | Responsabilidade |
| --- | --- |
| `app/login/page.tsx` | Página de login, sem cadastro. |
| `app/admin/page.tsx` | Painel protegido de moderação. |
| `app/api/figurinhas/route.ts` | Galeria e publicação autenticada. |
| `app/api/figurinhas/[id]/route.ts` | Exclusão pelo proprietário ou administrador. |
| `app/api/admin/stickers/` | Fila e ações administrativas. |
| `components/login-form.tsx` | Login por e-mail e senha. |
| `components/admin-panel.tsx` | Aprovação, rejeição e exclusão. |
| `components/gallery.tsx` | Galeria e reprodução do som. |
| `components/sticker-creator.tsx` | Formulário WebP + Opus. |
| `lib/supabase/client.ts` | Cliente de autenticação do navegador. |
| `lib/supabase/server.ts` | Cliente SSR baseado em cookies. |
| `lib/server/auth.ts` | Usuário atual e papel administrativo. |
| `lib/server/supabase.ts` | Cliente administrativo secreto. |
| `lib/server/stickers.ts` | Banco, Storage e propriedade. |
| `lib/server/sticker-media.ts` | Validação de WebP e Opus. |
| `proxy.ts` | Renovação da sessão Supabase. |
| `supabase/auth.sql` | Migração para usuários e administradores. |

## Segurança

- não existe cadastro público;
- sessões são gerenciadas pelo `@supabase/ssr` em cookies;
- usuário e permissões são verificados no servidor;
- o `user_id` vem da sessão, nunca do formulário;
- a chave secreta não entra em componentes cliente;
- RLS expõe publicamente apenas registros aprovados;
- uploads passam por validação binária;
- mutações conferem o cabeçalho `Origin`;
- `.env` está no `.gitignore`;
- ações administrativas exigem registro em `admin_users`.

## Limites atuais

O hub possui login, upload, reprodução, propriedade e moderação básica. Ainda não há cadastro público, redefinição de senha pela interface, rate limiting, conversão automática de mídia ou aplicativo móvel para adicionar pacotes diretamente ao WhatsApp.
