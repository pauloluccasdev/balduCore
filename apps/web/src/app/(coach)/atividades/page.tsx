import { Pagination } from '../../../components/pagination';
import { DateInput } from '../../../components/date-input';
import { Select } from '../../../components/select';
import Link from 'next/link';
import { requireCoach, serverApi } from '../../../lib/server-auth';
import { MetricCard } from '../../../components/ui';
import { ActivityTable } from '../../../features/activities/activity-table';
import {
  type ActivityList,
  sports,
  formatNumber,
  duration,
} from '../../../features/activities/types';
export default async function Activities({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireCoach();
  const params = await searchParams;
  const get = (name: string) =>
    typeof params[name] === 'string' ? (params[name] as string) : '';
  const query = new URLSearchParams();
  for (const key of ['q', 'athleteId', 'sport', 'from', 'to', 'page', 'limit'])
    if (get(key)) query.set(key, get(key));
  const response = await serverApi(`/activities?${query}`);
  const data: ActivityList = response.ok
    ? await response.json()
    : {
        items: [],
        total: 0,
        page: 1,
        limit: 5,
        stats: {
          distanceMeters: null,
          durationSeconds: null,
          distanceCount: 0,
          durationCount: 0,
        },
      };
  const pageHref = (page: number) => {
    const next = new URLSearchParams(query);
    next.set('page', String(page));
    return `/atividades?${next}`;
  };
  return (
    <main id="dashboard" className="main-content" tabIndex={-1}>
      <header className="page-header">
        <div>
          <h1>Atividades dos Alunos</h1>
          <p className="subtitle">
            Consulte os treinos por aluno, modalidade ou período.
          </p>
        </div>
      </header>
      <section
        className="metrics-grid history-metrics"
        aria-label="Indicadores do histórico filtrado"
      >
        <MetricCard label="Atividades" description="Resultado dos filtros">
          {data.total}
        </MetricCard>
        <MetricCard
          label="Distância disponível"
          description={`${data.stats.distanceCount} atividades com distância`}
        >
          {formatNumber(data.stats.distanceMeters, ' km', 1000)}
        </MetricCard>
        <MetricCard
          label="Tempo disponível"
          description={`${data.stats.durationCount} atividades com duração`}
        >
          {duration(data.stats.durationSeconds)}
        </MetricCard>
      </section>
      <form className="activity-filters" method="get">
        <label>
          Buscar aluno
          <input
            name="q"
            defaultValue={get('q')}
            placeholder="Nome do aluno"
            maxLength={120}
          />
        </label>
        {get('athleteId') && (
          <input type="hidden" name="athleteId" value={get('athleteId')} />
        )}
        <label>
          Modalidade
          <Select
            aria-label="Modalidade"
            name="sport"
            defaultValue={get('sport')}
          >
            <option value="">Todas</option>
            {Object.entries(sports).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label>
          De
          <DateInput aria-label="De" name="from" defaultValue={get('from')} />
        </label>
        <label>
          Até
          <DateInput aria-label="Até" name="to" defaultValue={get('to')} />
        </label>
        <div className="history-filter-actions">
          <button className="button primary-button">Filtrar</button>
          <Link className="button" href="/atividades">
            Limpar
          </Link>
        </div>
      </form>
      {!response.ok ? (
        <p role="alert">
          {response.status === 400
            ? 'Filtros inválidos. Revise o período e os valores.'
            : 'Não foi possível carregar atividades. Tente novamente.'}
        </p>
      ) : (
        <>
          <ActivityTable
            key={query.toString()}
            items={data.items}
            filtered={['q', 'athleteId', 'sport', 'from', 'to'].some((key) =>
              Boolean(get(key)),
            )}
          />
          {data.total > 0 && (
            <Pagination
              label="Paginação de atividades"
              page={data.page}
              total={data.total}
              limit={data.limit}
              href={pageHref}
            />
          )}
        </>
      )}
    </main>
  );
}
