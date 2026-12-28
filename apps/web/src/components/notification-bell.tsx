'use client';
import { Bell, Check, ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { mutate } from '../lib/client-api';
import { sports } from '../features/activities/types';
import { notifyError } from './toast';

type Inbox = {
  total: number;
  page: number;
  latest: { id: string; createdAt: string } | null;
  items: {
    id: string;
    athleteName: string;
    name: string | null;
    sport: string;
    startedAt: string;
    isSynthetic: boolean;
  }[];
};
function ring(context: AudioContext) {
  if (context.state !== 'running') return;
  for (const frequency of [1046, 2093]) {
    const tone = context.createOscillator(),
      gain = context.createGain(),
      now = context.currentTime;
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    tone.connect(gain).connect(context.destination);
    tone.start(now);
    tone.stop(now + 0.7);
  }
}
export function NotificationBell() {
  const dialog = useRef<HTMLDialogElement>(null),
    audio = useRef<AudioContext | null>(null);
  const latest = useRef<Inbox['latest'] | undefined>(undefined);
  const [data, setData] = useState<Inbox | null>(null),
    [page, setPage] = useState(1),
    [revision, refresh] = useState(0),
    [error, setError] = useState(false),
    [saving, setSaving] = useState(false);
  useEffect(() => {
    function unlock() {
      try {
        audio.current ??= new AudioContext();
        void audio.current.resume().catch(() => {});
      } catch {
        /* áudio indisponível neste navegador */
      }
    }
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      void audio.current?.close().catch(() => {});
      audio.current = null;
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch('/api/monitoring/inbox?page=' + page, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) setData(null);
          throw new Error();
        }
        const next: Inbox = await response.json();
        if (controller.signal.aborted) return;
        const previous = latest.current;
        if (
          previous !== undefined &&
          next.latest &&
          (!previous ||
            next.latest.createdAt > previous.createdAt ||
            (next.latest.createdAt === previous.createdAt &&
              next.latest.id > previous.id)) &&
          audio.current
        )
          ring(audio.current);
        latest.current = next.latest;
        setData(next);
        setPage(next.page);
        setError(false);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(poll, 30000);
      }
    }
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [page, revision]);
  async function review(id: string) {
    setSaving(true);
    try {
      await mutate('/monitoring/activities/' + id + '/review', 'PATCH', {});
      refresh((n) => n + 1);
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : 'Não foi possível atualizar.',
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <button
        className="button notification-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-label={`Notificações, ${data?.total ?? 0} atividades para analisar`}
        onClick={() => {
          dialog.current?.showModal();
          setPage(1);
          refresh((n) => n + 1);
        }}
      >
        <Bell size={17} />
        {!!data?.total && <span>{data.total > 99 ? '99+' : data.total}</span>}
      </button>
      <dialog
        ref={dialog}
        className="notification-dialog"
        aria-labelledby="inbox-heading"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="inbox-body">
          <header>
            <h2 id="inbox-heading">
              Atividades para analisar{data ? ' · ' + data.total : ''}
            </h2>
            <button
              type="button"
              className="button"
              aria-label="Fechar notificações"
              onClick={() => dialog.current?.close()}
            >
              <X size={16} />
            </button>
          </header>
          {error && (
            <p role="alert">Não foi possível atualizar as notificações.</p>
          )}
          {!data && !error && <p role="status">Carregando…</p>}
          {!error && data?.total === 0 && (
            <p className="inbox-empty-message" role="status">
              Nenhuma atividade pendente de análise.
            </p>
          )}
          {!!data?.items.length && (
            <ul>
              {data?.items.map((item) => (
                <li key={item.id}>
                  <Link
                    className="inbox-training"
                    href={`/analise-esportiva/${item.id}`}
                    onClick={() => dialog.current?.close()}
                    aria-label={`Analisar ${item.name || sports[item.sport] || 'atividade'} de ${item.athleteName}`}
                  >
                    <span>
                      <strong>
                        {item.name || sports[item.sport] || 'Atividade'}
                      </strong>
                      <small>
                        {item.athleteName} ·{' '}
                        {new Date(item.startedAt).toLocaleString('pt-BR', {
                          timeZone: 'America/Sao_Paulo',
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {item.isSynthetic && ' · Teste'}
                      </small>
                    </span>
                    <span className="inbox-analyze">
                      Analisar <ChevronRight size={15} />
                    </span>
                  </Link>
                  <button
                    type="button"
                    className="button inbox-review"
                    title="Marcar como analisada"
                    aria-label={`Marcar como analisada: ${item.name || sports[item.sport]} de ${item.athleteName}`}
                    disabled={saving}
                    onClick={() => void review(item.id)}
                  >
                    <Check size={17} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {data && data.total > 5 && (
            <nav aria-label="Páginas de atividades pendentes">
              <button
                className="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Anterior
              </button>
              <span>
                {data.page} de {Math.ceil(data.total / 5)}
              </span>
              <button
                className="button"
                disabled={page * 5 >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Próxima
              </button>
            </nav>
          )}
          {data && data.total > 0 && (
            <footer>
              <Link
                className="inbox-all"
                href="/monitoramento"
                onClick={() => dialog.current?.close()}
              >
                Ver todas as notificações
              </Link>
            </footer>
          )}
        </div>
      </dialog>
    </>
  );
}
