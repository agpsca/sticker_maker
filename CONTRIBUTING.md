# Contribuindo

Contribuições para correções, acessibilidade, segurança, testes, documentação e recursos comunitários são bem-vindas.

## Ambiente local

```bash
git clone https://github.com/agpsca/sticker_maker.git
cd sticker_maker
pnpm setup
pnpm dev
```

Copie apenas credenciais de um projeto Supabase próprio para `.env`. Nunca publique chaves, senhas, tokens, dados pessoais ou arquivos enviados por usuários.

## Antes de abrir um pull request

```bash
pnpm audit --prod
pnpm check
```

- mantenha a mudança focada;
- adicione testes para comportamentos novos ou corrigidos;
- não enfraqueça RLS, rate limiting, validação de origem, MFA ou validação de mídia;
- escreva migrações SQL idempotentes e documente a ordem de execução;
- atualize o README quando mudar instalação, configuração ou comportamento público.

## Segurança

Não publique vulnerabilidades exploráveis em issues. Use o formulário privado em [GitHub Security Advisories](https://github.com/agpsca/sticker_maker/security/advisories/new) e consulte `SECURITY.md`.
