'use client';
import {
  Activity,
  Bike,
  ChevronRight,
  Footprints,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import { useAssistant } from './global-assistant';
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
  const open = useAssistant();
  return (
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
              onClick={() => open({ athleteId, activityId: activity.id })}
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
  );
}
