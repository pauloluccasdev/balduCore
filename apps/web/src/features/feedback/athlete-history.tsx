import { Pagination } from '../../components/pagination';
import Link from 'next/link';
import { serverApi } from '../../lib/server-auth';
import { sports } from '../activities/types';
export async function AthleteFeedbackHistory({
  athleteId,
  page = 1,
  limit = 5,
}: {
  athleteId: string;
  page?: number;
  limit?: number;
}) {
  const response = await serverApi(
    `/athletes/${encodeURIComponent(athleteId)}/feedback?page=${page}&limit=${limit}`,
  );
  if (!response.ok)
    return (
      <p role="status">
        Diários indisponíveis. É necessário vínculo ativo com aceites válidos.
        Tente novamente se o acompanhamento está ativo.
      </p>
    );
  const data: {
    items: {
      activityId: string;
      version: number;
      updatedAt: string;
      activity: { sport: string; startedAt: string; isSynthetic: boolean };
    }[];
    total: number;
  } = await response.json();
  return (
    <>
      {!data.total && (
        <p className="empty-state">
          Nenhum diário registrado. Abra uma atividade para adicionar feedback.
        </p>
      )}
      <div
        className="table-scroll"
        tabIndex={0}
        role="region"
        aria-label="Notas sobre o aluno"
      >
        <table className="data-table">
          <thead>
            <tr>
              <th>Atividade</th>
              <th>Nota</th>
              <th>Última edição</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item) => (
              <tr key={item.activityId}>
                <td>
                  <Link href={`/atividades/${item.activityId}/feedback`}>
                    {sports[item.activity.sport] ?? item.activity.sport} ·{' '}
                    {new Date(item.activity.startedAt).toLocaleString('pt-BR', {
                      timeZone: 'America/Sao_Paulo',
                    })}
                  </Link>
                  {item.activity.isSynthetic && (
                    <span className="muted small"> · sintética</span>
                  )}
                </td>
                <td>Revisão {item.version}</td>
                <td>
                  {new Date(item.updatedAt).toLocaleString('pt-BR', {
                    timeZone: 'America/Sao_Paulo',
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        label="Páginas de notas sobre o aluno"
        page={page}
        total={data.total}
        limit={limit}
        href={(n) => `/alunos/${athleteId}/feedback?page=${n}&limit=${limit}`}
      />
    </>
  );
}
