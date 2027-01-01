'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { Card } from '../../components/ui';
import { mutate } from '../../lib/client-api';

const questions = {
  pace: 'Como variou o ritmo?',
  effort: 'Como variou o esforço?',
  recovery: 'Quais dados faltam para avaliar a recuperação?',
};
type Topic = keyof typeof questions;
type Turn = {
  message: string;
  answer?: string;
  evidence?: string[];
  error?: string;
};
function identify(text: string): Topic | undefined {
  const value = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/recuper|sono|estresse/.test(value)) return 'recovery';
  if (/ritmo|pace|volta/.test(value)) return 'pace';
  if (/esforco|cardiac|intensidade|\bfc\b/.test(value)) return 'effort';
}
export function AIReading({
  activityId,
  eligible,
  activityLabel,
}: {
  activityId: string;
  eligible: boolean;
  activityLabel: string;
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
            'Neste piloto, escolha uma pergunta sobre ritmo, esforço ou recuperação.',
        },
      ]);
      return;
    }
    setTurns((t) => [...t, { message }]);
    setBusy(true);
    try {
      const reply: { answer: string; evidence: string[] } = await mutate(
        '/activities/' + activityId + '/analysis/assistant-review',
        'POST',
        { topic },
      );
      setTurns((t) => [...t.slice(0, -1), { message, ...reply }]);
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
    <Card title="Conversa sobre o treino" className="activity-conversation">
      <p className="muted">{activityLabel}</p>
      {eligible ? (
        <>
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
                  <p role="alert">{t.error}</p>
                ) : (
                  <p>{t.answer ?? 'Consultando o assistente…'}</p>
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
              placeholder="Pergunte sobre ritmo, esforço ou recuperação"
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
        </>
      ) : (
        <p>
          Consulta externa disponível no piloto com atividades de teste. Você
          pode consultar os registros deste treino abaixo.
        </p>
      )}
    </Card>
  );
}
