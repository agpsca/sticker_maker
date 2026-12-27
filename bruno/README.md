# Figurinhas no Bruno

Abra esta pasta com **Open Collection** e selecione o ambiente **Local**. O exemplo usa os pares `.prev.webp` e `.ogg` do WSL. Se o Bruno rodar no Windows, selecione os arquivos pelo explorador em `\\wsl.localhost\<distribuição>\home\agpsca\figurinhas-30-mgyg5v4c`. Os arquivos vão no corpo da requisição; o servidor não lê caminhos do seu computador.

Entre no Sticker Maker no navegador, usando o mesmo endereço do `baseUrl`. Para lotes, use uma conta administradora e confirme o segundo fator em `/mfa`. Na aba Rede, abra uma requisição ao próprio site e copie apenas os cookies de sessão `sb-…-auth-token` (inclua todas as partes numeradas). Preencha a variável **secreta** `sessionCookie` no Bruno no formato `nome=valor; outroNome=outroValor`. Não exporte esse valor nem use uma chave de serviço do Supabase. Se a sessão expirar, copie a sessão atual novamente. O cabeçalho `Origin` deve ser a origem do próprio site. Para produção crie outro ambiente explicitamente, com sua própria sessão e sem `/` no fim do `baseUrl`.

| Operação | Requisição | Corpo |
| --- | --- | --- |
| Enviar uma | `POST /api/stickers/create` | Multipart: `name`, `image`, `sound` |
| Enviar lote | `POST /api/admin/stickers/batch` | Multipart: repita `name`, `image`, `sound` em ordem. O primeiro nome corresponde à primeira imagem e ao primeiro áudio. |
| Excluir uma | `DELETE /api/stickers/{{stickerId}}` | Sem corpo. Use o UUID devolvido no envio. |
| Excluir lote | `DELETE /api/admin/stickers/batch` | JSON com `ids` distintos e header `X-Confirm-Delete: EXCLUIR` |

Cada lote aceita até **5 pares**, no máximo **3 MiB por arquivo e 4 MiB somando os arquivos**. A cota é de **20 figurinhas por conta**, somando envios individuais e cada item do lote, inclusive para administradores. A janela de 24 horas começa no primeiro envio válido. Para os 30 pares, aguarde a renovação da cota antes de enviar o restante. Excluir uma figurinha não devolve a vaga. No Bruno, deixe o cliente gerar o `Content-Type` multipart com o boundary. Nenhum envio pula a moderação. O lote retorna `results` com o índice (a partir de zero), nome e UUID de cada criação bem-sucedida. Guarde os UUIDs; os IDs hexadecimais do site de origem não são os IDs do Sticker Maker.

A exclusão em lote aceita até **30 UUIDs** e é definitiva. Confira o ambiente e os IDs. Envie requisições individualmente no Bruno; **não execute a coleção inteira**, pois ela inclui exclusões. O limite é de 30 tentativas de upload administrativo por hora e 30 exclusões por hora por conta. Upload individual mantém seu próprio limite (5 a cada 15 minutos).

`207` indica lote parcial: confira `ok` por item e `notProcessed` (itens finais não tentados). Não reenvie o lote inteiro, pois o envio não deduplica arquivos. Em caso de timeout ou falha interna confira a galeria da conta antes de repetir. `429` antes do primeiro item não processa o lote; respeite `Retry-After`.
