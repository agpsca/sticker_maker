'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '@/lib/client/api';
import type { GalleryResponse, StickerView } from '@/lib/types';

function formatDate(value: number): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'data desconhecida'
    : date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'A operação falhou.';
}

function MediaModal({ item, onClose }: { item: StickerView; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="modal-fundo"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="modal-caixa" role="dialog" aria-modal="true" aria-label={item.titulo}>
        <div className="modal-topo">
          <div>
            <b>{item.titulo}</b>
            <small>por @{item.autor}</small>
          </div>
          <button ref={closeButton} type="button" onClick={onClose}>Fechar ✕</button>
        </div>
        {item.mediaType.startsWith('video/') ? (
          <video src={item.mediaUrl} controls autoPlay playsInline />
        ) : (
          // O arquivo é dinâmico e pode não ter dimensões conhecidas antes do carregamento.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.mediaUrl} alt={item.titulo} />
        )}
      </div>
    </div>
  );
}

function StickerCard({
  item,
  onOpen,
  onDelete,
}: {
  item: StickerView;
  onOpen: () => void;
  onDelete: () => Promise<void>;
}) {
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!window.confirm('Apagar esta figurinha do hub?')) return;
    setDeleting(true);
    try {
      await onDelete();
    } catch (error) {
      window.alert(errorMessage(error));
      setDeleting(false);
    }
  }

  return (
    <li className="cartao">
      <button className="capa" type="button" aria-label={`Abrir ${item.titulo}`} onClick={onOpen}>
        {item.coverUrl ? (
          // As capas são uploads locais servidos por uma rota protegida.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.coverUrl} alt="" loading="lazy" />
        ) : (
          <span className="sem-capa" aria-hidden="true">{item.mediaType.startsWith('video/') ? '🎬' : '🖼️'}</span>
        )}
        {item.som && <span className="som" aria-label="Contém som">🔊</span>}
      </button>
      <div className="cartao-info">
        <b>{item.titulo}</b>
        <span>por @{item.autor}</span>
        <small>{formatDate(item.quando)}</small>
        {item.meu && (
          <button className="perigo" type="button" disabled={deleting} onClick={handleDelete}>
            {deleting ? 'Apagando…' : 'Apagar meu upload'}
          </button>
        )}
      </div>
    </li>
  );
}

export function Gallery() {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<StickerView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<StickerView | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const route = `/figurinhas${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`;
        const result = await apiRequest<GalleryResponse>(route, { signal: controller.signal });
        setItems(result.itens);
      } catch (requestError) {
        if (!(requestError instanceof DOMException && requestError.name === 'AbortError')) {
          setError(errorMessage(requestError));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query ? 250 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  async function deleteItem(item: StickerView): Promise<void> {
    await apiRequest<{ ok: true }>(`/figurinhas/${item.id}`, { method: 'DELETE' });
    setItems((current) => current.filter((candidate) => candidate.id !== item.id));
    if (selected?.id === item.id) setSelected(null);
  }

  const emptyMessage = query.trim()
    ? 'Nenhuma figurinha encontrada.'
    : 'O hub ainda está vazio. Envie a primeira figurinha.';

  return (
    <>
      <section className="hero">
        <span className="gratuito">100% gratuito · sem login</span>
        <h1>Hub de figurinhas da comunidade</h1>
        <p className="sub">Encontre figurinhas, veja as criações da comunidade e publique as suas usando uma imagem ou um vídeo.</p>
        <Link className="botao primario" href="/criar">＋ Criar minha figurinha</Link>
      </section>

      <div className="busca">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Procurar por título ou autor…"
          aria-label="Procurar figurinha"
        />
      </div>

      {loading && <div className="estado">Carregando…</div>}
      {!loading && error && <div className="estado erro" role="alert">{error}</div>}
      {!loading && !error && items.length === 0 && <div className="estado">{emptyMessage}</div>}
      {!error && items.length > 0 && (
        <ul className="grade">
          {items.map((item) => (
            <StickerCard
              key={item.id}
              item={item}
              onOpen={() => setSelected(item)}
              onDelete={() => deleteItem(item)}
            />
          ))}
        </ul>
      )}

      {selected && <MediaModal item={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
