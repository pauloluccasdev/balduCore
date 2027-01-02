'use client';
import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronUp,
  History,
  CircleAlert,
  RotateCcw,
} from 'lucide-react';
import type { ChartFocus } from '../analysis/types';
import {
  recentQuestions,
  rankQuestions,
  questionKey,
} from './question-suggestions';
import { identify, questions } from './local-reading';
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
function RecentQuestions({
  turns,
  reuse,
  review,
}: {
  turns: Turn[];
  reuse: (message: string) => void;
  review: (id?: string) => void;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    function dismiss(e: Event) {
      if (!panel.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('focusin', dismiss, true);
    };
  }, [open]);
  return (
    <div
      className="recent-questions"
      ref={panel}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="recent-trigger"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <History size={16} aria-hidden /> Recentes{' '}
        <ChevronUp size={14} aria-hidden />
      </button>
      <div
        id={id}
        hidden={!open}
        className="recent-popover"
        role="group"
        aria-label="Perguntas recentes"
      >
        <p>Selecione para editar ou reveja a resposta salva.</p>
        {turns.slice(0, 3).map((turn) => (
          <div key={turn.id}>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                reuse(turn.message);
              }}
              aria-label={'Usar pergunta ' + turn.message}
            >
              {turn.message}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                review(turn.id);
              }}
              aria-label={'Rever resposta de ' + turn.message}
            >
              Rever
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
type Overview = { summary: string; synthetic: boolean; canAsk: boolean };
export function AIReading({
  chart,
  activityId,
  athleteId,
  eligible,
  initialDraft = '',
  section,
  onSaved,
}: {
  chart?: ChartFocus;
  activityId?: string;
  athleteId: string;
  eligible: boolean;
  initialDraft?: string;
  section?: string;
  onSaved?: () => void;
}) {
  const general = !activityId;
  const [overview, setOverview] = useState<Overview>();
  const [contextual, setContextual] = useState(false);
  const [useAI, setUseAI] = useState(true);
  const [turns, setTurns] = useState<Turn[]>([]);
  const history = useRef<HTMLDivElement>(null);

  const [topics, setTopics] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const anchor = useRef<number | null>(null);
  const generalPath = '/athletes/' + athleteId + '/assistant';
  const endpoint = general
    ? '/api' + generalPath
    : '/api/activities/' + activityId + '/analysis/assistant-history';
  async function load(url: string, signal?: AbortSignal) {
    try {
      const response = await fetch(url, { cache: 'no-store', signal });
      if (!response.ok) throw new Error();
      const data: {
        items: Turn[];
        hasMore: boolean;
        contextual?: boolean;
        recentTopics?: string[];
      } & Partial<Overview> = await response.json();
      if (signal?.aborted) return;
      setContextual(!!data.contextual);
      if (signal) setTopics(data.recentTopics ?? []);
      if (!signal && history.current)
        anchor.current =
          history.current.scrollHeight - history.current.scrollTop;
      setTurns((t) => (signal ? data.items : [...data.items, ...t]));
      if (data.summary !== undefined)
        setOverview({
          summary: data.summary,
          canAsk: !!data.canAsk,
          synthetic: !!data.synthetic,
        });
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
  const [draft, setDraft] = useState(initialDraft);
  const [busy, setBusy] = useState(false);
  const ranked = recentQuestions(turns, chart);
  const showRecent = !busy && ranked.length > 0 && !draft.trim();
  const showLocal = !contextual && !general && !eligible;
  const matching = ranked.find(
    (t) => questionKey(t.message) === questionKey(draft),
  );
  const starters = rankQuestions(
    [...topics, ...Object.keys(questions)],
    (topic) => topic,
  )
    .filter((topic) => Object.hasOwn(questions, topic))
    .map((topic) => questions[topic as keyof typeof questions]);
  function reuse(message: string) {
    setDraft(message);
    input.current?.focus();
  }
  function review(id?: string) {
    const row = history.current?.querySelector<HTMLElement>(
      '[data-turn="' + id + '"]',
    );
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
  }
  async function send(
    message: string,
    requestId: string = crypto.randomUUID(),
  ) {
    if (busy || loading || loadError || !message.trim()) return;
    const topic =
      identify(message) ??
      (chart
        ? chart.channel === 'pace'
          ? 'pace'
          : chart.channel === 'heartRate'
            ? 'effort'
            : 'summary'
        : undefined);
    setDraft('');
    if (!general && !topic && !(contextual && useAI)) {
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
      const external = eligible && (chart ? useAI : topic !== 'summary');
      const reply: Turn = await mutate(
        general
          ? generalPath
          : '/activities/' + activityId + '/analysis/assistant-review',
        'POST',
        contextual && useAI
          ? { contextual: true, message, requestId, topic, chart }
          : general
            ? { message, requestId, openAI: !!overview?.canAsk && useAI }
            : { topic, message, requestId, local: !external, chart },
      );
      setTurns((t) => [...t.slice(0, -1), reply]);
      onSaved?.();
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
    <section className="card activity-conversation">
      {overview && (
        <div className="assistant-week">
          <strong>Últimos 7 dias{overview.synthetic ? ' · Teste' : ''}</strong>
          <span>{overview.summary}</span>
          {contextual ? null : overview.canAsk ? (
            <label>
              <input
                type="checkbox"
                checked={useAI}
                onChange={(e) => setUseAI(e.target.checked)}
              />{' '}
              Usar OpenAI com dados de teste
            </label>
          ) : (
            <small>Leitura local · Dados mantidos na plataforma</small>
          )}
        </div>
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
      <div
        ref={history}
        className="chat-history"
        role="log"
        aria-label="Conversa"
      >
        {!turns.length && !loading && !loadError && (
          <div className="agent-welcome">
            <h3>
              {chart
                ? 'Investigar a seleção'
                : general
                  ? 'O que vamos analisar?'
                  : 'Investigar este treino'}
            </h3>
            <p>
              {chart
                ? 'Pergunte sobre ritmo, frequência cardíaca, cadência ou elevação.'
                : general
                  ? 'Escolha um tema ou escreva sua pergunta.'
                  : contextual && useAI
                    ? 'Pergunte sobre o treino e o histórico recente do aluno.'
                    : eligible
                      ? 'OpenAI · Atividade de teste. O resumo usa os registros locais.'
                      : 'Leitura local · Somente os registros deste treino.'}
            </p>
            <div className="chat-suggestions">
              {(chart
                ? [
                    'O que mudou na seleção?',
                    'Como variou a FC?',
                    'Qual foi o ritmo?',
                  ]
                : general
                  ? [
                      ...(section === 'saude'
                        ? ['Como foi o sono?']
                        : section === 'prescricao'
                          ? ['Planejar a próxima semana']
                          : []),
                      'Comparar volume semanal',
                      'Investigar último treino',
                      'Comparar desempenho',
                      'Ritmo em 30 dias',
                      'Verificar recuperação',
                    ]
                  : starters
              ).map((q) => (
                <button key={q} className="button" onClick={() => reuse(q)}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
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
          <div key={t.id ?? i} data-turn={t.id} tabIndex={-1}>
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
                    {t.snapshot &&
                      'chartLabel' in t.snapshot &&
                      ' · ' +
                        t.snapshot.chartLabel +
                        (t.snapshot.synthetic ? ' · Teste' : '')}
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
      {matching && !busy && (
        <button
          type="button"
          className="previous-answer"
          onClick={() => review(matching.id)}
        >
          Ver resposta salva
          {matching.createdAt
            ? ' de ' +
              new Date(matching.createdAt).toLocaleString('pt-BR', {
                dateStyle: 'short',
                timeStyle: 'short',
                timeZone: 'America/Sao_Paulo',
              })
            : ''}{' '}
          · Sem usar tokens
        </button>
      )}
      {contextual && (
        <div className="assistant-week assistant-sharing">
          <label>
            <input
              type="checkbox"
              checked={useAI}
              disabled={busy}
              onChange={(e) => setUseAI(e.target.checked)}
            />{' '}
            Usar OpenAI
          </label>
          <small>
            {useAI
              ? 'Pergunta, métricas e até três interações recentes serão enviadas. Evite dados pessoais.'
              : 'Leitura local · Perguntas por tema'}
          </small>
        </div>
      )}
      {chart && eligible && (
        <label className="assistant-context">
          <input
            type="checkbox"
            checked={useAI}
            onChange={(e) => setUseAI(e.target.checked)}
          />{' '}
          Usar OpenAI com dados de teste
        </label>
      )}
      {!loading && !loadError && (showRecent || showLocal) && (
        <div className="chat-tools">
          {showRecent && (
            <RecentQuestions turns={ranked} reuse={reuse} review={review} />
          )}
          {showLocal && (
            <small
              className="muted"
              title="A OpenAI requer configuração e autorização do aluno."
            >
              Leitura local
            </small>
          )}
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
          aria-label={
            general ? 'Pergunta sobre o aluno' : 'Pergunta sobre o treino'
          }
          ref={input}
          maxLength={500}
          placeholder={
            chart
              ? 'Pergunte sobre a seleção…'
              : general
                ? 'Pergunte sobre o aluno…'
                : 'Pergunte sobre o treino…'
          }
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button
          className="button primary-button"
          disabled={busy || loading || loadError || !draft.trim()}
          aria-label={matching ? 'Enviar novamente' : 'Enviar pergunta'}
          title={matching ? 'Gerar nova resposta' : 'Enviar pergunta'}
        >
          <ArrowUp size={18} />
        </button>
      </form>
    </section>
  );
}
