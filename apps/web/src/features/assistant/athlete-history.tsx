import {
  Activity,
  Bike,
  ChevronRight,
  Footprints,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { Card } from '../../components/ui';
import { Pagination } from '../../components/pagination';
import { serverApi } from '../../lib/server-auth';
import { sports } from '../activities/types';

const sportIcons: Record<string, LucideIcon> = {
  running: Activity,
  cycling: Bike,
  walking: Footprints,
  swimming: Waves,
};

type Entry = {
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
    isSynthetic: boolean;
  };
};
const formatDate = (date: string) =>
  new Date(date).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  });

export async function AthleteHistory({
  athleteId,
  page,
}: {
  athleteId: string;
  page: number;
}) {
  const res = await serverApi(
    '/athletes/' + athleteId + '/assistant-history?page=' + page,
  );
  if (!res.ok)
    return (
      <Card title="Histórico do assistente">
        <p role="alert">Não foi possível carregar as consultas deste aluno.</p>
      </Card>
    );
  const data: {
    total: number;
    items: Entry[];
    page: number;
  } = await res.json();
  return (
    <Card
      title="Histórico do assistente"
      aside={
        <span className="muted">
          {data.total} {data.total === 1 ? 'conversa' : 'conversas'}
        </span>
      }
    >
      {data.total ? (
        <>
          <ol className="athlete-consultations">
            {data.items.map((t) => {
              const { activity } = t;
              const Icon = sportIcons[activity.sport] ?? Activity;
              const workout = activity.name || sports[activity.sport];
              const date = formatDate(activity.startedAt);
              return (
                <li key={activity.id}>
                  <Link
                    className="conversation-row"
                    href={'/analise-esportiva/' + activity.id + '#assistente'}
                    aria-label={`Retomar conversa sobre ${workout} de ${date}. ${t.message}`}
                  >
                    <span className="conversation-sport">
                      <Icon size={21} aria-hidden />
                    </span>
                    <div className="conversation-excerpt">
                      <div className="conversation-workout">
                        <span>
                          {workout}
                          {activity.isSynthetic ? ' · Teste' : ''}
                        </span>
                        <time dateTime={activity.startedAt}>{date}</time>
                      </div>
                      <h3>{t.message}</h3>
                      <p>{t.answer}</p>
                      {t.outdated && (
                        <small>Resposta de uma versão anterior do treino</small>
                      )}
                    </div>
                    <div className="conversation-meta">
                      <span>
                        {t.questionCount}{' '}
                        {t.questionCount === 1 ? 'pergunta' : 'perguntas'}
                      </span>
                      <span
                        title={'Última consulta em ' + formatDate(t.createdAt)}
                      >
                        {t.provider}
                      </span>
                    </div>
                    <ChevronRight
                      className="conversation-arrow"
                      size={18}
                      aria-hidden
                    />
                  </Link>
                </li>
              );
            })}
          </ol>
          {data.total > 5 && (
            <Pagination
              fixedSize
              label="Conversas por treino"
              page={data.page}
              total={data.total}
              limit={5}
              href={(n) => '?secao=pesquisas&page=' + n}
            />
          )}
        </>
      ) : (
        <p>
          As perguntas respondidas sobre os treinos deste aluno aparecerão aqui.
        </p>
      )}
    </Card>
  );
}
