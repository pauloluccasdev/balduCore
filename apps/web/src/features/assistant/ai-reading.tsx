'use client';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Sparkles,
  ArrowUpRight,
  CircleAlert,
  RotateCcw,
} from 'lucide-react';
import Link from 'next/link';
import {
  identify,
  questions,
  topicSummary,
  type TopicCount,
} from './local-reading';
import { mutate } from '../../lib/client-api';

import { Evidence, type Reading } from './evidence';

type Turn = Partial<Reading> & {
  id?: string;
  createdAt?: string;
  outdated?: boolean;
  requestId?: string;
  message: string;
  provider?: string;
  error?: string;
};
export function AIReading({
  activityId,
  athleteId,
  eligible,
  activityLabel,
  href,
  panel,
  onSaved,
}: {
  activityId: string;
  athleteId: string;
  eligible: boolean;
  onSaved?: () => void;
} & (
  | { panel: true; activityLabel?: never; href?: never }
  | { panel?: false; activityLabel: React.ReactNode; href: string }
)) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const history = useRef<HTMLDivElement>(null);
  const [topics, setTopics] = useState<TopicCount[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const anchor = useRef<number | null>(null);
  const endpoint =
    '/api/activities/' + activityId + '/analysis/assistant-history';
  async function load(url: string, signal?: AbortSignal) {
    try {
      const response = await fetch(url, { cache: 'no-store', signal });
      if (!response.ok) throw new Error();
      const data: { items: Turn[]; topics: TopicCount[]; hasMore: boolean } =
        await response.json();
      if (signal?.aborted) return;
      if (!signal && history.current)
        anchor.current =
          history.current.scrollHeight - history.current.scrollTop;
      setTurns((t) => (signal ? data.items : [...data.items, ...t]));
      setTopics(data.topics);
      setMore(data.hasMore);
      setLoadError(false);
    } catch {
      if (!signal?.aborted) setLoadError(true);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(endpoint, controller.signal);
    return () => controller.abort();
  }, [endpoint, reload]);
  useEffect(() => {
    if (anchor.current !== null && history.current) {
      history.current.scrollTop = history.current.scrollHeight - anchor.current;
      anchor.current = null;
      return;
    }
    if (history.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [turns]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(
    message: string,
    requestId: string = crypto.randomUUID(),
  ) {
    if (busy || loading || !message.trim()) return;
    const topic = identify(message);
    setDraft('');
    if (!topic) {
      setTurns((t) => [
        ...t,
        {
          message,
          answer:
            'Posso resumir o treino ou consultar ritmo, frequência cardíaca, cadência média e recuperação.',
        },
      ]);
      return;
    }
    setTurns((t) => [
      ...t.filter((turn) => turn.requestId !== requestId),
      { message, requestId },
    ]);
    setBusy(true);
    try {
      const external = eligible && topic !== 'summary';
      const reply: Turn = await mutate(
        '/activities/' + activityId + '/analysis/assistant-review',
        'POST',
        { topic, message, requestId, local: !external },
      );
      setTurns((t) => [...t.slice(0, -1), reply]);
      onSaved?.();
      setTopics((previous) => [
        ...previous.filter((t) => t.topic !== topic),
        {
          topic,
          _count: (previous.find((t) => t.topic === topic)?._count ?? 0) + 1,
        },
      ]);
    } catch (err) {
      setTurns((t) => [
        ...t.slice(0, -1),
        {
          message,
          requestId,
          error:
            err instanceof TypeError
              ? 'Verifique sua conexão e tente novamente.'
              : err instanceof Error
                ? err.message
                : 'Não foi possível consultar o assistente.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id="assistente" className="card activity-conversation">
      {!panel && (
        <>
          <header className="agent-head">
            <h2>
              <Sparkles size={20} aria-hidden />
              Assistente do treinador
            </h2>
            <Link href={href}>
              Ver detalhes <ArrowUpRight size={15} aria-hidden />
            </Link>
          </header>
          <div className="agent-context">{activityLabel}</div>
          {topics.length > 0 && (
            <div className="consultation-summary">
              <div>
                <strong>Pesquisas deste treino</strong>
                <p>{topicSummary(topics)}</p>
              </div>
              <Link href={'/alunos/' + athleteId + '?secao=pesquisas'}>
                Histórico do aluno
              </Link>
            </div>
          )}
        </>
      )}
      {loading && <p role="status">Carregando histórico…</p>}
      {loadError && (
        <p role="alert">
          Falha ao carregar o histórico.{' '}
          <button
            className="button"
            disabled={loading || busy}
            onClick={() => {
              setLoading(true);
              setReload((v) => v + 1);
            }}
          >
            Recarregar
          </button>
        </p>
      )}
      {!turns.length && !loading && !loadError && (
        <div className="agent-welcome">
          <h3>O que você quer investigar?</h3>
          <p>
            {eligible
              ? 'OpenAI · Atividade de teste. O resumo usa os registros locais.'
              : 'Leitura local · Somente os registros deste treino.'}
          </p>
        </div>
      )}
      <div
        ref={history}
        className="chat-history"
        role="log"
        aria-label="Conversa"
      >
        {more && (
          <button
            className="button"
            disabled={loading || busy}
            onClick={() => {
              setLoading(true);
              void load(endpoint + '?before=' + turns[0].id);
            }}
          >
            Ver consultas anteriores
          </button>
        )}
        {turns.map((t, i) => (
          <div key={t.id ?? i}>
            <p className="coach-question">{t.message}</p>
            {t.error ? (
              <div className="consultation-error">
                <CircleAlert size={18} aria-hidden />
                <div role="alert">
                  <strong>Consulta não concluída</strong>
                  <p>{t.error}</p>
                </div>
                <button
                  className="button"
                  disabled={busy || loading}
                  onClick={() => void send(t.message, t.requestId)}
                >
                  <RotateCcw size={15} aria-hidden />
                  Tentar novamente
                </button>
              </div>
            ) : (
              <p className="reading-answer">
                {t.provider && (
                  <small>
                    {t.provider}
                    {t.createdAt &&
                      ' · ' +
                        new Date(t.createdAt).toLocaleString('pt-BR', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                          timeZone: 'America/Sao_Paulo',
                        })}
                    {t.outdated && ' · Versão anterior do treino'}
                  </small>
                )}
                {t.answer ?? 'Consultando o assistente…'}
              </p>
            )}
            {t.provider && (
              <Evidence
                reading={t}
                provider={t.provider}
                question={t.message}
              />
            )}
          </div>
        ))}
      </div>
      {!panel && (
        <div className="chat-suggestions">
          {Object.values(questions).map((q) => (
            <button
              className="button"
              disabled={busy || loading}
              key={q}
              onClick={() => void send(q)}
            >
              {q}
            </button>
          ))}
        </div>
      )}
      <form
        className="chat-compose"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <input
          aria-label="Pergunta sobre o treino"
          maxLength={500}
          placeholder="Pergunte sobre o treino…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button
          className="button primary-button"
          disabled={busy || loading || !draft.trim()}
          aria-label="Enviar pergunta"
        >
          <ArrowUp size={18} />
        </button>
      </form>
    </section>
  );
}
