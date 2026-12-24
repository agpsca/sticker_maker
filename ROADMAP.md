# Roadmap

O Sticker Maker combina participação comunitária com curadoria centralizada. Usuários criam e enviam conteúdo; a publicação pública depende de revisão.

## Antes da divulgação pública

- configurar SMTP próprio, SPF, DKIM e DMARC;
- concluir testes reais de cadastro, confirmação, reenvio, recuperação e troca de e-mail;
- exigir MFA em todas as contas administrativas;
- adicionar denúncia de conteúdo e fila de tratamento;
- excluir uma conta de teste em homologação e conferir se a galeria mantém as figurinhas aprovadas sem o nome do autor e se o Storage remove os arquivos dos demais envios;
- publicar políticas de privacidade, conteúdo, direitos autorais e recurso adequadas à jurisdição do operador;
- documentar e testar backup e restauração do PostgreSQL e dos buckets.

## Comunidade e curadoria

- separar papéis de administrador e curador;
- registrar motivo de rejeição e observações da moderação;
- mostrar o resultado da revisão ao autor;
- adicionar histórico e filtros à fila de moderação;
- criar perfis públicos com contribuições aprovadas;
- adicionar tags e busca paginada;
- definir processo de denúncia, recurso e reincidência.

## Escala e confiabilidade

- mover conversão de mídia para uma fila assíncrona com concorrência global;
- tornar uploads e tarefas idempotentes;
- reconciliar objetos órfãos, mídia ausente e exclusões incompletas;
- aplicar retenção a rejeições, logs e arquivos temporários;
- adicionar paginação por cursor e busca no PostgreSQL;
- monitorar disponibilidade, latência, SMTP, conversão, Storage e fila de moderação;
- criar migração completa para instalar um projeto Supabase vazio;
- executar testes de carga, acessibilidade e restauração em ambiente isolado.

## Portfólio e projeto open source

- adicionar screenshots do editor e da moderação;
- publicar um diagrama de arquitetura;
- corrigir descrição, domínio e tópicos do repositório no GitHub;
- proteger `main` com CI e CodeQL obrigatórios;
- publicar a primeira versão com tag, changelog e notas de release;
- definir governança, suporte e código de conduta para contribuições.
