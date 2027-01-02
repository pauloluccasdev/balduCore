import { Footprints, Moon } from 'lucide-react';
import { Card } from '../../components/ui';
import { Pagination } from '../../components/pagination';
import { serverApi } from '../../lib/server-auth';

export async function WellnessHistory({
  athleteId,
  context,
  page,
  limit,
}: {
  athleteId: string;
  context: Record<string, string>;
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
        <p className="empty-state" role="status">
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
          <div
            className="table-scroll"
            role="region"
            aria-label="Histórico diário de sono e passos"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Passos</th>
                  <th scope="col">Tempo de sono</th>
                  <th scope="col">Pontuação de sono Garmin</th>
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
          </div>
          <Pagination
            label="Paginação de sono e passos"
            page={page}
            total={result.total}
            limit={limit}
            href={(n) =>
              '?' +
              new URLSearchParams({
                ...context,
                page: String(n),
                limit: String(limit),
              })
            }
          />
        </>
      ) : (
        <div className="wellness-empty">
          <dl aria-label="Dados diários do aluno">
            <div>
              <dt>
                <Moon size={18} aria-hidden /> Sono
              </dt>
              <dd>Nenhuma noite registrada</dd>
            </div>
            <div>
              <dt>
                <Footprints size={18} aria-hidden /> Passos
              </dt>
              <dd>Nenhuma contagem recebida</dd>
            </div>
          </dl>
          <p>
            O histórico é atualizado automaticamente quando o Garmin Connect
            compartilha os dados do aluno.
          </p>
        </div>
      )}
    </Card>
  );
}
