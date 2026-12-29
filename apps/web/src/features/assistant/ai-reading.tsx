'use client';
import { useState } from 'react';
import { Card } from '../../components/ui';
import { Select } from '../../components/select';
import { mutate } from '../../lib/client-api';
export function AIReading({
  activityId,
  eligible,
  activityLabel,
}: {
  activityId: string;
  eligible: boolean;
  activityLabel: string;
}) {
  const [topic, setTopic] = useState('effort');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<{
    answer: string;
    evidence: string[];
  } | null>(null);
  const [error, setError] = useState('');
  return (
    <Card title="Investigar com IA">
      <p className="muted small">{activityLabel}</p>
      {eligible ? (
        <>
          <form
            className="athlete-filters"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              setError('');
              setReply(null);
              try {
                setReply(
                  await mutate(
                    '/activities/' + activityId + '/analysis/assistant-review',
                    'POST',
                    { topic },
                  ),
                );
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : 'Falha na consulta.',
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Pergunta sobre a atividade de teste
              <Select
                value={topic}
                disabled={busy}
                onChange={(e) => {
                  setTopic(e.target.value);
                  setReply(null);
                  setError('');
                }}
              >
                <option value="effort">
                  Como o esforço variou ao longo do treino?
                </option>
                <option value="pace">
                  Como o ritmo variou entre as voltas?
                </option>
                <option value="recovery">
                  Quais dados faltam para investigar a recuperação?
                </option>
              </Select>
            </label>
            <button className="button primary-button" disabled={busy}>
              {busy ? 'Consultando a OpenAI…' : 'Consultar a OpenAI'}
            </button>
          </form>
          {error && <p role="alert">{error}</p>}
          {reply && (
            <div className="coach-answer" role="status">
              <strong>OpenAI</strong>
              <p>{reply.answer}</p>
              <details>
                <summary>Dados enviados à análise</summary>
                <ul>
                  {reply.evidence.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </details>
            </div>
          )}
        </>
      ) : (
        <p>
          As métricas deste aluno estão disponíveis na análise local. Nesta
          etapa, a consulta à OpenAI está habilitada para atividades de teste.
        </p>
      )}
    </Card>
  );
}
