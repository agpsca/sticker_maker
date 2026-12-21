# Avisos de terceiros

## ffmpeg-static 5.3.0

O aplicativo usa o executável fornecido por [`ffmpeg-static`](https://github.com/eugeneware/ffmpeg-static) para converter áudio enviado pelos usuários.

- Licença do pacote: GPL-3.0-or-later.
- Aviso e licença instalados: `node_modules/ffmpeg-static/ffmpeg.README` e `node_modules/ffmpeg-static/ffmpeg.LICENSE`.
- Código-fonte e scripts de build do pacote: <https://github.com/eugeneware/ffmpeg-static>.
- Código-fonte do FFmpeg: <https://ffmpeg.org/download.html#get-sources>.

O executável e os textos de licença entram somente no bundle da rota `POST /api/stickers/create`.
