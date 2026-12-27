import { Pagination } from '../../../../components/pagination';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireCoach, serverApi } from '../../../../lib/server-auth';
import { Card, Badge, MetricCard } from '../../../../components/ui';
import {
  type Activity,
  sports,
  sources,
  formatNumber,
  formatPace,
  duration,
} from '../../../../features/activities/types';
interface Sample {
  ordinal: number;
  timestamp: string;
  distanceMeters: number | null;
  speedMetersPerSecond: number | null;
  heartRateBpm: number | null;
  cadenceRpm: number | null;
  altitudeMeters: number | null;
}
interface Split {
  ordinal: number;
  distanceMeters: number | null;
  timerSeconds: number | null;
  elapsedSeconds: number | null;
  avgHeartRateBpm: number | null;
  avgCadenceRpm: number | null;
}

export default async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireCoach();
  const { id } = await params;
  const search = await searchParams;
  const number = (key: string) =>
    typeof search[key] === 'string' && /^\d+$/.test(search[key])
      ? Math.min(10000, Math.max(1, Number(search[key])))
      : 1;
  const samplePage = number('samples'),
    splitPage = number('splits');
  const response = await serverApi(`/activities/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('Não foi possível carregar atividade.');
  const item: Activity = await response.json();
  const size = (key: string) =>
    [5, 10, 20, 50, 100].includes(Number(search[key]))
      ? Number(search[key])
      : 5;
  const [samplesResponse, splitsResponse] = await Promise.all([
    serverApi(
      `/activities/${id}/samples?page=${samplePage}&limit=${size('samplesLimit')}`,
    ),
    serverApi(
      `/activities/${id}/splits?page=${splitPage}&limit=${size('splitsLimit')}`,
    ),
  ]);
  if (!samplesResponse.ok || !splitsResponse.ok)
    throw new Error('Não foi possível carregar dados esportivos.');
  const samples: { items: Sample[]; total: number } =
    await samplesResponse.json();
  const splits: { items: Split[]; total: number } = await splitsResponse.json();
  const pagination = (page: number, total: number, key: string) => (
    <Pagination
      label={`Paginação de ${key === 'samples' ? 'amostras' : 'voltas'}`}
      page={page}
      total={total}
      limit={size(key + 'Limit')}
      pageKey={key}
      limitKey={key + 'Limit'}
      href={(n) =>
        `?samples=${key === 'samples' ? n : samplePage}&splits=${key === 'splits' ? n : splitPage}&samplesLimit=${size('samplesLimit')}&splitsLimit=${size('splitsLimit')}`
      }
    />
  );
  return (
    <main id="dashboard" className="main-content activity-detail" tabIndex={-1}>
      <header className="page-header">
        <div>
          <Link
            className="muted small"
            href={`/atividades?athleteId=${item.athleteId}`}
          >
            Histórico do aluno
          </Link>
          <h1>
            {item.sport === 'other' ? 'Outra modalidade' : sports[item.sport]} ·{' '}
            <Link
              className="activity-athlete-link"
              href={`/alunos/${item.athleteId}`}
            >
              {item.athleteName}
            </Link>
          </h1>
          <p className="subtitle">
            {new Date(item.startedAt).toLocaleString('pt-BR', {
              timeZone: 'America/Sao_Paulo',
            })}{' '}
            · {sources[item.source]}
          </p>
        </div>
        <div className="activity-detail-actions">
          {item.isSynthetic && <Badge tone="warning">Dados sintéticos</Badge>}{' '}
          <Link className="button" href={`/atividades/${item.id}/feedback`}>
            Notas do treinador
          </Link>
          <Link
            className="button primary-button"
            href={`/analise-esportiva/${item.id}`}
          >
            Analisar atividade
          </Link>
        </div>
      </header>
      <section className="detail-metric-row">
        {item.distanceMeters !== null &&
          (item.distanceMeters > 0 || item.sport !== 'other') && (
            <MetricCard label="Distância">
              {formatNumber(item.distanceMeters, ' km', 1000)}
            </MetricCard>
          )}
        {item.durationSeconds !== null && (
          <MetricCard label="Duração">
            {duration(item.durationSeconds)}
          </MetricCard>
        )}
        {item.paceSecondsPerKm !== null && (
          <MetricCard label="Ritmo médio">
            {formatPace(item.paceSecondsPerKm)}
          </MetricCard>
        )}
        {item.avgHeartRateBpm !== null && (
          <MetricCard label="FC média">
            {formatNumber(item.avgHeartRateBpm, ' bpm')}
          </MetricCard>
        )}
      </section>
      <Card title="Detalhes do registro">
        <dl className="activity-facts">
          {[
            ['Tempo decorrido', duration(item.elapsedSeconds)],
            ['Cronômetro', duration(item.timerSeconds)],
            ['Velocidade média', formatNumber(item.speedKmh, ' km/h')],
            ['Cadência média', formatNumber(item.avgCadenceRpm, ' ciclos/min')],
            ['Elevação acumulada', formatNumber(item.totalAscentMeters, ' m')],
            ['Origem', sources[item.source]],
          ]
            .filter(([, value]) => value && value !== '—')
            .map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
        {Boolean(item.possibleDuplicates) && (
          <p role="status">
            Há outra atividade com início e modalidade iguais em outra origem.
            Possível duplicata; os registros foram preservados.
          </p>
        )}
      </Card>
      {splits.total > 0 && (
        <Card title={`Voltas registradas (${splits.total})`}>
          <>
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Voltas da atividade"
            >
              <table>
                <thead>
                  <tr>
                    <th>Volta</th>
                    <th>Distância</th>
                    <th>Cronômetro</th>
                    <th>Decorrido</th>
                    <th>FC média</th>
                    <th>Cadência média</th>
                  </tr>
                </thead>
                <tbody>
                  {splits.items.map((split) => (
                    <tr key={split.ordinal}>
                      <td>{split.ordinal + 1}</td>
                      <td>{formatNumber(split.distanceMeters, ' m')}</td>
                      <td>{formatNumber(split.timerSeconds, ' s')}</td>
                      <td>{formatNumber(split.elapsedSeconds, ' s')}</td>
                      <td>{formatNumber(split.avgHeartRateBpm, ' bpm')}</td>
                      <td>
                        {formatNumber(split.avgCadenceRpm, ' ciclos/min')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pagination(splitPage, splits.total, 'splits')}
          </>
        </Card>
      )}
      {samples.total > 0 && (
        <Card title={`Amostras recebidas (${samples.total})`}>
          <>
            <div
              className="table-scroll activities-scroll"
              tabIndex={0}
              role="region"
              aria-label="Amostras da atividade"
            >
              <table>
                <thead>
                  <tr>
                    <th>Horário</th>
                    <th>Distância</th>
                    <th>Velocidade</th>
                    <th>FC</th>
                    <th>Cadência</th>
                    <th>Elevação</th>
                  </tr>
                </thead>
                <tbody>
                  {samples.items.map((sample) => (
                    <tr key={sample.ordinal}>
                      <td>
                        {new Date(sample.timestamp).toLocaleTimeString(
                          'pt-BR',
                          { timeZone: 'America/Sao_Paulo' },
                        )}
                      </td>
                      <td>{formatNumber(sample.distanceMeters, ' m')}</td>
                      <td>
                        {formatNumber(sample.speedMetersPerSecond, ' m/s')}
                      </td>
                      <td>{formatNumber(sample.heartRateBpm, ' bpm')}</td>
                      <td>{formatNumber(sample.cadenceRpm, ' ciclos/min')}</td>
                      <td>{formatNumber(sample.altitudeMeters, ' m')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pagination(samplePage, samples.total, 'samples')}
          </>
        </Card>
      )}
    </main>
  );
}
