import Link from 'next/link';
import { Card } from '../../components/ui';
import { Pagination } from '../../components/pagination';
import { DateInput } from '../../components/date-input';
import { Select } from '../../components/select';
import { serverApi } from '../../lib/server-auth';
import {
  duration,
  formatNumber,
  formatPace,
  sports,
  type ActivityList,
} from './types';

export async function AthleteComparison({
  athleteId,
  filters,
  context,
}: {
  athleteId: string;
  context?: Record<string, string>;
  filters: {
    sport?: string;
    from?: string;
    to?: string;
    page?: string;
    limit?: string;
  };
}) {
  const query = new URLSearchParams({ athleteId });
  for (const key of ['sport', 'from', 'to', 'page', 'limit'] as const) {
    if (filters[key]) query.set(key, filters[key]);
  }
  const response = await serverApi('/activities?' + query);
  const result: ActivityList | null = response.ok
    ? await response.json()
    : null;
  const profile = context
    ? '/assistente'
    : '/alunos/' + encodeURIComponent(athleteId);
  const scope = context ?? { secao: 'comparacao' };
  return (
    <Card title="Comparar sessões">
      <form className="activity-filters" method="get">
        {Object.entries(scope).map(([key, value]) => (
          <input key={key} type="hidden" name={key} value={value} />
        ))}
        <label>
          Modalidade
          <Select name="sport" defaultValue={filters.sport ?? ''}>
            <option value="">Todas</option>
            {Object.entries(sports).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label>
          De
          <DateInput
            aria-label="Data inicial"
            name="from"
            defaultValue={filters.from ?? ''}
          />
        </label>
        <label>
          Até
          <DateInput
            aria-label="Data final"
            name="to"
            defaultValue={filters.to ?? ''}
          />
        </label>
        <button className="button primary-button">Filtrar</button>
        <Link
          className="button"
          href={profile + '?' + new URLSearchParams(scope)}
        >
          Limpar
        </Link>
      </form>
      {!result ? (
        <p role="status">
          Não foi possível consultar as sessões. Confira os filtros e tente
          novamente.
        </p>
      ) : !result.total ? (
        <p>Nenhuma sessão encontrada neste período.</p>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <caption className="sr-only">
                Métricas das sessões do aluno
              </caption>
              <thead>
                <tr>
                  {[
                    'Treino',
                    'Data',
                    'Distância',
                    'Duração',
                    'Ritmo médio',
                    'FC média',
                  ].map((label) => (
                    <th key={label} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link
                        href={
                          '/analise-esportiva/' + encodeURIComponent(item.id)
                        }
                      >
                        {item.name || sports[item.sport] || item.sport}
                      </Link>
                      {item.isSynthetic && ' · Simulado'}
                    </td>
                    <td>
                      {new Date(item.startedAt).toLocaleDateString('pt-BR', {
                        timeZone: 'America/Sao_Paulo',
                      })}
                    </td>
                    <td>{formatNumber(item.distanceMeters, ' km', 1000)}</td>
                    <td>{duration(item.durationSeconds)}</td>
                    <td>{formatPace(item.paceSecondsPerKm)}</td>
                    <td>{formatNumber(item.avgHeartRateBpm, ' bpm')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            label="Paginação das sessões"
            page={result.page}
            total={result.total}
            limit={result.limit}
            href={(page) => {
              const next = new URLSearchParams(query);
              next.delete('athleteId');
              for (const [key, value] of Object.entries(scope))
                next.set(key, value);
              next.set('page', String(page));
              return profile + '?' + next;
            }}
          />
        </>
      )}
    </Card>
  );
}
