'use client';
import { useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { Select } from '../../components/select';
import { mutate } from '../../lib/client-api';

const questions = {
  pace: 'Em quais voltas o ritmo caiu?',
  heart: 'Como a frequência cardíaca variou?',
};
type Reply = { provider: string; answer: string; evidence: string[] };

export function AssistantDemo({ activityId }: { activityId: string }) {
  const panel = useRef<HTMLDialogElement>(null);
  const [scenario, setScenario] = useState('laps');
  const [asked, setAsked] = useState('');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);
  const [error, setError] = useState('');
  async function ask(question: string, label: string) {
    if (!panel.current?.open) panel.current?.showModal();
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
              setAsked('');
              setReply(null);
              setError('');
            }}
          >
            <option value="laps">3 km com voltas e frequência cardíaca</option>
            <option value="summary">3 km somente com resumo</option>
          </Select>
        </label>
        <div className="coach-questions">
          {Object.entries(questions).map(([key, label]) => (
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
        {asked && (
          <button
            className="button"
            type="button"
            onClick={() => panel.current?.showModal()}
          >
            Abrir conversa
          </button>
        )}
      </div>
      <dialog
        className="coach-panel"
        ref={panel}
        aria-label="Conversa com o assistente do treinador"
      >
        <div className="coach-panel-content">
          <header>
            <Sparkles size={20} aria-hidden="true" />
            <h2>Assistente do treinador</h2>
            <button
              autoFocus
              className="button"
              type="button"
              aria-label="Fechar conversa"
              onClick={() => panel.current?.close()}
            >
              <X size={18} />
            </button>
          </header>
          <small className="muted">Corrida fictícia · Demonstração</small>
          <p className="coach-question-sent">{asked}</p>
          {busy && <p role="status">Consultando…</p>}
          {error && <p role="alert">{error}</p>}
          {reply && (
            <div className="coach-answer" role="status">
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
          {asked && !busy && (
            <button
              className="button"
              type="button"
              onClick={() => {
                const next = asked === questions.pace ? 'heart' : 'pace';
                void ask(next, questions[next]);
              }}
            >
              {asked === questions.pace ? questions.heart : questions.pace}
            </button>
          )}
        </div>
      </dialog>
    </section>
  );
}
