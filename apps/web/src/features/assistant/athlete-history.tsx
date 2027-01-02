import { AssistantButton } from './global-assistant';
import { Card } from '../../components/ui';
import { Pagination } from '../../components/pagination';
import { serverApi } from '../../lib/server-auth';
import { ConversationList, type Entry } from './conversation-list';

export async function AthleteHistory({
  athleteId,
  page,
  context,
}: {
  athleteId: string;
  page: number;
  context?: Record<string, string>;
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
        <AssistantButton athleteId={athleteId}>Conversa geral</AssistantButton>
      }
    >
      {data.total ? (
        <>
          <ConversationList
            key={athleteId}
            athleteId={athleteId}
            items={data.items}
          />
          {data.total > 5 && (
            <Pagination
              fixedSize
              label="Conversas por treino"
              page={data.page}
              total={data.total}
              limit={5}
              href={(n) =>
                '?' +
                new URLSearchParams({
                  ...(context ?? { secao: 'pesquisas' }),
                  page: String(n),
                })
              }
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
