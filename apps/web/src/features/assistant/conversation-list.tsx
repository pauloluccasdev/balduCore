'use client';
import {
  Activity,
  MessageCircle,
  Minus,
  X,
  Sparkles,
  Bike,
  ChevronRight,
  Footprints,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AIReading } from './ai-reading';
import { sports } from '../activities/types';

const sportIcons: Record<string, LucideIcon> = {
  running: Activity,
  cycling: Bike,
  walking: Footprints,
  swimming: Waves,
};

export type Entry = {
  questionCount: number;
  createdAt: string;
  message: string;
  answer: string;
  provider: string;
  outdated: boolean;
  activity: {
    id: string;
    name: string | null;
    startedAt: string;
    sport: string;
    source: string;
    isSynthetic: boolean;
  };
};
const formatDate = (date: string) =>
  new Date(date).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  });

export function ConversationList({
  items,
  athleteId,
}: {
  items: Entry[];
  athleteId: string;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restore = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState<Entry['activity'] | null>(null);
  const [minimized, setMinimized] = useState(false);

  function open(activity: Entry['activity']) {
    setActive(activity);
    setMinimized(false);
    dialog.current?.showModal();
  }
  function dismiss(minimize: boolean) {
    dialog.current?.close();
    setMinimized(minimize);
    if (minimize)
      requestAnimationFrame(() =>
        restore.current?.focus({ preventScroll: true }),
      );
    else {
      setActive(null);
      trigger.current?.focus({ preventScroll: true });
    }
  }
  const label =
    active &&
    (active.name || sports[active.sport]) +
      (active.isSynthetic ? ' · Teste' : '') +
      ' · ' +
      formatDate(active.startedAt);
  return (
    <>
      <ol className="athlete-consultations">
        {items.map((t) => {
          const { activity } = t;
          const Icon = sportIcons[activity.sport] ?? Activity;
          const workout = activity.name || sports[activity.sport];
          const date = formatDate(activity.startedAt);
          return (
            <li key={activity.id}>
              <button
                type="button"
                aria-haspopup="dialog"
                className="conversation-row"
                onClick={(event) => {
                  trigger.current = event.currentTarget;
                  open(activity);
                }}
                aria-label={`Retomar conversa sobre ${workout} de ${date}. ${t.message}`}
              >
                <span className="conversation-sport">
                  <Icon size={21} aria-hidden />
                </span>
                <span className="conversation-excerpt">
                  <span className="conversation-workout">
                    <span>
                      {workout}
                      {activity.isSynthetic ? ' · Teste' : ''}
                    </span>
                    <time dateTime={activity.startedAt}>{date}</time>
                  </span>
                  <strong>{t.message}</strong>
                  <span className="conversation-answer">{t.answer}</span>
                  {t.outdated && (
                    <small>Resposta de uma versão anterior do treino</small>
                  )}
                </span>
                <span className="conversation-meta">
                  <span>
                    {t.questionCount}{' '}
                    {t.questionCount === 1 ? 'pergunta' : 'perguntas'}
                  </span>
                  <span title={'Última consulta em ' + formatDate(t.createdAt)}>
                    {t.provider}
                  </span>
                </span>
                <ChevronRight
                  className="conversation-arrow"
                  size={18}
                  aria-hidden
                />
              </button>
            </li>
          );
        })}
      </ol>

      <dialog
        ref={dialog}
        className="coach-panel history-panel"
        aria-label="Conversa com o assistente"
        onCancel={(event) => {
          event.preventDefault();
          dismiss(false);
        }}
      >
        <header>
          <div>
            <h2>
              <Sparkles size={18} aria-hidden /> Assistente do treinador
            </h2>
            <p>{label}</p>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="Minimizar conversa"
            title="Minimizar conversa"
            onClick={() => dismiss(true)}
          >
            <Minus size={19} aria-hidden />
          </button>
          <button
            className="icon-button"
            type="button"
            aria-label="Fechar conversa"
            title="Fechar conversa"
            onClick={() => dismiss(false)}
          >
            <X size={19} aria-hidden />
          </button>
        </header>
        {active && (
          <AIReading
            key={active.id}
            athleteId={athleteId}
            activityId={active.id}
            eligible={
              process.env.NODE_ENV === 'development' &&
              active.isSynthetic &&
              ['manual_fit', 'garmin_mock'].includes(active.source)
            }
            panel
            onSaved={() => router.refresh()}
          />
        )}
      </dialog>
      {active && minimized && (
        <div className="history-minimized">
          <button
            type="button"
            ref={restore}
            onClick={() => open(active)}
            aria-label={'Restaurar conversa sobre ' + label}
          >
            <MessageCircle size={18} aria-hidden />
            <span>{label}</span>
          </button>
          <button
            type="button"
            aria-label="Fechar conversa minimizada"
            onClick={() => dismiss(false)}
          >
            <X size={18} aria-hidden />
          </button>
        </div>
      )}
    </>
  );
}
