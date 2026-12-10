import http from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { BASE, MEDIA_TYPES, isMediaContent, parseCookies, safeFileName } from './lib.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const UPLOADS = path.join(DATA, 'uploads');
const DB_FILE = path.join(DATA, 'db.json');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_JSON = 1_500_000;
const MAX_UPLOAD = 60 * 1024 * 1024;
const ABANDONED_UPLOAD_MS = 60 * 60 * 1000;
const VISITOR_COOKIE = 'fig_visitor';
let saveChain = Promise.resolve();
let db;

function initialDb() {
  return { stickers: [], uploads: [] };
}

async function loadDb() {
  await mkdir(UPLOADS, { recursive: true });
  let source;
  try {
    source = await readFile(DB_FILE, 'utf8');
  } catch (failure) {
    if (failure.code !== 'ENOENT') throw failure;
    db = initialDb();
    await persist();
    return;
  }
  try {
    db = JSON.parse(source);
  } catch (failure) {
    throw new Error(`O banco ${DB_FILE} está corrompido. O arquivo foi preservado; corrija-o ou restaure um backup antes de iniciar.`, { cause: failure });
  }
  if (!db || typeof db !== 'object' || Array.isArray(db)) {
    throw new Error(`O banco ${DB_FILE} tem uma estrutura inválida. O arquivo foi preservado.`);
  }
  db.stickers ||= [];
  db.uploads ||= [];
  const legacyUsers = Array.isArray(db.users) ? db.users : [];
  const hadLegacyAccountData = 'users' in db || 'votes' in db || 'notifications' in db;
  for (const sticker of db.stickers) {
    if (!sticker.author && sticker.userId) {
      sticker.author = legacyUsers.find((user) => user.id === sticker.userId)?.nome || 'Comunidade';
    }
  }
  delete db.users;
  delete db.votes;
  delete db.notifications;
  if (hadLegacyAccountData) await persist();
}

function persist() {
  const snapshot = JSON.stringify(db, null, 2);
  saveChain = saveChain.catch(() => {}).then(async () => {
    const temp = `${DB_FILE}.tmp`;
    await writeFile(temp, snapshot, { mode: 0o600 });
    await rename(temp, DB_FILE);
  });
  return saveChain;
}

async function cleanupAbandonedUploads() {
  const usedFiles = new Set(db.stickers.map((item) => path.basename(String(item.mediaUrl || ''))).filter(Boolean));
  const cutoff = Date.now() - ABANDONED_UPLOAD_MS;
  const abandoned = db.uploads.filter((item) => !usedFiles.has(item.file) && Number(item.createdAt || 0) < cutoff);
  if (!abandoned.length) return;
  const files = new Set(abandoned.map((item) => item.file));
  db.uploads = db.uploads.filter((item) => !files.has(item.file));
  await persist();
  await Promise.all([...files].map((file) => unlink(path.join(UPLOADS, file)).catch((failure) => {
    if (failure.code !== 'ENOENT') console.error('Não foi possível limpar upload abandonado', file, failure);
  })));
}

function json(res, status, value, headers = {}) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(body);
}

function error(res, status, message, code = 'ERRO') {
  json(res, status, { erro: message, codigo: code });
}

async function readBody(req, limit = MAX_JSON) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      const failure = new Error('O corpo da requisição é grande demais.');
      failure.status = 413;
      throw failure;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  const body = await readBody(req);
  if (!body.length) return {};
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    const failure = new Error('JSON inválido.');
    failure.status = 400;
    throw failure;
  }
}

function visitorId(req) {
  const id = parseCookies(req.headers.cookie)[VISITOR_COOKIE];
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id || '') ? id : null;
}

function ensureVisitor(req) {
  const existing = visitorId(req);
  if (existing) return { id: existing, header: null };
  const id = randomUUID();
  return {
    id,
    header: `${VISITOR_COOKIE}=${id}; Path=${BASE}; HttpOnly; SameSite=Lax; Max-Age=31536000`
  };
}

function ownerOf(item) {
  return item.ownerId || item.userId || null;
}

function cleanText(value, maximum, fallback = '') {
  const result = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maximum);
  return result || fallback;
}

function legacyAuthor() {
  return 'Comunidade';
}

function stickerView(sticker, viewerId) {
  return {
    id: sticker.id,
    titulo: sticker.title,
    autor: sticker.author || legacyAuthor(sticker),
    mediaUrl: sticker.mediaUrl,
    coverUrl: sticker.coverUrl,
    mediaType: sticker.mediaType,
    som: sticker.hasSound,
    segundos: sticker.duration,
    quando: sticker.createdAt,
    meu: ownerOf(sticker) === viewerId
  };
}

function verifyOrigin(req, res) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return true;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    if (new URL(origin).host === req.headers.host) return true;
  } catch {}
  error(res, 403, 'Origem da requisição não permitida.', 'ORIGEM_INVALIDA');
  return false;
}

async function api(req, res, url) {
  const route = url.pathname.slice(`${BASE}/api`.length) || '/';

  if (req.method === 'GET' && route === '/figurinhas') {
    const visitor = ensureVisitor(req);
    const query = cleanText(url.searchParams.get('q'), 80).toLocaleLowerCase('pt-BR');
    let items = db.stickers
      .filter((item) => item.status === 'aprovada' && item.kind !== 'pessoal')
      .sort((a, b) => b.createdAt - a.createdAt);
    if (query) {
      items = items.filter((item) => `${item.title} ${item.author || legacyAuthor(item)}`.toLocaleLowerCase('pt-BR').includes(query));
    }
    return json(res, 200, { itens: items.map((item) => stickerView(item, visitor.id)) }, visitor.header ? { 'Set-Cookie': visitor.header } : {});
  }

  if (req.method === 'POST' && route === '/upload') {
    const visitor = ensureVisitor(req);
    const type = String(req.headers['x-file-type'] || '').toLowerCase();
    const extension = MEDIA_TYPES.get(type);
    if (!extension) return error(res, 415, 'Use uma imagem JPG, PNG ou WebP, ou um vídeo MP4, WebM ou MOV.');
    const announced = Number(req.headers['content-length'] || 0);
    if (announced > MAX_UPLOAD) return error(res, 413, 'O limite do arquivo é 60 MB.');
    const contents = await readBody(req, MAX_UPLOAD);
    if (!contents.length) return error(res, 400, 'O arquivo está vazio.');
    if (!isMediaContent(contents, type)) return error(res, 415, 'O conteúdo do arquivo não corresponde ao tipo de imagem ou vídeo informado.');
    const id = randomUUID();
    const file = `${id}${extension}`;
    await writeFile(path.join(UPLOADS, file), contents, { flag: 'wx', mode: 0o600 });
    db.uploads.push({ id, file, ownerId: visitor.id, mediaType: type, createdAt: Date.now() });
    await persist();
    return json(res, 201, {
      id,
      nome: safeFileName(req.headers['x-file-name']),
      mediaType: type,
      url: `${BASE}/media/${file}`
    }, visitor.header ? { 'Set-Cookie': visitor.header } : {});
  }

  if (req.method === 'POST' && route === '/figurinhas') {
    const visitor = ensureVisitor(req);
    const body = await readJson(req);
    const mediaUrl = String(body.mediaUrl || '');
    const mediaType = String(body.mediaType || '');
    if (!mediaUrl.startsWith(`${BASE}/media/`) || !MEDIA_TYPES.has(mediaType)) {
      return error(res, 400, 'Envie primeiro um arquivo válido.');
    }
    const mediaFile = path.basename(mediaUrl);
    const upload = db.uploads.find((item) => item.file === mediaFile && ownerOf(item) === visitor.id);
    if (!upload || upload.mediaType !== mediaType || !existsSync(path.join(UPLOADS, mediaFile))) {
      return error(res, 400, 'O arquivo enviado não foi encontrado neste navegador.');
    }
    const id = randomUUID().replaceAll('-', '').slice(0, 16);
    let coverUrl = null;
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.cover || ''));
    if (match) {
      const cover = Buffer.from(match[2], 'base64');
      const coverType = `image/${match[1]}`;
      if (cover.length <= 1_000_000 && isMediaContent(cover, coverType)) {
        const extension = match[1] === 'jpeg' ? 'jpg' : match[1];
        const coverFile = `${id}.cover.${extension}`;
        await writeFile(path.join(UPLOADS, coverFile), cover, { mode: 0o600 });
        coverUrl = `${BASE}/media/${coverFile}`;
      }
    }
    const sticker = {
      id,
      ownerId: visitor.id,
      author: cleanText(body.autor, 30, 'Comunidade').replace(/^@+/, ''),
      title: cleanText(body.titulo, 60, 'Sem título'),
      mediaUrl,
      coverUrl,
      mediaType,
      hasSound: Boolean(body.som) && mediaType.startsWith('video/'),
      duration: Math.max(0, Math.min(15, Number(body.duracao) || 0)),
      status: 'aprovada',
      kind: 'hub',
      createdAt: Date.now()
    };
    db.stickers.push(sticker);
    await persist();
    return json(res, 201, { item: stickerView(sticker, visitor.id) }, visitor.header ? { 'Set-Cookie': visitor.header } : {});
  }

  const deleteMatch = /^\/figurinhas\/([a-f0-9]{16})$/.exec(route);
  if (req.method === 'DELETE' && deleteMatch) {
    const viewerId = visitorId(req);
    if (!viewerId) return error(res, 403, 'Este navegador não é o dono da figurinha.');
    const index = db.stickers.findIndex((item) => item.id === deleteMatch[1]);
    if (index < 0) return error(res, 404, 'Figurinha não encontrada.');
    const removed = db.stickers[index];
    if (ownerOf(removed) !== viewerId) return error(res, 403, 'Você só pode apagar figurinhas enviadas neste navegador.');
    db.stickers.splice(index, 1);
    const mediaStillUsed = db.stickers.some((item) => item.mediaUrl === removed.mediaUrl);
    if (!mediaStillUsed) db.uploads = db.uploads.filter((item) => item.file !== path.basename(removed.mediaUrl));
    await persist();
    const files = [removed.coverUrl, mediaStillUsed ? null : removed.mediaUrl]
      .filter(Boolean)
      .map((item) => path.join(UPLOADS, path.basename(item)));
    await Promise.all(files.map((file) => unlink(file).catch((failure) => {
      if (failure.code !== 'ENOENT') console.error('Não foi possível apagar', file, failure);
    })));
    return json(res, 200, { ok: true });
  }

  return error(res, 404, 'Rota de API não encontrada.');
}

const MIME = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.mp4', 'video/mp4'],
  ['.webm', 'video/webm'],
  ['.mov', 'video/quicktime']
]);

async function sendFile(req, res, file, cache = false) {
  const info = await stat(file);
  const type = MIME.get(path.extname(file).toLowerCase()) || 'application/octet-stream';
  const headers = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cache ? 'public, max-age=3600' : 'no-cache',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY'
  };
  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    let start;
    let end;
    if (match && match[1]) {
      start = Number(match[1]);
      end = match[2] ? Number(match[2]) : info.size - 1;
    } else if (match && match[2]) {
      const length = Number(match[2]);
      start = Math.max(0, info.size - length);
      end = info.size - 1;
    }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= info.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${info.size}` });
      return res.end();
    }
    end = Math.min(end, info.size - 1);
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${info.size}`, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'Content-Length': info.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}

async function handler(req, res) {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/') {
      res.writeHead(302, { Location: `${BASE}/` });
      return res.end();
    }
    if (url.pathname !== BASE && !url.pathname.startsWith(`${BASE}/`)) return error(res, 404, 'Página não encontrada.');
    if (!verifyOrigin(req, res)) return;
    if (url.pathname === `${BASE}/api` || url.pathname.startsWith(`${BASE}/api/`)) return await api(req, res, url);

    if (url.pathname.startsWith(`${BASE}/media/`)) {
      const fileName = path.basename(url.pathname);
      const file = path.join(UPLOADS, fileName);
      if (!existsSync(file)) return error(res, 404, 'Arquivo não encontrado.');
      const mediaPath = `${BASE}/media/${fileName}`;
      const linked = db.stickers.find((item) => item.mediaUrl === mediaPath || item.coverUrl === mediaPath);
      const uploaded = db.uploads.find((item) => item.file === fileName);
      if (linked?.kind === 'pessoal' && ownerOf(linked) !== visitorId(req)) return error(res, 404, 'Arquivo não encontrado.');
      if (!linked && (!uploaded || ownerOf(uploaded) !== visitorId(req))) return error(res, 404, 'Arquivo não encontrado.');
      return await sendFile(req, res, file, true);
    }

    if (url.pathname.startsWith(`${BASE}/assets/`)) {
      const relative = url.pathname.slice(`${BASE}/`.length);
      const file = path.resolve(PUBLIC, relative);
      if (!file.startsWith(`${path.resolve(PUBLIC)}${path.sep}`) || !existsSync(file)) return error(res, 404, 'Arquivo não encontrado.');
      return await sendFile(req, res, file, true);
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return error(res, 405, 'Método não permitido.');
    return await sendFile(req, res, path.join(PUBLIC, 'index.html'));
  } catch (failure) {
    console.error(failure);
    if (!res.headersSent) error(res, failure.status || 500, failure.status ? failure.message : 'Erro interno do servidor.');
    else res.destroy();
  }
}

await loadDb();
await cleanupAbandonedUploads();
setInterval(() => cleanupAbandonedUploads().catch((failure) => console.error('Falha na limpeza de uploads:', failure)), 15 * 60 * 1000).unref();
const server = http.createServer(handler);
server.listen(PORT, HOST, () => {
  const address = HOST === '0.0.0.0' ? '<IP-DESTE-COMPUTADOR>' : HOST;
  console.log(`Hub de Figurinhas: http://${address}:${PORT}${BASE}/`);
  console.log('Acesso gratuito e sem login.');
});

export { handler, server };
