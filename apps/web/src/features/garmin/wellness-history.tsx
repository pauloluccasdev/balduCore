import { Card } from '../../components/ui';
import { Pagination } from '../../components/pagination';
import { serverApi } from '../../lib/server-auth';

export async function WellnessHistory({
  athleteId,
  page,
  limit,
}: {
  athleteId: string;
  page: number;
  limit: number;
}) {
  const response = await serverApi(
    '/athletes/' +
      encodeURIComponent(athleteId) +
      '/garmin/wellness?page=' +
      page +
      '&limit=' +
      limit,
  );
  if (!response.ok)
    return (
      <Card title="Sono e passos">
        <p role="status">
          Não foi possível consultar os registros deste aluno.
        </p>
      </Card>
    );
  const result: {
    items: {
      day: string;
      steps: number | null;
      sleepSeconds: number | null;
      sleepScore: number | null;
    }[];
    total: number;
  } = await response.json();
  return (
    <Card title="Sono e passos">
      {result.items.length ? (
        <>
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Passos</th>
                <th>Tempo de sono</th>
                <th>Pontuação de sono Garmin</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((row) => {
                const minutes =
                  row.sleepSeconds === null
                    ? null
                    : Math.round(row.sleepSeconds / 60);
                return (
                  <tr key={row.day}>
                    <td>{row.day.split('-').reverse().join('/')}</td>
                    <td>{row.steps?.toLocaleString('pt-BR') ?? '—'}</td>
                    <td>
                      {minutes === null
                        ? '—'
                        : Math.floor(minutes / 60) +
                          ' h ' +
                          (minutes % 60) +
                          ' min'}
                    </td>
                    <td>{row.sleepScore ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pagination
            label="Paginação de sono e passos"
            page={page}
            total={result.total}
            limit={limit}
            href={(n) => '?secao=saude&page=' + n + '&limit=' + limit}
          />
        </>
      ) : (
        <p>Aguardando o primeiro registro de sono ou passos da Garmin.</p>
      )}
    </Card>
  );
}
