'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Sparkles, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { identify, localReading, questions } from './local-reading';
import { mutate } from '../../lib/client-api';

type Turn = {
  message: string;
  provider?: string;
  answer?: string;
  evidence?: string[];
  error?: string;
};
export function AIReading({
  activityId,
  eligible,
  activityLabel,
  href,
}: {
  activityId: string;
  eligible: boolean;
  activityLabel: React.ReactNode;
  href: string;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const history = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (history.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [turns]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(message: string) {
    if (busy || !message.trim()) return;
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
    setTurns((t) => [...t, { message }]);
    setBusy(true);
    try {
      const external = eligible && topic !== 'summary';
      const reply: { answer: string; evidence: string[] } = external
        ? await mutate(
            '/activities/' + activityId + '/analysis/assistant-review',
            'POST',
            { topic },
          )
        : await localReading(activityId, topic);
      setTurns((t) => [
        ...t.slice(0, -1),
        { message, ...reply, provider: external ? 'OpenAI' : 'Leitura local' },
      ]);
    } catch (err) {
      setTurns((t) => [
        ...t.slice(0, -1),
        {
          message,
          error:
            err instanceof Error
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
      {!turns.length && (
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
        {turns.map((t, i) => (
          <div key={i}>
            <p className="coach-question">{t.message}</p>
            {t.error ? (
              <div role="alert">
                {t.error}{' '}
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => void send(t.message)}
                >
                  Tentar novamente
                </button>
              </div>
            ) : (
              <p>
                {t.provider && <small>{t.provider}</small>}
                {t.answer ?? 'Consultando o assistente…'}
              </p>
            )}
            {t.evidence && (
              <details>
                <summary>Consultar evidências</summary>
                <ul>
                  {t.evidence.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        ))}
      </div>
      <div className="chat-suggestions">
        {Object.values(questions).map((q) => (
          <button
            className="button"
            disabled={busy}
            key={q}
            onClick={() => void send(q)}
          >
            {q}
          </button>
        ))}
      </div>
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
          disabled={busy || !draft.trim()}
          aria-label="Enviar pergunta"
        >
          <ArrowUp size={18} />
        </button>
      </form>
    </section>
  );
}
