# Segurança

## Relato de vulnerabilidades

Não publique credenciais, dados pessoais ou detalhes exploráveis em uma issue pública. Use o formulário privado em [GitHub Security Advisories](https://github.com/agpsca/sticker_maker/security/advisories/new), com a rota afetada, impacto e passos mínimos para reprodução.

## Controles de produção

- mantenha cadastro, login e recuperação protegidos pelo Cloudflare Turnstile;
- use SMTP próprio e acompanhe falhas, rejeições e limites de envio;
- exija MFA para todas as contas em `user_roles`;
- mantenha os buckets privados e entregue mídia somente por URL assinada;
- execute `pnpm audit --prod`, `pnpm check` e `pnpm verify:supabase` antes de cada release;
- revise alertas do Dependabot e atualizações de segurança do FFmpeg;
- rotacione imediatamente qualquer chave exposta;
- teste restauração de backup antes de depender dela em produção.

## Segredos

Nunca envie ao navegador ou ao Git:

- `SUPABASE_SECRET_KEY`;
- senha do PostgreSQL;
- Secret key do Cloudflare Turnstile;
- credenciais SMTP;
- `OWNER_HASH_SECRET`.

A Sitekey do Turnstile e as variáveis Supabase prefixadas por `NEXT_PUBLIC_` são públicas por definição.
