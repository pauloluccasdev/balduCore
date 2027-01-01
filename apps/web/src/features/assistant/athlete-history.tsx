import {
  ArrowUpRight,
  ChevronDown,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { Card } from '../../components/ui';
import { Pagination } from '../../components/pagination';
import { serverApi } from '../../lib/server-auth';
import { sports } from '../activities/types';
import { topicSummary, type TopicCount } from './local-reading';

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
const timeZone = 'America/Sao_Paulo';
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
    topics: TopicCount[];
    items: Entry[];
    page: number;
  } = await res.json();
  return (
    <Card title="Histórico do assistente">
      {data.total ? (
        <>
          <div className="consultation-summary">
            <div>
              <strong>
                {data.total} {data.total === 1 ? 'conversa' : 'conversas'}
              </strong>
              <p>{topicSummary(data.topics)}</p>
            </div>
          </div>
          <ol className="athlete-consultations">
            {data.items.map((t) => {
              const date = new Date(t.activity.startedAt);
              const metrics =
                t.provider === 'Leitura local' ? t.answer.split(' · ') : [];
              return (
                <li key={t.activity.id}>
                  <div>
                    <strong>
                      {t.activity.name || sports[t.activity.sport]} ·{' '}
                      {date.toLocaleString('pt-BR', {
                        timeZone,
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                      {t.activity.isSynthetic ? ' · Teste' : ''}
                    </strong>
                    <small>
                      {t.questionCount}{' '}
                      {t.questionCount === 1 ? 'pergunta' : 'perguntas'} ·
                      Última consulta em{' '}
                      {new Date(t.createdAt).toLocaleString('pt-BR', {
                        timeZone,
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                      {t.outdated ? ' · Versão anterior do treino' : ''}
                    </small>
                  </div>
                  <details className="consultation-preview" open>
                    <summary>
                      <MessageSquare size={16} aria-hidden />
                      <span>
                        <span className="sr-only">Última pergunta. </span>
                        {t.message}
                      </span>
                      <ChevronDown size={16} aria-hidden />
                    </summary>
                    <div className="consultation-reply">
                      <Sparkles size={16} aria-hidden />
                      <div>
                        <span className="reply-source">{t.provider}</span>
                        {metrics.length > 1 ? (
                          <ul aria-label="Métricas do treino">
                            {metrics.map((metric, i) => (
                              <li key={i}>{metric}</li>
                            ))}
                          </ul>
                        ) : (
                          <p>{t.answer}</p>
                        )}
                      </div>
                    </div>
                  </details>
                  <Link
                    href={'/analise-esportiva/' + t.activity.id + '#assistente'}
                  >
                    Retomar conversa <ArrowUpRight size={16} aria-hidden />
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
