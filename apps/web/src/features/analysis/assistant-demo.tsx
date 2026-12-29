'use client';
import { useRef, useState } from 'react';
import { Sparkles, X, ArrowUp, MessageCircle } from 'lucide-react';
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
  const [asked, setAsked] = useState<keyof typeof questions>('pace');
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState<
    Partial<Record<keyof typeof questions, Reply>>
  >({});
  const [started, setStarted] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [hint, setHint] = useState('');
  function sendDraft() {
    const text = draft
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const pace = /ritmo|pace|lent|rapi|volta/.test(text);
    const heart = /cardiac|coracao|batimento|frequencia|\bfc\b|bpm/.test(text);
    if (heart === pace) {
      setHint('Nesta demonstração, escolha uma das duas perguntas abaixo.');
      return;
    }
    void ask(heart ? 'heart' : 'pace');
  }
  async function ask(question: keyof typeof questions) {
    if (!panel.current?.open) panel.current?.showModal();
    setHint('');
    setDraft('');
    setAsked(question);
    setStarted(true);
    if (busy) return;
    setError('');
    if (answers[question]) return;
    setBusy(true);
    try {
      const answer: Reply = await mutate(
        '/activities/' + activityId + '/analysis/assistant-demo',
        'POST',
        { scenario, question },
      );
      setAnswers((previous) => ({ ...previous, [question]: answer }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha na consulta.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="coach-assistant" aria-label="Assistente do treinador">
      <div className="coach-intro">
        <header>
          <span className="coach-emblem">
            <Sparkles size={24} aria-hidden="true" />
          </span>
          <h2>Assistente IA</h2>
        </header>
        <details className="coach-context">
          <summary>Corrida fictícia · 3 km</summary>
          <label>
            Corrida de exemplo
            <Select
              disabled={busy}
              value={scenario}
              onChange={(e) => {
                setScenario(e.target.value);
                setStarted(false);
                setAnswers({});
                setError('');
              }}
            >
              <option value="laps">
                3 km com voltas e frequência cardíaca
              </option>
              <option value="summary">3 km somente com resumo</option>
            </Select>
          </label>
        </details>
      </div>
      <form
        className="coach-composer"
        onSubmit={(event) => {
          event.preventDefault();
          sendDraft();
        }}
      >
        <input
          aria-label="Pergunta sobre ritmo ou frequência cardíaca"
          placeholder="Pergunte sobre o ritmo ou a frequência cardíaca…"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setHint('');
          }}
          maxLength={240}
        />
        <button
          type="submit"
          className="button primary-button"
          disabled={busy || !draft.trim()}
          aria-label="Enviar pergunta"
        >
          <ArrowUp size={18} />
        </button>
      </form>
      {hint && (
        <p role="status" className="muted">
          {hint}
        </p>
      )}
      <div className="coach-footer">
        <div className="coach-questions">
          {(Object.keys(questions) as (keyof typeof questions)[]).map((key) => (
            <button
              key={key}
              className="button"
              type="button"
              disabled={busy}
              onClick={() => void ask(key)}
            >
              {questions[key]}
            </button>
          ))}
        </div>
        {started && (
          <button
            className="button"
            type="button"
            onClick={() => panel.current?.showModal()}
          >
            <MessageCircle size={15} /> Retomar conversa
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
          {Object.entries(answers).map(([key, answer]) => (
            <article key={key} className="coach-turn">
              <p className="coach-question-sent">
                {questions[key as keyof typeof questions]}
              </p>
              <div className="coach-answer">
                <strong>{answer.provider}</strong>
                <p>{answer.answer}</p>
                <details>
                  <summary>Ver dados usados na resposta</summary>
                  <ul>
                    {answer.evidence.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </details>
              </div>
            </article>
          ))}
          {!answers[asked] && (
            <p className="coach-question-sent">{questions[asked]}</p>
          )}
          <p className="coach-progress" role="status">
            {busy ? 'Analisando os dados da corrida…' : ''}
          </p>
          {error && (
            <div role="alert">
              <p>{error}</p>
              <button className="button" onClick={() => void ask(asked)}>
                Tentar novamente
              </button>
            </div>
          )}
          {!busy &&
            (Object.keys(questions) as (keyof typeof questions)[])
              .filter((key) => key !== asked && !answers[key])
              .map((key) => (
                <button
                  key={key}
                  className="button"
                  onClick={() => void ask(key)}
                >
                  {questions[key]}
                </button>
              ))}
        </div>
      </dialog>
    </section>
  );
}
