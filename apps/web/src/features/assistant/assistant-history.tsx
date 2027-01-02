'use client';
import { useEffect, useState } from 'react';
import { Activity, ChevronRight, MessageCircle, Plus } from 'lucide-react';
import { sports } from '../activities/types';
import type { Entry } from './conversation-list';

type History = {
  general: Pick<Entry, 'message' | 'createdAt'> | null;
  items: Entry[];
  total: number;
  page: number;
};

const timestamp = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
  timeStyle: 'short',
});

const localDay = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
});
const localTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  timeStyle: 'short',
});
function lastMessage(value: string) {
  const when = new Date(value);
  const now = Date.now();
  const day = localDay.format(when);
  if (day === localDay.format(now)) return 'Hoje, ' + localTime.format(when);
  if (day === localDay.format(now - 86400000))
    return 'Ontem, ' + localTime.format(when);
  return timestamp.format(when);
}

export function AssistantHistory({
  athleteId,
  start,
  resume,
}: {
  athleteId: string;
  start: () => void;
  resume: (activity?: Entry['activity']) => void;
}) {
  const [data, setData] = useState<History>();
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const response = await fetch(
          '/api/athletes/' +
            encodeURIComponent(athleteId) +
            '/assistant-history?page=' +
            page,
          { cache: 'no-store', signal },
        );
        if (!response.ok) throw new Error();
        const result: History = await response.json();
        if (!signal.aborted) setData(result);
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [athleteId, page, attempt]);
  return (
    <section className="assistant-picker assistant-selection assistant-inbox">
      <button className="button primary-button" onClick={start}>
        <Plus size={16} aria-hidden />
        Nova conversa
      </button>
      <h3>Histórico de conversas</h3>
      <div className="assistant-results" key={page}>
        {failed ? (
          <div role="alert">
            <p>Não foi possível carregar as conversas.</p>
            <button
              className="button"
              onClick={() => {
                setFailed(false);
                setAttempt((v) => v + 1);
              }}
            >
              Tentar novamente
            </button>
          </div>
        ) : !data ? (
          <p role="status">Carregando conversas…</p>
        ) : (
          <>
            {data.general && (
              <button className="assistant-option" onClick={() => resume()}>
                <MessageCircle size={18} aria-hidden />
                <span>
                  <strong>Conversa geral</strong>
                  <span>{data.general.message}</span>
                  <small>{lastMessage(data.general.createdAt)}</small>
                </span>
                <ChevronRight size={16} aria-hidden />
              </button>
            )}
            {!data.total && !data.general && (
              <p>
                Nenhuma conversa ainda. Escolha “Nova conversa” para começar.
              </p>
            )}
            {data.items.map(
              ({ activity, message, createdAt, questionCount }) => (
                <button
                  className="assistant-option"
                  key={activity.id}
                  onClick={() => resume(activity)}
                >
                  <Activity size={18} aria-hidden />
                  <span>
                    <strong>
                      {activity.name || sports[activity.sport]} ·{' '}
                      {timestamp.format(new Date(activity.startedAt))}
                      {activity.isSynthetic && ' · Teste'}
                    </strong>
                    <span>{message}</span>
                    <small>
                      {questionCount}{' '}
                      {questionCount === 1 ? 'pergunta' : 'perguntas'} ·{' '}
                      {lastMessage(createdAt)}
                    </small>
                  </span>
                  <ChevronRight size={16} aria-hidden />
                </button>
              ),
            )}
          </>
        )}
      </div>
      {data && data.total > 5 && (
        <div className="assistant-pages">
          <small role="status">
            {data.page} de {Math.ceil(data.total / 5)}
          </small>
          {[-1, 1].map((n) => (
            <button
              key={n}
              className="button"
              disabled={n < 0 ? data.page === 1 : data.page * 5 >= data.total}
              onClick={() => {
                setData(undefined);
                setPage(data.page + n);
              }}
            >
              {n < 0 ? 'Anterior' : 'Próxima'}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
