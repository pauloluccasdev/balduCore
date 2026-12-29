'use client';
import { useState } from 'react';
import { Card } from '../../components/ui';
import { Select } from '../../components/select';
import { mutate } from '../../lib/client-api';

type Reply = { provider: string; answer: string; evidence: string[] };

export function AssistantDemo({ activityId }: { activityId: string }) {
  const [open, setOpen] = useState(false);
  const [scenario, setScenario] = useState('laps');
  const [question, setQuestion] = useState('pace');
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);
  const [error, setError] = useState('');
  async function ask() {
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
    <Card title="Assistente do treinador">
      <button
        type="button"
        className="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Perguntar sobre este treino
      </button>
      {open && (
        <div className="assistant-demo">
          <p className="muted">
            Demonstração com uma corrida fictícia. Os dados do aluno ficam fora
            da consulta.
          </p>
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
              <option value="laps">
                3 km com voltas e frequência cardíaca
              </option>
              <option value="summary">3 km somente com resumo</option>
            </Select>
          </label>
          <label>
            Pergunta
            <Select
              disabled={busy}
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
                setReply(null);
                setError('');
              }}
            >
              <option value="pace">Em quais voltas o ritmo caiu?</option>
              <option value="heart">Como a frequência cardíaca variou?</option>
            </Select>
          </label>
          <button
            className="button primary-button"
            disabled={busy}
            onClick={ask}
          >
            {busy ? 'Consultando…' : 'Consultar'}
          </button>
          {error && <p role="alert">{error}</p>}
          {reply && (
            <div role="status">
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
      )}
    </Card>
  );
}
