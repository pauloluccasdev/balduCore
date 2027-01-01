import Link from 'next/link';
import { Card } from '../../components/ui';
import { Pagination } from '../../components/pagination';
import { serverApi } from '../../lib/server-auth';
import { sports } from '../activities/types';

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
      title="Conversas por treino"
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
              const workout =
                (t.activity.name || sports[t.activity.sport]) +
                ' · ' +
                formatDate(t.activity.startedAt);
              return (
                <li key={t.activity.id}>
                  <div>
                    <h3>
                      {workout}
                      {t.activity.isSynthetic ? ' · Teste' : ''}
                    </h3>
                    <small>
                      {t.questionCount}{' '}
                      {t.questionCount === 1 ? 'pergunta' : 'perguntas'} ·
                      Última consulta em {formatDate(t.createdAt)} ·{' '}
                      {t.provider}
                    </small>
                    <dl>
                      <dt>Pergunta</dt>
                      <dd>{t.message}</dd>
                      <dt>Resposta</dt>
                      <dd>{t.answer}</dd>
                    </dl>
                    {t.outdated && (
                      <small>
                        Resposta baseada em uma versão anterior do treino.
                      </small>
                    )}
                  </div>
                  <Link
                    href={'/analise-esportiva/' + t.activity.id + '#assistente'}
                    aria-label={'Retomar conversa sobre ' + workout}
                  >
                    Retomar conversa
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
