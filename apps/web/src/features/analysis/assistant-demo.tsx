'use client';
import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Select } from '../../components/select';
import { mutate } from '../../lib/client-api';

type Reply = { provider: string; answer: string; evidence: string[] };

export function AssistantDemo({ activityId }: { activityId: string }) {
  const [scenario, setScenario] = useState('laps');
  const [asked, setAsked] = useState('');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);
  const [error, setError] = useState('');
  async function ask(question: string, label: string) {
    setAsked(label);
    setBusy(true);
    setError('');
    setReply(null);
    try {
      setReply(
        await mutate(
          '/activities/' + activityId + '/analysis/assistant-demo',
          'POST',
          { scenario, question },
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha na consulta.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="coach-assistant" aria-label="Assistente do treinador">
      <header>
        <Sparkles size={22} aria-hidden="true" />
        <h2>Assistente do treinador</h2>
      </header>
      <p>O que você quer investigar?</p>
      <small className="muted">
        Demonstração com dados de uma corrida fictícia.
      </small>
      <div className="assistant-demo">
        <label>
          Corrida de exemplo
          <Select
            disabled={busy}
            value={scenario}
            onChange={(e) => {
              setScenario(e.target.value);
              setReply(null);
              setError('');
            }}
          >
            <option value="laps">3 km com voltas e frequência cardíaca</option>
            <option value="summary">3 km somente com resumo</option>
          </Select>
        </label>
        <div className="coach-questions">
          {Object.entries({
            pace: 'Em quais voltas o ritmo caiu?',
            heart: 'Como a frequência cardíaca variou?',
          }).map(([key, label]) => (
            <button
              key={key}
              className="button"
              type="button"
              disabled={busy}
              onClick={() => void ask(key, label)}
            >
              {label}
            </button>
          ))}
        </div>
        {busy && <p role="status">Consultando…</p>}
        {error && <p role="alert">{error}</p>}
        {reply && (
          <div className="coach-answer" role="status">
            <h3>{asked}</h3>
            <strong>Resposta · {reply.provider}</strong>
            <p>{reply.answer}</p>
            <strong>Dados do exemplo</strong>
            <ul>
              {reply.evidence.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
