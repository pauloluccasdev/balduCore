'use client';
import {
  notifyError,
  notifyLoading,
  notifySuccess,
} from '../../components/toast';
import { AIReading } from '../assistant/ai-reading';
import { AssistantDemo } from './assistant-demo';
import { ChevronDown } from 'lucide-react';
import { duration } from '../activities/types';
import { Pagination } from '../../components/pagination';
import { Select } from '../../components/select';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Card, Badge, MetricCard } from '../../components/ui';
import { mutate } from '../../lib/client-api';
import { sports, sources, formatNumber, formatPace } from '../activities/types';
import {
  type Workspace,
  type Selection,
  type Comparison,
  type AnalysisEvent,
  basisLabels,
  eventLabels,
} from './types';
const Charts = dynamic(
  () => import('./charts').then((module) => module.Charts),
  { ssr: false, loading: () => <p role="status">Carregando gráficos…</p> },
);
const statusLabels: Record<string, string> = {
  not_requested: 'Ainda não solicitada',
  queued: 'Na fila',
  processing: 'Processando',
  retry: 'Aguardando nova tentativa',
  completed: 'Concluída',
  failed: 'Falhou',
  cancelled: 'Cancelada',
};
function SegmentCard({
  comparison,
  index,
}: {
  comparison: Comparison;
  index: number;
}) {
  const result = comparison.segments[index];
  return (
    <div className="segment-result">
      <h3>Trecho {index === 0 ? 'A' : 'B'}</h3>
      {!result.available ? (
        <p>Sem observações suficientes nesta seleção.</p>
      ) : (
        <>
          <p className="muted small">
            Limites efetivos:{' '}
            {formatNumber(
              result.actual
                ? result.actual.from +
                    (result.requested.kind === 'splits' ? 1 : 0)
                : null,
            )}{' '}
            →{' '}
            {formatNumber(
              result.actual
                ? result.actual.to +
                    (result.requested.kind === 'splits' ? 1 : 0)
                : null,
            )}{' '}
            (
            {result.requested.kind === 'time'
              ? 's'
              : result.requested.kind === 'distance'
                ? 'm'
                : 'volta'}
            ).
          </p>
          <dl className="profile-status">
            <dt>Distância / tempo</dt>
            <dd>
              {formatNumber(result.distanceMeters ?? null, ' m')} /{' '}
              {formatNumber(result.durationSeconds ?? null, ' s')}
            </dd>
            <dt>Ritmo · {basisLabels[result.basis ?? 'unavailable']}</dt>
            <dd>{formatPace(result.paceSecondsPerKm ?? null)}</dd>
            <dt>Amostras / voltas</dt>
            <dd>
              {result.sampleCount ?? 0} / {result.splitCount ?? 0}
            </dd>
            <dt>Lacunas &gt; 30 s</dt>
            <dd>{result.gaps ?? '—'}</dd>
            {result.heartRate && (
              <>
                <dt>FC das amostras (média / mín. / máx.)</dt>
                <dd>
                  {formatNumber(result.heartRate.mean, ' bpm')} /{' '}
                  {formatNumber(result.heartRate.min)} /{' '}
                  {formatNumber(result.heartRate.max)} ·{' '}
                  {result.heartRate.count} valores, {result.heartRate.missing}{' '}
                  ausentes
                </dd>
              </>
            )}
            {result.cadence && (
              <>
                <dt>Cadência das amostras (média / mín. / máx.)</dt>
                <dd>
                  {formatNumber(result.cadence.mean, ' ciclos/min')} /{' '}
                  {formatNumber(result.cadence.min)} /{' '}
                  {formatNumber(result.cadence.max)} · {result.cadence.count}{' '}
                  valores
                </dd>
              </>
            )}
          </dl>
          {result.incomplete && (
            <p className="muted small">
              Dados incompletos; métricas indisponíveis foram preservadas.
            </p>
          )}
        </>
      )}
    </div>
  );
}
export function AnalysisWorkspace({ initial }: { initial: Workspace }) {
  const [workspace, setWorkspace] = useState(initial),
    [a, setA] = useState<Selection>({ kind: 'time', from: 0, to: 300 }),
    [b, setB] = useState<Selection>({ kind: 'time', from: 300, to: 600 });
  const [comparison, setComparison] = useState<Comparison | null>(null),
    [busy, setBusy] = useState(false),
    [anchor, setAnchor] = useState<number | null>(null);
  const [selectionActive, setSelectionActive] = useState(false);
  const activity = workspace.activity,
    result = workspace.analysis.result;
  const [detailAttempt, setDetailAttempt] = useState(0);
  const [detailState, setDetailState] = useState<'idle' | 'loading' | 'failed'>(
    'idle',
  );
  useEffect(() => {
    if (
      initial.activity.source !== 'garmin_personal' ||
      initial.splits.total ||
      initial.series.channels.some((channel) => channel.knownCount)
    )
      return;
    let active = true;
    const dismiss = notifyLoading('Buscando medições na Garmin…');
    async function load() {
      setDetailState('loading');
      try {
        await mutate(
          '/garmin/personal/activities/' + initial.activity.id + '/original',
          'POST',
          {},
        );
        const response = await fetch(
          '/api/activities/' + initial.activity.id + '/analysis?axis=time',
          { cache: 'no-store' },
        );
        if (!response.ok)
          throw new Error('Não foi possível atualizar a análise.');
        const refreshed: Workspace = await response.json();
        if (active) {
          setWorkspace(refreshed);
          notifySuccess('Consulta à Garmin concluída.');
          setDetailState('idle');
        }
      } catch (error) {
        if (active) {
          setDetailState('failed');
          notifyError(
            error instanceof Error
              ? error.message
              : 'Não foi possível carregar os gráficos.',
          );
        }
      } finally {
        dismiss();
      }
    }
    void load();
    return () => {
      active = false;
      dismiss();
    };
  }, [initial, detailAttempt]);
  async function reload(
    axis = workspace.series.axis,
    eventPage = workspace.eventPage,
    splitPage = workspace.splitPage,
    splitLimit = workspace.splits.limit,
  ) {
    const response = await fetch(
      `/api/activities/${activity.id}/analysis?axis=${axis}&eventPage=${eventPage}&splitPage=${splitPage}&splitLimit=${splitLimit}`,
      { cache: 'no-store' },
    );
    if (!response.ok)
      throw new Error(
        response.status === 404
          ? 'Atividade indisponível. Verifique o vínculo.'
          : 'Não foi possível atualizar a análise.',
      );
    const next: Workspace = await response.json();
    setWorkspace(next);
    if (
      next.activity.dataHash !== activity.dataHash ||
      next.activity.revision !== activity.revision
    ) {
      setComparison(null);
      setSelectionActive(false);
      notifySuccess('Atividade atualizada. Selecione os trechos novamente.');
      setAnchor(null);
    }
    return next.analysis.status;
  }
  async function action(run: () => Promise<unknown>) {
    setBusy(true);

    try {
      await run();
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : 'Não foi possível concluir.',
      );
    } finally {
      setBusy(false);
    }
  }
  const request = () =>
    action(async () => {
      await mutate(`/activities/${activity.id}/analysis`, 'POST', {});
      const status = await reload();
      if (status === 'failed')
        notifyError('Falha ao calcular a análise. Tente novamente.');
      else
        notifySuccess(
          status === 'completed'
            ? 'Análise concluída.'
            : 'Análise solicitada. Consulte o andamento em Atualizar status.',
        );
    });
  const inspect = () =>
    action(async () => {
      const normalized = (value: Selection) => ({
        ...value,
        from:
          value.kind === 'distance'
            ? value.from * 1000
            : value.kind === 'splits'
              ? value.from - 1
              : value.from,
        to:
          value.kind === 'distance'
            ? value.to * 1000
            : value.kind === 'splits'
              ? value.to - 1
              : value.to,
      });
      const response: Comparison = await mutate(
        `/activities/${activity.id}/analysis/compare`,
        'POST',
        {
          inputRevision: activity.revision,
          inputHash: activity.dataHash,
          segments: [normalized(a), normalized(b)],
        },
      );
      setComparison(response);
      setSelectionActive(true);
    });
  function point(x: number) {
    if (busy) return;
    const value = workspace.series.axis === 'distance' ? x / 1000 : x;
    setComparison(null);
    setSelectionActive(true);
    if (anchor === null) {
      setAnchor(value);
      setA({ kind: workspace.series.axis, from: value, to: value });
    } else {
      setA({
        kind: workspace.series.axis,
        from: Math.min(value, anchor),
        to: Math.max(value, anchor),
      });
      setAnchor(null);
    }
  }
  function selectSplit(ordinal: number) {
    setA({ kind: 'splits', from: ordinal + 1, to: ordinal + 1 });
    setComparison(null);
    setSelectionActive(true);
    setAnchor(null);
  }
  function selectEvent(event: AnalysisEvent) {
    setA({
      kind: 'splits',
      from: event.previous.ordinal + 1,
      to: event.previous.ordinal + 1,
    });
    setB({
      kind: 'splits',
      from: event.current.ordinal + 1,
      to: event.current.ordinal + 1,
    });
    setComparison(null);
    setSelectionActive(true);
    setAnchor(null);
    const metric = {
      pace_change: 'pace',
      heart_rate_change: 'heartRate',
      cadence_change: 'cadence',
    }[event.type];
    const target =
      document.getElementById('analysis-chart-' + metric) ??
      document.getElementById('activity-charts') ??
      document.getElementById('segment-comparison');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }
  let range: [number, number] | null =
    a.kind === workspace.series.axis
      ? [
          a.from * (a.kind === 'distance' ? 1000 : 1),
          a.to * (a.kind === 'distance' ? 1000 : 1),
        ]
      : null;
  if (a.kind === 'splits' && workspace.series.axis === 'time') {
    const first = workspace.splits.items.find(
        (split) => split.ordinal === a.from - 1,
      ),
      last = workspace.splits.items.find((split) => split.ordinal === a.to - 1);
    if (first?.startedAt && last?.endedAt)
      range = [
        (new Date(first.startedAt).getTime() -
          new Date(activity.startedAt).getTime()) /
          1000,
        (new Date(last.endedAt).getTime() -
          new Date(activity.startedAt).getTime()) /
          1000,
      ];
  }
  if (!selectionActive) range = null;
  const hasCharts = workspace.series.channels.some(
    (channel) => channel.points.length > 0,
  );
  const hasSegments = hasCharts || workspace.splits.total > 0;
  const distance = activity.distanceMeters;
  const pace =
    distance && distance > 0 && activity.durationSeconds
      ? activity.durationSeconds / (distance / 1000)
      : null;
  return (
    <main id="dashboard" className="main-content analysis-page" tabIndex={-1}>
      <header className="page-header activity-overview">
        <div>
          <Link
            className="activity-owner"
            href={`/alunos/${activity.athleteId}`}
          >
            {activity.athleteName}
          </Link>
          <h1>
            {activity.name ||
              (activity.sport === 'other'
                ? 'Outra modalidade'
                : sports[activity.sport])}
          </h1>
          <p className="subtitle">
            {new Date(activity.startedAt).toLocaleString('pt-BR', {
              timeZone: 'America/Sao_Paulo',
            })}{' '}
            · {sources[activity.source]}
          </p>
        </div>
        <div className="activity-detail-actions">
          {activity.isSynthetic && (
            <Badge tone="warning">Dados sintéticos</Badge>
          )}
          <Link className="button" href={`/atividades/${activity.id}`}>
            Detalhes da atividade
          </Link>
          <Link
            className="button primary-button"
            href={`/atividades/${activity.id}/feedback`}
          >
            Notas do treinador
          </Link>
        </div>
      </header>
      <div className="analysis-main">
        <section
          aria-label="Resumo do treino"
          className="detail-metric-row performance-stats"
        >
          {activity.durationSeconds !== null && (
            <MetricCard label="Duração">
              {duration(activity.durationSeconds)}
            </MetricCard>
          )}
          {distance !== null &&
            (distance > 0 || activity.sport !== 'other') && (
              <MetricCard label="Distância">
                {formatNumber(distance, ' km', 1000)}
              </MetricCard>
            )}
          {pace !== null && (
            <MetricCard label="Ritmo médio">{formatPace(pace)}</MetricCard>
          )}
          {activity.avgHeartRateBpm !== null && (
            <MetricCard label="FC média">
              {formatNumber(activity.avgHeartRateBpm, ' bpm')}
            </MetricCard>
          )}
          {activity.maxHeartRateBpm !== null && (
            <MetricCard label="FC máxima">
              {formatNumber(activity.maxHeartRateBpm, ' bpm')}
            </MetricCard>
          )}
          {activity.elapsedSeconds !== null &&
            activity.elapsedSeconds !== activity.durationSeconds && (
              <MetricCard label="Tempo decorrido">
                {duration(activity.elapsedSeconds)}
              </MetricCard>
            )}
          {activity.avgCadenceRpm !== null && (
            <MetricCard label="Cadência média">
              {formatNumber(activity.avgCadenceRpm, ' ciclos/min')}
            </MetricCard>
          )}
          {activity.totalAscentMeters !== null && (
            <MetricCard label="Ganho de elevação">
              {formatNumber(activity.totalAscentMeters, ' m')}
            </MetricCard>
          )}
        </section>
        <AIReading
          key={activity.id + '-' + activity.revision}
          activityId={activity.id}
          athleteId={activity.athleteId}
          activityLabel={
            activity.athleteName +
            ' · ' +
            (activity.name || sports[activity.sport])
          }
          eligible={
            process.env.NODE_ENV === 'development' &&
            activity.isSynthetic &&
            ['manual_fit', 'garmin_mock'].includes(activity.source)
          }
          href={'/atividades/' + activity.id}
        />
        {process.env.NODE_ENV === 'development' && (
          <details>
            <summary>Testar com corrida fictícia (sem histórico)</summary>
            <AssistantDemo key={activity.id} activityId={activity.id} />
          </details>
        )}
        <Card
          title="Dados para análise"
          className="analysis-summary"
          aside={
            <div className="analysis-status-actions">
              <Badge>{statusLabels[workspace.analysis.status]}</Badge>
              <button
                className="button"
                disabled={busy}
                onClick={() => void action(() => reload())}
              >
                Atualizar status
              </button>
            </div>
          }
        >
          {result ? (
            <dl className="analysis-counts">
              <div>
                <dt>Amostras registradas</dt>
                <dd>{result.sampleCount}</dd>
              </div>
              <div>
                <dt>Voltas registradas</dt>
                <dd>{result.splitCount}</dd>
              </div>
              <div>
                <dt>Eventos identificados</dt>
                <dd>{result.eventCount}</dd>
              </div>
            </dl>
          ) : !hasSegments &&
            detailState === 'idle' &&
            initial.activity.source !== 'garmin_personal' ? (
            <p className="muted small">
              A origem forneceu apenas o resumo da atividade.
            </p>
          ) : null}
          <div className="analysis-toolbar">
            {['not_requested', 'failed', 'cancelled'].includes(
              workspace.analysis.status,
            ) && (
              <button
                className="button primary-button"
                disabled={busy}
                onClick={() => void request()}
              >
                {workspace.analysis.status === 'failed'
                  ? 'Tentar análise novamente'
                  : 'Calcular análise'}
              </button>
            )}
          </div>
          {detailState === 'failed' && (
            <button
              className="button"
              onClick={() => setDetailAttempt((n) => n + 1)}
            >
              Tentar carregar os gráficos novamente
            </button>
          )}
          {workspace.analysis.obsolete && (
            <p role="status">
              A análise anterior está obsoleta. Solicite a análise da revisão
              atual.
            </p>
          )}
        </Card>
        {hasCharts && (
          <div id="activity-charts" tabIndex={-1}>
            <div className="analysis-toolbar chart-axis">
              <label>
                Eixo dos gráficos
                <Select
                  aria-label="Eixo dos gráficos"
                  value={workspace.series.axis}
                  disabled={busy}
                  onChange={(event) => {
                    const axis = event.target.value as 'time' | 'distance';
                    setAnchor(null);
                    void action(() => reload(axis));
                  }}
                >
                  <option value="time">Tempo decorrido</option>
                  <option
                    value="distance"
                    disabled={!workspace.series.distanceAxisAvailable}
                  >
                    Distância acumulada
                  </option>
                </Select>
              </label>
            </div>
            <Charts workspace={workspace} range={range} onPoint={point} />
          </div>
        )}
        {hasSegments && (
          <Card title="Comparação por segmentos">
            <p className="muted small">
              Dois cliques no gráfico selecionam os limites do trecho A. Use os
              controles para teclado, celular e comparação. Limites ajustados
              aos dados observados, sem interpolação.
            </p>
            <form
              id="segment-comparison"
              tabIndex={-1}
              className="analysis-selections"
              onSubmit={(event) => {
                event.preventDefault();
                void inspect();
              }}
            >
              {(
                [
                  { name: 'A', value: a, set: setA },
                  { name: 'B', value: b, set: setB },
                ] as const
              ).map(({ name, value, set }) => (
                <fieldset key={name} disabled={busy}>
                  <legend>Trecho {name}</legend>
                  <label>
                    Tipo do trecho {name}
                    <Select
                      aria-label={`Tipo do trecho ${name}`}
                      value={value.kind}
                      onChange={(event) => {
                        set({
                          kind: event.target.value as Selection['kind'],
                          from: event.target.value === 'splits' ? 1 : 0,
                          to: event.target.value === 'splits' ? 1 : 300,
                        });
                        setComparison(null);
                        setSelectionActive(true);
                      }}
                    >
                      <option value="time">Tempo (s)</option>
                      <option
                        value="distance"
                        disabled={!workspace.series.distanceAxisAvailable}
                      >
                        Distância (km)
                      </option>
                      <option value="splits">Número da volta</option>
                    </Select>
                  </label>
                  <label>
                    Início do trecho {name}
                    <input
                      type="number"
                      step={value.kind === 'splits' ? 1 : 'any'}
                      min={
                        value.kind === 'splits'
                          ? 1
                          : value.kind === 'time'
                            ? -604800
                            : 0
                      }
                      value={value.from}
                      required
                      onChange={(event) => {
                        set({ ...value, from: Number(event.target.value) });
                        setComparison(null);
                        setSelectionActive(true);
                      }}
                    />
                  </label>
                  <label>
                    Fim do trecho {name}
                    <input
                      type="number"
                      step={value.kind === 'splits' ? 1 : 'any'}
                      min={value.from}
                      value={value.to}
                      required
                      onChange={(event) => {
                        set({ ...value, to: Number(event.target.value) });
                        setComparison(null);
                        setSelectionActive(true);
                      }}
                    />
                  </label>
                </fieldset>
              ))}
              <button className="button primary-button" disabled={busy}>
                Comparar trechos
              </button>
              <button
                className="button"
                type="button"
                disabled={busy}
                onClick={() => {
                  setComparison(null);
                  setA({ kind: 'time', from: 0, to: 300 });
                  setB({ kind: 'time', from: 300, to: 600 });
                  setSelectionActive(false);
                  setAnchor(null);
                }}
              >
                Limpar seleção
              </button>
            </form>
            {comparison && (
              <>
                <div className="analysis-segment-results">
                  <SegmentCard comparison={comparison} index={0} />
                  <SegmentCard comparison={comparison} index={1} />
                </div>
                <p role="status">
                  {comparison.comparable
                    ? `Diferença de ritmo (B − A): ${formatNumber(comparison.paceDeltaSecondsPerKm, ' s/km')}.`
                    : 'Bases temporais diferentes ou dados indisponíveis; ritmos não comparados.'}
                </p>
                <p className="muted small">
                  Médias de sensores são aritméticas das amostras disponíveis,
                  sem ponderação pelo tempo. Trechos de amostras usam tempo
                  decorrido; voltas usam sua base recebida.
                </p>
              </>
            )}
          </Card>
        )}
        {workspace.splits.total > 0 && (
          <Card title={`Voltas registradas (${workspace.splits.total})`}>
            <p className="muted small">
              Cada volta é um trecho que o dispositivo registrou separadamente
              durante o treino.
            </p>
            <div
              className="table-scroll activities-scroll"
              tabIndex={0}
              role="region"
              aria-label="Voltas da análise"
            >
              <table>
                <thead>
                  <tr>
                    <th>Volta</th>
                    <th>Distância</th>
                    <th>Ritmo</th>
                    <th>FC média</th>
                    <th>Cadência</th>
                    <th>Base</th>
                    <th>Selecionar</th>
                  </tr>
                </thead>
                <tbody>
                  {workspace.splits.items.map((split) => {
                    const duration = split.timerSeconds ?? split.elapsedSeconds;
                    return (
                      <tr key={split.ordinal}>
                        <td>{split.ordinal + 1}</td>
                        <td>{formatNumber(split.distanceMeters, ' m')}</td>
                        <td>
                          {formatPace(
                            split.distanceMeters !== null &&
                              split.distanceMeters > 0 &&
                              duration !== null &&
                              duration > 0
                              ? duration / (split.distanceMeters / 1000)
                              : null,
                          )}
                        </td>
                        <td>{formatNumber(split.avgHeartRateBpm, ' bpm')}</td>
                        <td>
                          {formatNumber(split.avgCadenceRpm, ' ciclos/min')}
                        </td>
                        <td>
                          {split.timerSeconds !== null
                            ? 'cronômetro'
                            : split.elapsedSeconds !== null
                              ? 'decorrido'
                              : '—'}
                        </td>
                        <td>
                          <button
                            className="button"
                            disabled={busy}
                            onClick={() => selectSplit(split.ordinal)}
                          >
                            Selecionar volta {split.ordinal + 1}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!workspace.splits.total && (
              <p className="empty-state">Nenhuma volta registrada.</p>
            )}
            <Pagination
              label="Paginação de voltas"
              page={workspace.splitPage}
              total={workspace.splits.total}
              limit={workspace.splits.limit}
              onLimit={(n) =>
                void action(() =>
                  reload(workspace.series.axis, workspace.eventPage, 1, n),
                )
              }
              busy={busy}
              onPage={(n) =>
                void action(() =>
                  reload(workspace.series.axis, workspace.eventPage, n),
                )
              }
            />
          </Card>
        )}
        {(hasSegments || Boolean(result?.eventCount)) && (
          <Card
            title="Eventos detectados"
            aside={<Badge>{result?.eventCount ?? 0} eventos</Badge>}
          >
            {!result ? (
              <p className="empty-state">
                Resultado ainda indisponível. Solicite ou atualize o
                processamento.
              </p>
            ) : !result.eventCount ? (
              <p className="empty-state">
                Nenhuma diferença atende às regras nesta atividade. Splits
                incompletos ou não comparáveis não geram eventos.
              </p>
            ) : (
              <>
                <div className="analysis-events">
                  {result.events.map((event) => (
                    <article className="analysis-event" key={event.id}>
                      <h3>{eventLabels[event.type]}</h3>
                      <p>
                        Voltas {event.previous.ordinal + 1} →{' '}
                        {event.current.ordinal + 1}:{' '}
                        {event.direction === 'increase' ? 'aumento' : 'redução'}{' '}
                        de{' '}
                        {formatNumber(
                          Math.abs(event.delta),
                          event.type === 'pace_change'
                            ? ' s/km'
                            : event.type === 'heart_rate_change'
                              ? ' bpm'
                              : ' ciclos/min',
                        )}
                        {event.relativeDelta !== null
                          ? ` (${formatNumber(Math.abs(event.relativeDelta) * 100)}%)`
                          : ''}
                        .
                      </p>
                      <details>
                        <summary>
                          Evidências e regra{' '}
                          <ChevronDown size={16} aria-hidden="true" />
                        </summary>
                        <p>
                          Regra {workspace.analysis.version}: limiar ≥{' '}
                          {event.absoluteThreshold}
                          {event.relativeThreshold !== null
                            ? ` e ≥ ${event.relativeThreshold * 100}%`
                            : ''}
                          . Base: {basisLabels[event.current.basis]}.
                        </p>
                        <p>
                          Anterior:{' '}
                          {formatNumber(event.previous.distanceMeters, ' m')} /{' '}
                          {formatNumber(event.previous.durationSeconds, ' s')};
                          FC {formatNumber(event.previous.heartRateBpm, ' bpm')}
                          ; cadência{' '}
                          {formatNumber(
                            event.previous.cadenceRpm,
                            ' ciclos/min',
                          )}
                          .
                        </p>
                        <p>
                          Atual:{' '}
                          {formatNumber(event.current.distanceMeters, ' m')} /{' '}
                          {formatNumber(event.current.durationSeconds, ' s')};
                          FC {formatNumber(event.current.heartRateBpm, ' bpm')};
                          cadência{' '}
                          {formatNumber(
                            event.current.cadenceRpm,
                            ' ciclos/min',
                          )}
                          .
                        </p>
                        {event.distanceMissing && (
                          <p>
                            Distância ausente em uma das voltas; comparabilidade
                            limitada.
                          </p>
                        )}
                        <p>
                          Revisão {activity.revision}. Estes valores não
                          comprovam causa ou sensação do aluno.
                        </p>
                      </details>
                      <button
                        className="button"
                        disabled={busy}
                        onClick={() => selectEvent(event)}
                      >
                        Investigar voltas {event.previous.ordinal + 1} e{' '}
                        {event.current.ordinal + 1}
                      </button>
                    </article>
                  ))}
                </div>
                <nav className="pagination" aria-label="Paginação de eventos">
                  {workspace.eventPage > 1 && (
                    <button
                      className="button"
                      disabled={busy}
                      onClick={() =>
                        void action(() =>
                          reload(
                            workspace.series.axis,
                            workspace.eventPage - 1,
                          ),
                        )
                      }
                    >
                      Eventos anteriores
                    </button>
                  )}
                  {workspace.eventPage * 50 < result.eventCount && (
                    <button
                      className="button"
                      disabled={busy}
                      onClick={() =>
                        void action(() =>
                          reload(
                            workspace.series.axis,
                            workspace.eventPage + 1,
                          ),
                        )
                      }
                    >
                      Próximos eventos
                    </button>
                  )}
                </nav>
              </>
            )}
          </Card>
        )}
      </div>
    </main>
  );
}
