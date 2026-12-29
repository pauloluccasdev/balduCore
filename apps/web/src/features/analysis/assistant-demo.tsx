'use client';
import { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  X,
  ArrowUp,
  ChevronRight,
  MessageCircle,
  CircleAlert,
} from 'lucide-react';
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
  type Topic = keyof typeof questions;
  type Turn = {
    message: string;
    reply?: Reply;
    error?: string;
    topic?: Topic;
    help?: string;
  };
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const thread = useRef<HTMLDivElement>(null);
  const textbox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [turns, busy]);
  function openChat() {
    if (!panel.current?.open) panel.current?.showModal();
    textbox.current?.focus();
  }
  function sendDraft() {
    if (!draft.trim() || busy) return;
    const text = draft
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const pace = /\b(ritmo|pace|parciais|voltas?)\b/.test(text);
    const cadence = /cadencia|passos por minuto|rpm/.test(text);
    const heart = /cardiac|coracao|batimento|frequencia|\bfc\b|bpm/.test(text);
    if (cadence || heart === pace) {
      openChat();
      setTurns((previous) => [
        ...previous,
        {
          message: draft.trim(),
          help: cadence
            ? 'Esta corrida de exemplo não tem dados de cadência. Você pode consultar o ritmo ou a frequência cardíaca.'
            : 'Qual dado você quer consultar: ritmo das voltas ou frequência cardíaca?',
        },
      ]);
      setDraft('');
      return;
    }
    void ask(heart ? 'heart' : 'pace', draft.trim());
  }
  async function ask(
    topic: Topic,
    message: string = questions[topic],
    retryIndex?: number,
  ) {
    if (busy) return;
    openChat();
    setDraft('');
    const index = retryIndex ?? turns.length;
    const cached = turns.find(
      (turn) => turn.topic === topic && turn.reply,
    )?.reply;
    const turn = { topic, message, reply: cached };
    setTurns((previous) =>
      retryIndex === undefined
        ? [...previous, turn]
        : previous.map((item, i) => (i === index ? turn : item)),
    );
    if (cached) return;
    setBusy(true);
    let update: Partial<Turn>;
    try {
      update = {
        reply: await mutate(
          '/activities/' + activityId + '/analysis/assistant-demo',
          'POST',
          { scenario, question: topic },
        ),
      };
    } catch (e) {
      update = { error: e instanceof Error ? e.message : 'Falha na consulta.' };
    }
    setTurns((previous) =>
      previous.map((item, i) => (i === index ? { ...item, ...update } : item)),
    );
    setBusy(false);
  }
  function composer(inPanel = false) {
    return (
      <form
        className="coach-composer"
        onSubmit={(event) => {
          event.preventDefault();
          sendDraft();
        }}
      >
        <input
          ref={inPanel ? textbox : undefined}
          aria-label={
            inPanel ? 'Mensagem do treinador' : 'Pergunta sobre a corrida'
          }
          placeholder={
            inPanel
              ? 'Escreva sua mensagem…'
              : 'Pergunte sobre o ritmo ou a frequência cardíaca…'
          }
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={240}
        />
        <button
          className="button primary-button"
          type="submit"
          disabled={busy || !draft.trim()}
          aria-label="Enviar mensagem"
        >
          <ArrowUp size={18} />
        </button>
      </form>
    );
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
                setTurns([]);
                setDraft('');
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
      {turns.length ? (
        <button
          type="button"
          className="coach-resume"
          onClick={openChat}
          aria-haspopup="dialog"
        >
          <MessageCircle size={20} aria-hidden="true" />
          <span>
            <strong>Continuar conversa</strong>
            <small>{turns[turns.length - 1].message}</small>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      ) : (
        <>
          {composer()}
          <div className="coach-footer">
            <div className="coach-questions">
              {(Object.keys(questions) as (keyof typeof questions)[]).map(
                (key) => (
                  <button
                    key={key}
                    className="button"
                    type="button"
                    disabled={busy}
                    onClick={() => void ask(key)}
                  >
                    {questions[key]}
                  </button>
                ),
              )}
            </div>
          </div>
        </>
      )}
      <dialog
        className="coach-panel"
        ref={panel}
        aria-label="Conversa com o assistente do treinador"
      >
        <div className="coach-panel-content">
          <header>
            <span className="coach-emblem">
              <Sparkles size={20} aria-hidden="true" />
            </span>
            <div>
              <h2>Assistente do treinador</h2>
              <small className="muted">Corrida fictícia · 3 km</small>
            </div>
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
          <div
            className="coach-thread"
            ref={thread}
            role="log"
            aria-label="Histórico da conversa"
          >
            {turns.map((turn, i) => (
              <article className="coach-turn" key={i}>
                <p className="coach-question-sent">{turn.message}</p>
                <div
                  className={
                    turn.error ? 'coach-answer coach-notice' : 'coach-answer'
                  }
                >
                  <strong>
                    {turn.error ? (
                      <CircleAlert size={15} aria-hidden="true" />
                    ) : (
                      <Sparkles size={15} aria-hidden="true" />
                    )}{' '}
                    {turn.error
                      ? 'Consulta indisponível'
                      : (turn.reply?.provider ?? 'Assistente')}
                  </strong>
                  {turn.reply ? (
                    <>
                      <p>{turn.reply.answer}</p>
                      <details>
                        <summary>Dados usados na resposta</summary>
                        <ul>
                          {turn.reply.evidence.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </details>
                    </>
                  ) : turn.error ? (
                    <>
                      <p>{turn.error}</p>
                      {!/créditos disponíveis|aguarde um minuto/i.test(
                        turn.error,
                      ) && (
                        <button
                          className="button"
                          disabled={busy}
                          onClick={() => void ask(turn.topic!, turn.message, i)}
                        >
                          Tentar novamente
                        </button>
                      )}
                    </>
                  ) : turn.help ? (
                    <p>{turn.help}</p>
                  ) : (
                    <p role="status">Consultando os dados da corrida…</p>
                  )}
                </div>
              </article>
            ))}
          </div>
          <footer className="coach-chat-footer">{composer(true)}</footer>
        </div>
      </dialog>
    </section>
  );
}
