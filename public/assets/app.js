const BASE = '/figurinhas';
const main = document.querySelector('#main');
const nav = document.querySelector('#nav');
const modalRoot = document.querySelector('#modal');
const SUPPORTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']);
let navigationId = 0;
let pageController = null;
let pageCleanups = [];
let modalController = null;

function element(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key in node && key !== 'form') node[key] = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function setMain(...children) {
  main.replaceChildren(...children.flat());
}

function pageLink(path, text, className = '') {
  return element('a', { href: BASE + path, text, class: className, 'data-link': '' });
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'data desconhecida' : date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

async function api(route, { json, headers = {}, ...options } = {}) {
  const init = { ...options, headers: { ...headers } };
  if (json !== undefined) {
    init.method ??= 'POST';
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(json);
  }
  const response = await fetch(`${BASE}/api${route}`, init);
  const contentType = response.headers.get('content-type') || '';
  const body = response.status === 204
    ? null
    : contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : await response.text().catch(() => '');
  if (!response.ok) {
    const failure = new Error(body?.erro || `A requisição falhou (${response.status}).`);
    failure.status = response.status;
    throw failure;
  }
  return body;
}

function beginPage() {
  pageController?.abort();
  for (const cleanup of pageCleanups.splice(0)) {
    try { cleanup(); } catch (failure) { console.error(failure); }
  }
  pageController = new AbortController();
  return { id: ++navigationId, signal: pageController.signal };
}

function onCleanup(callback) {
  pageCleanups.push(callback);
}

function current(scope) {
  return scope.id === navigationId && !scope.signal.aborted;
}

function go(path, { replace = false } = {}) {
  const target = String(path || '/');
  const safe = target.startsWith('/') && !target.startsWith('//') ? target : '/';
  history[replace ? 'replaceState' : 'pushState'](null, '', BASE + safe);
  route();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function renderNav(path) {
  nav.replaceChildren(
    pageLink('/', 'Galeria', path === '/' ? 'ativo' : ''),
    pageLink('/criar', 'Criar figurinha', path === '/criar' ? 'ativo' : '')
  );
}

function closeModal() {
  modalController?.abort();
  modalController = null;
  modalRoot.replaceChildren();
  document.body.style.overflow = '';
}

function openMedia(item) {
  closeModal();
  const controller = new AbortController();
  modalController = controller;
  const close = () => { if (modalController === controller) closeModal(); };
  const content = item.mediaType.startsWith('video/')
    ? element('video', { src: item.mediaUrl, controls: true, autoplay: true, playsInline: true })
    : element('img', { src: item.mediaUrl, alt: item.titulo });
  const box = element('div', { class: 'modal-caixa', role: 'dialog', 'aria-modal': 'true', 'aria-label': item.titulo },
    element('div', { class: 'modal-topo' },
      element('div', {}, element('b', { text: item.titulo }), element('small', { text: `por @${item.autor}` })),
      element('button', { type: 'button', text: 'Fechar ✕', onclick: close })
    ),
    content
  );
  const background = element('div', { class: 'modal-fundo', onclick: (event) => { if (event.target === background) close(); } }, box);
  modalRoot.append(background);
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); }, { signal: controller.signal });
  box.querySelector('button').focus();
}

function stickerCard(item, scope) {
  const card = element('li', { class: 'cartao' });
  const cover = element('button', { class: 'capa', type: 'button', 'aria-label': `Abrir ${item.titulo}`, onclick: () => openMedia(item) });
  if (item.coverUrl) cover.append(element('img', { src: item.coverUrl, alt: '', loading: 'lazy' }));
  else cover.append(element('span', { class: 'sem-capa', text: item.mediaType.startsWith('video/') ? '🎬' : '🖼️' }));
  if (item.som) cover.append(element('span', { class: 'som', text: '🔊' }));
  const info = element('div', { class: 'cartao-info' },
    element('b', { text: item.titulo }),
    element('span', { text: `por @${item.autor}` }),
    element('small', { text: formatDate(item.quando) })
  );
  if (item.meu) {
    info.append(element('button', { type: 'button', class: 'perigo', text: 'Apagar meu upload', onclick: async () => {
      if (!confirm('Apagar esta figurinha do hub?')) return;
      try {
        await api(`/figurinhas/${item.id}`, { method: 'DELETE', signal: scope.signal });
        if (current(scope)) card.remove();
      } catch (failure) {
        if (failure.name !== 'AbortError') alert(failure.message);
      }
    }}));
  }
  card.append(cover, info);
  return card;
}

async function galleryPage(scope) {
  document.title = 'Hub de Figurinhas · Grátis e sem login';
  const hero = element('section', { class: 'hero' },
    element('span', { class: 'gratuito', text: '100% gratuito · sem login' }),
    element('h1', { text: 'Hub de figurinhas da comunidade' }),
    element('p', { class: 'sub', text: 'Encontre figurinhas, veja as criações da comunidade e publique as suas usando uma imagem ou um vídeo.' }),
    pageLink('/criar', '＋ Criar minha figurinha', 'botao primario')
  );
  const search = element('input', { type: 'search', placeholder: 'Procurar por título ou autor…', 'aria-label': 'Procurar figurinha' });
  const list = element('ul', { class: 'grade' });
  const status = element('div', { class: 'estado', text: 'Carregando…' });
  setMain(hero, element('div', { class: 'busca' }, search), status, list);
  let searchVersion = 0;
  let timer = null;
  onCleanup(() => clearTimeout(timer));

  async function load(query = '') {
    const version = ++searchVersion;
    status.hidden = false;
    status.textContent = 'Carregando…';
    list.replaceChildren();
    try {
      const result = await api(`/figurinhas${query ? `?q=${encodeURIComponent(query)}` : ''}`, { signal: scope.signal });
      if (!current(scope) || version !== searchVersion) return;
      for (const item of result.itens) list.append(stickerCard(item, scope));
      status.textContent = result.itens.length ? '' : query ? 'Nenhuma figurinha encontrada.' : 'O hub ainda está vazio. Envie a primeira figurinha.';
      status.hidden = Boolean(result.itens.length);
    } catch (failure) {
      if (failure.name === 'AbortError') return;
      status.hidden = false;
      status.textContent = failure.message;
    }
  }

  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => load(search.value.trim()), 250);
  }, { signal: scope.signal });
  await load();
}

function mediaTypeForFile(file) {
  if (SUPPORTED_TYPES.has(file.type)) return file.type;
  const extension = file.name.toLowerCase().split('.').pop();
  return ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' })[extension] || '';
}

function uploadFile(file, mediaType, signal, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    const finish = () => signal.removeEventListener('abort', abort);
    signal.addEventListener('abort', abort, { once: true });
    xhr.open('POST', `${BASE}/api/upload`);
    xhr.setRequestHeader('X-File-Name', file.name);
    xhr.setRequestHeader('X-File-Type', mediaType);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
    };
    xhr.onload = () => {
      finish();
      let result = null;
      try { result = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(result);
      else reject(Object.assign(new Error(result?.erro || 'Não foi possível enviar o arquivo.'), { status: xhr.status }));
    };
    xhr.onerror = () => { finish(); reject(new Error('A conexão falhou durante o envio.')); };
    xhr.onabort = () => { finish(); reject(new DOMException('Operação cancelada.', 'AbortError')); };
    xhr.send(file);
  });
}

function captureCover(media) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const context = canvas.getContext('2d');
  const width = media.videoWidth || media.naturalWidth;
  const height = media.videoHeight || media.naturalHeight;
  if (!context || !width || !height) return '';
  const scale = Math.max(512 / width, 512 / height);
  const drawnWidth = width * scale;
  const drawnHeight = height * scale;
  context.drawImage(media, (512 - drawnWidth) / 2, (512 - drawnHeight) / 2, drawnWidth, drawnHeight);
  return canvas.toDataURL('image/jpeg', 0.86);
}

function creatorPage(scope) {
  document.title = 'Criar figurinha grátis · Hub de Figurinhas';
  const preview = element('div', { class: 'previa' }, element('span', { text: 'Escolha uma imagem ou um vídeo' }));
  const fileInput = element('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime', required: true });
  const titleInput = element('input', { type: 'text', maxLength: 60, placeholder: 'Ex.: reação surpresa' });
  const authorInput = element('input', { type: 'text', maxLength: 30, placeholder: 'Seu nome ou @ (opcional)', value: localStorage.getItem('figurinhas-autor') || '' });
  const soundInput = element('input', { type: 'checkbox', checked: true });
  const submit = element('button', { class: 'primario', type: 'submit', text: 'Publicar gratuitamente no hub' });
  const message = element('div', { class: 'msg', role: 'status' });
  const form = element('form', { class: 'controles painel' },
    element('label', { class: 'arquivo' }, 'Escolher imagem ou vídeo de até 60 MB', fileInput),
    element('label', {}, 'Título', titleInput),
    element('label', {}, 'Crédito do autor', authorInput),
    element('label', { class: 'linha' }, soundInput, 'Indicar que o vídeo tem som'),
    element('div', { class: 'aviso', text: 'Ao publicar, a figurinha ficará visível para qualquer pessoa neste hub. Não é necessário criar conta e nada será cobrado.' }),
    submit,
    message
  );
  setMain(
    element('span', { class: 'gratuito', text: 'Grátis · sem cadastro' }),
    element('h1', { text: 'Crie e publique sua figurinha' }),
    element('p', { class: 'sub', text: 'Escolha um arquivo do aparelho, confira a prévia e publique. Você poderá apagar o upload depois usando este mesmo navegador.' }),
    element('div', { class: 'editor' }, preview, form)
  );

  let file = null;
  let media = null;
  let mediaType = '';
  let objectUrl = null;
  onCleanup(() => { if (objectUrl) URL.revokeObjectURL(objectUrl); });

  fileInput.addEventListener('change', () => {
    file = fileInput.files?.[0] || null;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    media = null;
    mediaType = '';
    preview.replaceChildren(element('span', { text: 'Carregando prévia…' }));
    message.textContent = '';
    if (!file) return;
    if (file.size > 60 * 1024 * 1024) {
      message.className = 'msg erro';
      message.textContent = 'O limite é 60 MB.';
      fileInput.value = '';
      file = null;
      return;
    }
    mediaType = mediaTypeForFile(file);
    if (!mediaType) {
      message.className = 'msg erro';
      message.textContent = 'Use JPG, PNG, WebP, MP4, WebM ou MOV.';
      fileInput.value = '';
      file = null;
      return;
    }
    objectUrl = URL.createObjectURL(file);
    if (mediaType.startsWith('video/')) {
      media = element('video', { src: objectUrl, controls: true, muted: true, playsInline: true });
      soundInput.checked = true;
      soundInput.disabled = false;
    } else {
      media = element('img', { src: objectUrl, alt: 'Prévia do arquivo' });
      soundInput.checked = false;
      soundInput.disabled = true;
    }
    media.addEventListener('error', () => {
      message.className = 'msg erro';
      message.textContent = 'O navegador não conseguiu abrir esse arquivo.';
    }, { once: true, signal: scope.signal });
    preview.replaceChildren(media);
  }, { signal: scope.signal });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!file || !media || !mediaType) {
      message.className = 'msg erro';
      message.textContent = 'Escolha um arquivo primeiro.';
      return;
    }
    submit.disabled = true;
    message.className = 'msg';
    try {
      message.textContent = 'Enviando… 0%';
      const uploaded = await uploadFile(file, mediaType, scope.signal, (percent) => {
        if (current(scope)) message.textContent = `Enviando… ${percent}%`;
      });
      if (!current(scope)) return;
      message.textContent = 'Publicando no hub…';
      const author = authorInput.value.trim();
      if (author) localStorage.setItem('figurinhas-autor', author);
      await api('/figurinhas', {
        json: {
          titulo: titleInput.value,
          autor: author,
          mediaUrl: uploaded.url,
          mediaType: uploaded.mediaType,
          cover: captureCover(media),
          som: soundInput.checked,
          duracao: mediaType.startsWith('video/') ? Math.min(15, Number(media.duration) || 0) : 0
        },
        signal: scope.signal
      });
      if (!current(scope)) return;
      message.className = 'msg ok';
      message.textContent = 'Publicado gratuitamente! Abrindo a galeria…';
      setTimeout(() => { if (current(scope)) go('/'); }, 700);
    } catch (failure) {
      if (failure.name !== 'AbortError') {
        message.className = 'msg erro';
        message.textContent = failure.message;
        submit.disabled = false;
      }
    }
  }, { signal: scope.signal });
}

function legalPage(type) {
  const privacy = type === 'privacidade';
  document.title = `${privacy ? 'Privacidade' : 'Termos'} · Hub de Figurinhas`;
  const article = element('article', { class: 'texto painel' },
    element('h1', { text: privacy ? 'Privacidade' : 'Termos de uso local' }),
    element('p', { text: privacy
      ? 'Não há login. Um identificador anônimo fica em cookie somente para permitir que este navegador apague as próprias figurinhas. Os arquivos ficam em data/uploads e os metadados em data/db.json.'
      : 'O hub é gratuito. Envie somente conteúdo que você pode compartilhar. Esta versão local não publica no WhatsApp, não converte para o formato de sticker e não processa pagamentos.' }),
    element('p', { text: 'Para apagar todos os dados, pare o servidor e remova data/db.json e os arquivos de data/uploads.' })
  );
  setMain(article);
}

function notFoundPage() {
  document.title = 'Página não encontrada · Hub de Figurinhas';
  setMain(element('div', { class: 'painel' }, element('h1', { text: 'Página não encontrada' }), pageLink('/', 'Voltar para a galeria', 'botao')));
}

async function route() {
  closeModal();
  const scope = beginPage();
  const relative = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : '/';
  const path = relative.replace(/\/+$/, '') || '/';
  renderNav(path);
  try {
    if (path === '/') await galleryPage(scope);
    else if (path === '/criar') creatorPage(scope);
    else if (path === '/privacidade') legalPage('privacidade');
    else if (path === '/termos') legalPage('termos');
    else notFoundPage();
  } catch (failure) {
    if (failure.name !== 'AbortError' && current(scope)) {
      console.error(failure);
      setMain(element('div', { class: 'estado', text: failure.message || 'A página falhou.' }));
    }
  }
  if (current(scope)) main.focus({ preventScroll: true });
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[data-link]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.download) return;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin || (!url.pathname.startsWith(`${BASE}/`) && url.pathname !== BASE)) return;
  event.preventDefault();
  history.pushState(null, '', url.pathname + url.search + url.hash);
  route();
  window.scrollTo({ top: 0, behavior: 'auto' });
});
window.addEventListener('popstate', route);
route();
