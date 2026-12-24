# Sticker Maker

[Aplicativo em produção](https://stickermaker.agpsca.com) · [Roadmap](ROADMAP.md) · [Licença MIT](LICENSE) · [Como contribuir](CONTRIBUTING.md)

Hub comunitário para publicar figurinhas com som. O servidor converte imagens comuns para WebP e áudio para Opus. O projeto usa Next.js, TypeScript, shadcn/ui, Supabase, Cloudflare Turnstile, Vercel Web Analytics, Sharp e FFmpeg.

## Requisitos

- Node.js 20.9 ou mais recente;
- pnpm;
- projeto Supabase com a tabela `stickers`, a tabela `stickers_logs` e os buckets `sticker-images` e `sticker-sounds`.

## Instalação

```bash
git clone https://github.com/agpsca/sticker_maker.git
cd sticker_maker
pnpm setup
```

O script confere Node.js e pnpm, instala as dependências e cria um `.env` quando necessário.

## Variáveis de ambiente

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key
NEXT_PUBLIC_TURNSTILE_SITE_KEY=your-cloudflare-turnstile-sitekey

SUPABASE_SECRET_KEY=sb_secret_your-key
SUPABASE_IMAGE_BUCKET=sticker-images
SUPABASE_SOUND_BUCKET=sticker-sounds

CLOUDFLARE_ACCOUNT_ID=your-cloudflare-account-id
CLOUDFLARE_AI_API_TOKEN=your-workers-ai-api-token
MODERATION_MONTHLY_REQUEST_LIMIT=900
CRON_SECRET=long-random-secret-shared-with-github-actions

OWNER_HASH_SECRET=64-character-random-hex-secret
```

`SUPABASE_SECRET_KEY` é usada somente nas Route Handlers e nunca pode ser exposta ao navegador.

## Preparar a autenticação

Execute `supabase/auth.sql`, `supabase/profiles.sql`, `supabase/rate_limits.sql`, `supabase/storage.sql`, `supabase/signup.sql`, `supabase/reports.sql`, `supabase/moderation.sql` e `supabase/account_deletion.sql` no SQL Editor, nessa ordem. As migrações:

- adicionam `user_id` à tabela `stickers`;
- criam o índice de propriedade;
- criam as tabelas `user_roles`, `profiles`, `terms_acceptances`, `api_rate_limits`, `sticker_reports`, `moderation_jobs`, `moderation_results` e `sticker_activity_logs`;
- instalam rate limiting, fila atômica de moderação e limpeza de logs expirados;
- mantêm logs de criação e edição por 24 horas, sem mídia, URL ou identificador de usuário;
- restringem a leitura direta a figurinhas aprovadas;
- tornam os buckets privados e limitam MIME e tamanho;
- criam o perfil e registram a versão dos termos na mesma transação que cria o usuário;
- restringem o acesso direto a papéis, perfis e contadores de requisição.

No painel do Supabase:

1. acesse **Authentication → Providers → Email**;
2. habilite novos cadastros por e-mail;
3. mantenha a confirmação de e-mail obrigatória;
4. mantenha **Secure email change** habilitado;
5. acesse **Authentication → Bot and Abuse Protection**;
6. selecione Cloudflare Turnstile, informe a Secret key e habilite CAPTCHA.

A Sitekey do Turnstile é pública e pode ser substituída por `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. A Secret key fica somente no Supabase e nunca entra no `.env` do aplicativo.

O cadastro em `/register` grava `username` e a versão aceita dos termos nos metadados do Auth. O trigger de `supabase/signup.sql` valida os dados, cria `profiles` e registra `terms_acceptances` na mesma transação. O nome deve ter de 3 a 20 caracteres e aceitar somente letras minúsculas, números e `_`. Depois da confirmação do e-mail, o usuário pode editar o nome em `/profile`.

### Exclusão de conta

Para excluir a conta, entre com sua senha ou com o Google. Em até dez minutos, abra `/profile`, digite `EXCLUIR` e confirme. Administradores e usuários com MFA precisam confirmar o segundo fator na sessão.

As figurinhas aprovadas ficam na galeria sem o nome do autor. O banco exclui os outros envios na mesma transação que exclui a conta. Aplique `supabase/account_deletion.sql` antes de publicar o aplicativo. Mantenha o cron de moderação ativo: ele lê a fila `account_media_cleanup` e remove até 100 arquivos do Storage por execução. Se a remoção falhar, os caminhos continuam na fila para a próxima tentativa.

### Login com o Google

1. Se o projeto já está instalado, reaplique `supabase/signup.sql`. No primeiro acesso com o Google, quem ainda não tem perfil escolhe um nome público e aceita os termos. Quem já tem perfil mantém o nome e os envios.
2. No Google Cloud, configure a tela de consentimento. Crie um cliente OAuth do tipo **Aplicativo da Web** com os escopos `openid`, e-mail e perfil. Cadastre a origem do aplicativo. No Supabase, abra **Authentication**, depois **Providers** e **Google**. Copie o endereço `https://<projeto>.supabase.co/auth/v1/callback` desse painel e cadastre-o no Google Cloud como URI de redirecionamento.
3. No painel do provedor Google no Supabase, informe o Client ID e o Client Secret e ative o provedor. Não coloque o segredo no Next.js nem no Git.
4. Em **URL Configuration** no Supabase, autorize `/auth/callback` com a origem completa de cada ambiente, inclusive o local. Se a origem for diferente de **Site URL**, autorize também `/auth/callback?provider=google&next=*` nessa origem. Escreva o domínio por extenso, sem curingas.
5. Em homologação, selecione **Continuar com o Google** em `/login` ou `/register` com uma conta de teste autorizada no Google. No primeiro acesso, tente um nome já ocupado antes de concluir o cadastro. Saia e entre outra vez: o site deve manter seu nome sem pedir novo cadastro. Teste também o cancelamento e o login por senha. O aplicativo só aceita rotas internas conhecidas como destino após o login.

[Configurar o Google no Supabase Auth](https://supabase.com/docs/guides/auth/social-login/auth-google).

Para transformar um usuário em administrador:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin'
from auth.users
where email = 'admin@example.com'
on conflict (user_id, role) do nothing;
```

A API obtém o UUID da sessão e nunca aceita `user_id` enviado pelo navegador. Contas criadas manualmente pelo painel precisam incluir `username` e `terms_version: "2026-12-21"` nos metadados para que o trigger aceite a criação.

## Moderação automática

A análise NSFW usa o modelo multimodal [Cloudflare Clef 2](https://developers.cloudflare.com/workers-ai/models/clef-2/), que aceita imagens embutidas, retorna probabilidades e declara retenção zero dos dados enviados. A franquia gratuita do Workers AI é medida em Neurons e está sujeita aos [limites atuais da Cloudflare](https://developers.cloudflare.com/workers-ai/platform/pricing).

1. no painel Cloudflare, abra **AI → Workers AI → Use REST API**;
2. copie o Account ID;
3. crie um API Token com permissões **Workers AI Read** e **Workers AI Edit**;
4. configure `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_API_TOKEN`, `MODERATION_MONTHLY_REQUEST_LIMIT=900` e `CRON_SECRET` no Vercel;
5. adicione o mesmo `CRON_SECRET` em **GitHub → Settings → Secrets and variables → Actions**;
6. o workflow `.github/workflows/moderation.yml` processará até cinco tarefas a cada cinco minutos.

Imagens estáticas claras são aprovadas ou bloqueadas automaticamente. Resultados NSFW incertos, animações e falhas do provedor seguem para revisão manual. A IA recebe apenas os bytes WebP da imagem privada; URLs assinadas, áudio e dados da conta não são enviados.

O contador mensal reserva uma chamada antes de cada tentativa. Ao chegar a 900 chamadas, novas imagens seguem para `manual_review` sem chamar a Cloudflare. Esse limite é uma política adicional do projeto; o consumo faturável da Cloudflare continua sendo medido em Neurons.

## Compartilhamento

O WhatsApp ainda não libera áudio em figurinha de terceiros, então o botão de compartilhar entrega um MP4 com H.264 e AAC, que chega como vídeo e toca com som. O arquivo é montado sob demanda em `/api/stickers/[id]/video` a partir do WebP e do Opus já armazenados, com limite próprio de requisições por ser uma rota que consome CPU.

O FFmpeg empacotado não decodifica WebP animado, por isso o Sharp extrai os quadros e os entrega como rawvideo. Como o H.264 não tem canal alfa, o fundo transparente vira a cor definida em `BACKGROUND`, em `lib/server/sticker-video.ts`.

### Como enviar pelo WhatsApp

1. Abra a galeria do Sticker Maker e toque na figurinha que quer enviar.
2. Toque em **Compartilhar com som** e aguarde o site preparar o vídeo.
3. Escolha **WhatsApp**, selecione a conversa e toque em **Enviar**.

Se o navegador baixar o arquivo em vez de abrir a lista de aplicativos, abra a conversa no WhatsApp e anexe o vídeo da pasta de downloads. A pessoa recebe um vídeo MP4 com som, não uma figurinha nativa do WhatsApp.

## E-mail de produção

O provedor de e-mail padrão do Supabase é limitado a cerca de duas mensagens por hora. Antes de divulgar o cadastro, configure um SMTP próprio em **Authentication → SMTP Settings** e ajuste os limites de envio do Auth para a capacidade do provedor. Confirmação, recuperação e troca de e-mail dependem desse serviço.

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
NEXT_PUBLIC_TURNSTILE_SITE_KEY
SUPABASE_SECRET_KEY
SUPABASE_IMAGE_BUCKET
SUPABASE_SOUND_BUCKET
CLOUDFLARE_ACCOUNT_ID
CLOUDFLARE_AI_API_TOKEN
MODERATION_MONTHLY_REQUEST_LIMIT
CRON_SECRET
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

Para que confirmação e recuperação funcionem mesmo quando o e-mail abre em outro navegador, ajuste os links em **Authentication → Email Templates**:

```text
Confirm signup:
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/profile

Reset password:
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password
```

A rota `/auth/confirm` valida o token de uso único no servidor e cria a sessão em cookies.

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

O editor recorta e reposiciona imagens estáticas antes de gerar WebP 512 × 512. GIFs e WebPs animados preservam os quadros e não recebem recorte. A saída estática deve ter até 100 KB. A animada deve ter até 500 KB, e cada quadro precisa durar pelo menos 8 ms.

### Áudio de origem

- Opus, Ogg, MP3, WAV, M4A, AAC ou WebM;
- até 3 MB;
- um ou dois canais;
- duração de origem máxima de 5 minutos.

O editor seleciona um trecho de até 10 segundos e permite reduzir o volume. O servidor converte o trecho para Opus mono, 48 kHz e contêiner Ogg. Os dois arquivos de origem, juntos, devem ter até 4 MB. O servidor confere o conteúdo binário; extensão e MIME informados pelo navegador não bastam.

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
2. o navegador permite recortar imagem estática, ajustar fundo, selecionar até 10 segundos de áudio e reduzir o volume;
3. o navegador envia nome, arquivos originais e parâmetros do editor para `POST /api/stickers/create`;
4. o servidor identifica `auth.users.id`, consulta `profiles.username`, valida novamente os parâmetros e aplica o rate limit;
5. Sharp aplica recorte, posição, zoom e fundo antes de gerar WebP 512 × 512;
6. FFmpeg recorta o áudio, aplica volume e gera Opus em contêiner Ogg;
7. os validadores conferem dimensões, quadros, codec, duração e tamanhos;
8. os arquivos finais são enviados aos buckets usando um UUID;
9. os metadados são inseridos em `stickers` com `user_id` e status `pending`;
10. o trigger do banco registra o evento em `stickers_logs`;
11. um administrador decide pela aprovação ou rejeição.

## Estrutura principal

| Caminho | Responsabilidade |
| --- | --- |
| `app/login/page.tsx` | Página de login. |
| `app/register/page.tsx` | Cadastro público com confirmação de e-mail e Turnstile. |
| `app/forgot-password/page.tsx` | Solicitação de link de recuperação. |
| `app/reset-password/page.tsx` | Definição de uma nova senha após o callback. |
| `app/mfa/page.tsx` | Cadastro e confirmação do segundo fator TOTP. |
| `app/auth/callback/route.ts` | Troca o código PKCE do login com o Google ou do fluxo por e-mail por uma sessão. |
| `app/auth/confirm/route.ts` | Valida tokens de e-mail sem depender do navegador original. |
| `app/profile/page.tsx` | Página protegida para editar username e solicitar troca de e-mail. |
| `app/admin/page.tsx` | Painel protegido de moderação. |
| `app/api/auth/` | Cadastro, reenvio, login, recuperação e redefinição com rate limit e CAPTCHA. |
| `app/api/stickers/route.ts` | Consulta da galeria. |
| `app/api/stickers/create/route.ts` | Conversão e publicação autenticada. |
| `app/api/stickers/[id]/route.ts` | Exclusão pelo proprietário ou administrador. |
| `app/api/stickers/[id]/video/route.ts` | Monta o MP4 de compartilhamento sob demanda. |
| `app/api/profile/route.ts` | Atualização autenticada do username. |
| `app/api/admin/stickers/` | Fila e ações administrativas. |
| `components/login-form.tsx` | Login por e-mail e senha. |
| `components/register-form.tsx` | Cadastro com username, confirmação e aceite legal. |
| `components/turnstile-field.tsx` | Widget anti-bot compartilhado pelas telas de Auth. |
| `components/profile-form.tsx` | Edição do username e solicitação de troca de e-mail. |
| `components/admin-panel.tsx` | Aprovação, rejeição e exclusão. |
| `components/gallery.tsx` | Galeria e reprodução do som. |
| `components/share-sticker-button.tsx` | Compartilhamento do MP4 pela folha do sistema, com queda para download. |
| `components/sticker-creator.tsx` | Editor de recorte, fundo, trecho de áudio, volume e envio. |
| `lib/supabase/client.ts` | Cliente de autenticação do navegador. |
| `lib/supabase/server.ts` | Cliente SSR baseado em cookies. |
| `lib/server/auth.ts` | Usuário atual, perfil e papel administrativo. |
| `lib/server/profiles.ts` | Validação e gravação do username. |
| `lib/server/supabase.ts` | Cliente administrativo secreto. |
| `lib/server/stickers.ts` | Consulta, moderação, exclusão e propriedade. |
| `lib/server/sticker-create.ts` | Upload, inserção e rollback da publicação. |
| `lib/server/sticker-conversion.ts` | Conversão e aplicação dos ajustes com Sharp e FFmpeg. |
| `lib/server/sticker-video.ts` | Monta o MP4 com H.264 e AAC a partir do WebP e do Opus. |
| `lib/sticker-edits.ts` | Tipos, limites e validação dos parâmetros do editor. |
| `lib/server/sticker-media.ts` | Validação final de WebP e Opus. |
| `lib/server/rate-limit.ts` | Limites persistentes por IP, conta ou usuário. |
| `proxy.ts` | Renovação da sessão Supabase. |
| `supabase/auth.sql` | Migração para propriedade e papéis administrativos. |
| `supabase/profiles.sql` | Migração para nomes públicos vinculados às contas. |
| `supabase/rate_limits.sql` | Tabela e função atômica de rate limiting. |
| `supabase/storage.sql` | RLS estrita, buckets privados e limites de mídia. |
| `supabase/signup.sql` | Trigger transacional para criar perfil e registrar os termos aceitos. |

## Segurança

- cadastro, login e recuperação usam Cloudflare Turnstile;
- senhas novas exigem pelo menos 12 caracteres e seguem os requisitos definidos no Supabase;
- novos usuários precisam confirmar o e-mail antes de entrar;
- a tela de cadastro permite reenviar a confirmação após 60 segundos, com novo Turnstile e limites por IP e conta;
- sessões são gerenciadas pelo `@supabase/ssr` em cookies;
- usuário e permissões são verificados no servidor;
- o `user_id` e o nome público vêm da sessão e do perfil no servidor, nunca do formulário;
- a chave secreta não entra em componentes cliente;
- RLS expõe diretamente somente registros aprovados;
- os buckets são privados e a API entrega URLs assinadas por uma hora;
- o painel e as APIs administrativas exigem MFA TOTP com `aal2`;
- a CSP usa nonce por requisição e não permite `unsafe-inline` em produção;
- Vercel Web Analytics coleta métricas agregadas sem eventos personalizados com dados da conta;
- o FFmpeg executa sem shell, com uma conversão por instância, timeout e limites de pixels, quadros, duração e tamanho;
- a saída convertida passa por validação binária antes do Storage;
- login, recuperação, publicação e mutações usam rate limit persistente;
- mutações exigem um cabeçalho `Origin` válido;
- `.env` está no `.gitignore`;
- não existe conta administrativa padrão; cada instalação concede o papel manualmente em `user_roles`;
- ações administrativas exigem registro em `user_roles`.

## Licenças de mídia

A conversão de áudio usa `ffmpeg-static@5.3.0`, distribuído sob GPL-3.0-or-later. O pacote inclui os arquivos `ffmpeg.LICENSE` e `ffmpeg.README`. Consulte `THIRD_PARTY_NOTICES.md` para o código-fonte e os avisos correspondentes.

## Licença

O código do Sticker Maker é distribuído sob a [licença MIT](LICENSE). Dependências e binários de terceiros mantêm suas próprias licenças, descritas em `THIRD_PARTY_NOTICES.md`.

## Limites atuais

O hub ainda não possui aplicativo móvel para criar pacotes ou publicar diretamente no WhatsApp. A conversão ocorre durante a requisição e aceita até 4 MB somando imagem e áudio; arquivos maiores exigiriam upload direto e processamento assíncrono.
