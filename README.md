# Sticker Maker

Hub comunitário para publicar figurinhas com som. O servidor converte imagens comuns para WebP e áudio para Opus. O projeto usa Next.js, TypeScript, shadcn/ui, Supabase Auth, PostgreSQL, Supabase Storage, Sharp e FFmpeg.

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

Execute `supabase/auth.sql`, `supabase/profiles.sql`, `supabase/rate_limits.sql` e `supabase/storage.sql` no SQL Editor, nessa ordem. As migrações:

- adicionam `user_id` à tabela `stickers`;
- criam o índice de propriedade;
- criam as tabelas `user_roles`, `profiles` e `api_rate_limits`;
- instalam a função atômica `consume_rate_limit`;
- restringem a leitura direta a figurinhas aprovadas;
- tornam os buckets privados e limitam MIME e tamanho;
- restringem o acesso direto a papéis, perfis e contadores de requisição.

No painel do Supabase:

1. acesse **Authentication → Providers → Email**;
2. desative novos cadastros públicos;
3. acesse **Authentication → Users**;
4. crie manualmente cada usuário com e-mail e senha.

Para transformar um usuário em administrador:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin'
from auth.users
where email = 'admin@example.com'
on conflict (user_id, role) do nothing;
```

Para atribuir o nome público obrigatório da conta:

```sql
insert into public.profiles (user_id, username)
select id, 'username'
from auth.users
where email = 'user@example.com'
on conflict (user_id) do update
set username = excluded.username, updated_at = now();
```

O nome deve ter de 3 a 20 caracteres e aceitar somente letras minúsculas, números e `_`. Depois da criação inicial, cada usuário pode editar o próprio nome em `/profile`. A API obtém o UUID da sessão e nunca aceita `user_id` enviado pelo navegador.

Para permitir que a API de perfil crie ou atualize o nome, execute também:

```sql
grant insert, update
  on table public.profiles
  to service_role;
```

Não existe página nem endpoint de cadastro no aplicativo.

## Executar

```bash
pnpm dev
```

Abra <http://127.0.0.1:4173/>.

A galeria é pública. Login é obrigatório para publicar ou excluir. O painel de moderação fica em:

```text
http://127.0.0.1:4173/admin
```

Para acesso temporário pela rede local:

```bash
pnpm dev:network
```

## Publicar no Vercel

Cadastre no projeto Vercel as mesmas variáveis de `.env`:

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY
SUPABASE_IMAGE_BUCKET
SUPABASE_SOUND_BUCKET
OWNER_HASH_SECRET
```

Depois de conectar o domínio, configure no Supabase em **Authentication → URL Configuration**:

```text
Site URL: https://seu-dominio.com
Redirect URL local do perfil: http://127.0.0.1:4173/profile
Redirect URL local de recuperação: http://127.0.0.1:4173/auth/callback
Redirect URL de produção do perfil: https://seu-dominio.com/profile
Redirect URL de produção de recuperação: https://seu-dominio.com/auth/callback
```

Execute `pnpm verify:supabase` antes do deploy. O comando faz consultas somente de leitura e confirma Auth, tabelas, buckets e a função de rate limiting.

Mantenha **Secure email change** habilitado no provedor Email. Assim, o Supabase exige as confirmações configuradas antes de substituir o endereço atual.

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
| `pnpm verify:supabase` | Confirma a configuração remota sem alterar dados. |
| `pnpm check` | Executa lint, tipos, testes e build. |
| `pnpm cleanup` | Remove caches locais sem alterar o Supabase. |

## Formatos aceitos

### Imagem de origem

- JPEG, PNG, WebP ou GIF;
- até 3 MB;
- até 4096 × 4096 pixels;
- animações com até 100 quadros e 10 segundos.

O servidor redimensiona a imagem para 512 × 512 e gera WebP. A saída estática deve ter até 100 KB. A animada deve ter até 500 KB, e cada quadro precisa durar pelo menos 8 ms.

### Áudio de origem

- Opus, Ogg, MP3, WAV, M4A, AAC ou WebM;
- até 3 MB;
- um ou dois canais;
- duração máxima de 10 segundos.

O servidor converte o áudio para Opus mono, 48 kHz e contêiner Ogg. Os dois arquivos de origem, juntos, devem ter até 4 MB. O servidor confere o conteúdo binário; extensão e MIME informados pelo navegador não bastam.

## Autorização

- visitante sem sessão: consulta somente figurinhas `approved`;
- usuário autenticado com perfil: publica e exclui os próprios envios;
- o nome exibido vem de `profiles.username`, nunca do formulário;
- cada usuário pode alterar o próprio username pela API protegida de perfil;
- login, recuperação de senha, upload e mutações possuem limites persistentes no PostgreSQL;
- contas administrativas exigem TOTP e sessão `aal2` para acessar páginas e APIs de moderação;
- a recuperação de senha usa link de uso único e encerra a sessão depois da alteração;
- a troca de e-mail usa o fluxo de confirmação do Supabase Auth;
- administrador em `user_roles`: aprova, rejeita e exclui qualquer envio;
- novas figurinhas entram como `pending`;
- o uploader enxerga o próprio item enquanto ele aguarda moderação.

A API usa `auth.getUser()` no servidor. A autorização não depende de estado enviado pelo cliente.

## Fluxo de publicação

1. a página `/create` exige sessão válida;
2. o navegador envia nome, imagem e áudio para `POST /api/stickers/create`;
3. o servidor identifica `auth.users.id`, consulta `profiles.username` e aplica o rate limit;
4. Sharp converte a imagem para WebP 512 × 512;
5. FFmpeg converte o áudio para Opus em contêiner Ogg;
6. os validadores conferem dimensões, quadros, codec, duração e tamanhos;
7. os arquivos finais são enviados aos buckets usando um UUID;
8. os metadados são inseridos em `stickers` com `user_id` e status `pending`;
9. o trigger do banco registra o evento em `stickers_logs`;
10. um administrador decide pela aprovação ou rejeição.

## Estrutura principal

| Caminho | Responsabilidade |
| --- | --- |
| `app/login/page.tsx` | Página de login, sem cadastro. |
| `app/forgot-password/page.tsx` | Solicitação de link de recuperação. |
| `app/reset-password/page.tsx` | Definição de uma nova senha após o callback. |
| `app/mfa/page.tsx` | Cadastro e confirmação do segundo fator TOTP. |
| `app/auth/callback/route.ts` | Troca o código de recuperação por uma sessão. |
| `app/profile/page.tsx` | Página protegida para editar username e solicitar troca de e-mail. |
| `app/admin/page.tsx` | Painel protegido de moderação. |
| `app/api/auth/` | Login, recuperação e redefinição de senha com rate limit. |
| `app/api/stickers/route.ts` | Consulta da galeria. |
| `app/api/stickers/create/route.ts` | Conversão e publicação autenticada. |
| `app/api/stickers/[id]/route.ts` | Exclusão pelo proprietário ou administrador. |
| `app/api/profile/route.ts` | Atualização autenticada do username. |
| `app/api/admin/stickers/` | Fila e ações administrativas. |
| `components/login-form.tsx` | Login por e-mail e senha. |
| `components/profile-form.tsx` | Edição do username e solicitação de troca de e-mail. |
| `components/admin-panel.tsx` | Aprovação, rejeição e exclusão. |
| `components/gallery.tsx` | Galeria e reprodução do som. |
| `components/sticker-creator.tsx` | Formulário de imagem e áudio com conversão no servidor. |
| `lib/supabase/client.ts` | Cliente de autenticação do navegador. |
| `lib/supabase/server.ts` | Cliente SSR baseado em cookies. |
| `lib/server/auth.ts` | Usuário atual, perfil e papel administrativo. |
| `lib/server/profiles.ts` | Validação e gravação do username. |
| `lib/server/supabase.ts` | Cliente administrativo secreto. |
| `lib/server/stickers.ts` | Consulta, moderação, exclusão e propriedade. |
| `lib/server/sticker-create.ts` | Upload, inserção e rollback da publicação. |
| `lib/server/sticker-conversion.ts` | Conversão com Sharp e FFmpeg. |
| `lib/server/sticker-media.ts` | Validação final de WebP e Opus. |
| `lib/server/rate-limit.ts` | Limites persistentes por IP, conta ou usuário. |
| `proxy.ts` | Renovação da sessão Supabase. |
| `supabase/auth.sql` | Migração para propriedade e papéis administrativos. |
| `supabase/profiles.sql` | Migração para nomes públicos vinculados às contas. |
| `supabase/rate_limits.sql` | Tabela e função atômica de rate limiting. |
| `supabase/storage.sql` | RLS estrita, buckets privados e limites de mídia. |

## Segurança

- não existe cadastro público;
- sessões são gerenciadas pelo `@supabase/ssr` em cookies;
- usuário e permissões são verificados no servidor;
- o `user_id` e o nome público vêm da sessão e do perfil no servidor, nunca do formulário;
- a chave secreta não entra em componentes cliente;
- RLS expõe diretamente somente registros aprovados;
- os buckets são privados e a API entrega URLs assinadas por uma hora;
- o painel e as APIs administrativas exigem MFA TOTP com `aal2`;
- a CSP usa nonce por requisição e não permite `unsafe-inline` em produção;
- o FFmpeg executa sem shell, com uma conversão por instância, timeout e limites de pixels, quadros, duração e tamanho;
- a saída convertida passa por validação binária antes do Storage;
- login, recuperação, publicação e mutações usam rate limit persistente;
- mutações exigem um cabeçalho `Origin` válido;
- `.env` está no `.gitignore`;
- ações administrativas exigem registro em `user_roles`.

## Licenças de mídia

A conversão de áudio usa `ffmpeg-static@5.3.0`, distribuído sob GPL-3.0-or-later. O pacote inclui os arquivos `ffmpeg.LICENSE` e `ffmpeg.README`. Consulte `THIRD_PARTY_NOTICES.md` para o código-fonte e os avisos correspondentes.

## Limites atuais

O hub não possui cadastro público nem aplicativo móvel para criar pacotes ou publicar diretamente no WhatsApp. A conversão ocorre durante a requisição e aceita até 4 MB somando imagem e áudio; arquivos maiores exigiriam upload direto e processamento assíncrono.
