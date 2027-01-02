'use client';
import { Sparkles, ArrowUpRight } from 'lucide-react';
import { useAssistant } from '../assistant/global-assistant';
export function CoachDesk() {
  const open = useAssistant();
  return (
    <section className="card activity-conversation">
      <header className="agent-head">
        <h2>
          <Sparkles size={20} aria-hidden /> Assistente do treinador
        </h2>
      </header>
      <div className="agent-welcome">
        <h3>Sobre qual aluno vamos conversar?</h3>
        <p>
          Compare o volume semanal, investigue um treino ou consulte a
          recuperação.
        </p>
      </div>
      <div className="chat-suggestions">
        {[
          'Comparar volume semanal',
          'Verificar recuperação',
          'Investigar último treino',
        ].map((draft) => (
          <button
            key={draft}
            className="button"
            aria-haspopup="dialog"
            onClick={() => open({ draft })}
          >
            {draft}
          </button>
        ))}
      </div>
      <div className="assistant-entry">
        <button className="button primary-button" onClick={() => open({})}>
          Escolher aluno <ArrowUpRight size={16} />
        </button>
      </div>
    </section>
  );
}
