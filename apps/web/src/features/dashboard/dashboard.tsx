'use client';
import { notifySuccess, notifyError } from '../../components/toast';
import { CreateAthlete } from '../athletes/create-athlete';
import { Select } from '../../components/select';
import { useState } from 'react';
import Link from 'next/link';
import { CoachDesk } from './coach-desk';
import { useRouter } from 'next/navigation';
import { Card, MetricCard } from '../../components/ui';
import { duration, formatNumber, sports } from '../activities/types';
import type { DashboardData } from './types';
export function Dashboard({
  reviewQueue,
  emailInvitations,
  initial,
  initialError,
  coachName,
  query,
}: {
  reviewQueue?: React.ReactNode;
  emailInvitations: boolean;
  initial: DashboardData | null;
  initialError: string;
  coachName: string;
  query: string;
}) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const filters = data?.filters ?? {
    period: [7, 30, 90].includes(
      Number(new URLSearchParams(query).get('period')),
    )
      ? Number(new URLSearchParams(query).get('period'))
      : 30,
    sport: new URLSearchParams(query).get('sport') ?? undefined,
    from: '',
    to: '',
  };
  async function refresh() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/dashboard?${query}`, {
        cache: 'no-store',
      });
      if (response.status === 401) {
        setData(null);
        window.location.assign('/login');
        return;
      }
      if (!response.ok)
        throw new Error(
          response.status === 400
            ? 'Filtros inválidos. Escolha 7, 30 ou 90 dias e uma modalidade válida.'
            : 'Não foi possível atualizar o dashboard. Tente novamente.',
        );
      setData(await response.json());
      router.refresh();
      notifySuccess('Dashboard atualizado.');
    } catch (cause) {
      notifyError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="coach-breadcrumb dashboard-toolbar">
        <nav aria-label="Caminho de navegação">
          <ol>
            <li>
              <strong aria-current="page">Dashboard</strong>
            </li>
          </ol>
        </nav>
        <button
          className="button"
          type="button"
          disabled={busy}
          onClick={() => void refresh()}
          title={
            data
              ? 'Última consulta em ' +
                new Date(data.generatedAt).toLocaleString('pt-BR', {
                  timeZone: 'America/Sao_Paulo',
                })
              : undefined
          }
        >
          {busy ? 'Atualizando…' : 'Atualizar dashboard'}
        </button>
      </div>
      <div className="app-shell">
        <main className="main-content coach-home" id="dashboard" tabIndex={-1}>
          <header className="page-header">
            <div>
              <h1>
                {(() => {
                  if (!initial) return 'Olá';
                  const hour = Number(
                    new Intl.DateTimeFormat('pt-BR', {
                      hour: '2-digit',
                      hourCycle: 'h23',
                      timeZone: 'America/Sao_Paulo',
                    }).format(new Date(initial.generatedAt)),
                  );
                  return hour < 12
                    ? 'Bom dia'
                    : hour < 18
                      ? 'Boa tarde'
                      : 'Boa noite';
                })()}
                , <span>{coachName.split(' ')[0]}</span>
              </h1>
            </div>
            <div className="header-actions">
              <form className="dashboard-filter" method="get">
                <div
                  className="period-switch"
                  role="group"
                  aria-label="Período das atividades"
                >
                  {[7, 30, 90].map((period) => (
                    <button
                      type="submit"
                      name="period"
                      value={period}
                      key={period}
                      aria-pressed={filters.period === period}
                    >
                      {period} dias
                    </button>
                  ))}
                </div>
                <label>
                  Modalidade
                  <Select
                    aria-label="Modalidade"
                    name="sport"
                    value={filters.sport ?? ''}
                    onChange={(event) => {
                      const params = new URLSearchParams(query);
                      params.set('period', String(filters.period));
                      if (event.target.value)
                        params.set('sport', event.target.value);
                      else params.delete('sport');
                      router.push(`?${params}`);
                    }}
                  >
                    <option value="">Todas as modalidades</option>
                    {Object.entries(sports).map(([key, label]) => (
                      <option value={key} key={key}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </label>
              </form>
            </div>
          </header>
          {error && (
            <p className="form-error" role="alert">
              {error}
              {data &&
                ' Abaixo está a última consulta bem-sucedida; os indicadores não foram atualizados.'}
            </p>
          )}
          {data?.athletes.total === 0 ? (
            <Card title="Acompanhe seu primeiro aluno">
              <p>Cadastre um aluno para começar a analisar treinos.</p>
              <CreateAthlete invite={emailInvitations} />
            </Card>
          ) : data ? (
            <>
              <div className="metrics-grid history-metrics">
                <MetricCard label="Total de alunos">
                  <span data-testid="dashboard-athletes">
                    {data.athletes.total}
                  </span>
                  <p className="muted small">
                    {data.athletes.statuses.active ?? 0} ativos ·{' '}
                    {data.athletes.statuses.pending ?? 0} pendentes ·{' '}
                    {data.athletes.statuses.ended ?? 0} encerrados
                    {data.athletes.withoutRelationship
                      ? ` · ${data.athletes.withoutRelationship} sem vínculo`
                      : ''}
                  </p>
                </MetricCard>
                <MetricCard
                  label="Conectados à Garmin"
                  description="Conexões ativas no acompanhamento"
                >
                  <span data-testid="dashboard-connected">
                    {data.connections.connected}
                  </span>{' '}
                  <small>de {data.connections.eligible}</small>
                  <p className="muted small">
                    {data.connections.simulated > 0 &&
                      `${data.connections.simulated} em simulação`}
                  </p>
                </MetricCard>
                <MetricCard
                  label="Atividades recentes"
                  description={`Últimos ${filters.period} dias`}
                >
                  <span data-testid="dashboard-activities">
                    {data.activities.total}
                  </span>
                  <p className="muted small">
                    {data.activities.synthetic > 0 &&
                      `${data.activities.synthetic} de demonstração`}
                  </p>
                </MetricCard>
              </div>
              <div className="desk-grid">
                <CoachDesk data={data} />
                {reviewQueue}
                <Card
                  title="Atividades recentes"
                  aside={<Link href="/atividades">Ver todas</Link>}
                >
                  {data.activities.items.length ? (
                    <ul className="review-queue">
                      {data.activities.items.map((a) => (
                        <li key={a.id}>
                          <Link href={'/atividades/' + a.id}>
                            <span>
                              <strong>{a.athleteName}</strong>
                              <small>
                                {sports[a.sport]} ·{' '}
                                {new Date(a.startedAt).toLocaleDateString(
                                  'pt-BR',
                                  { timeZone: 'America/Sao_Paulo' },
                                )}
                                {a.isSynthetic ? ' · Teste' : ''}
                              </small>
                            </span>
                            <span>
                              {a.distanceMeters === null
                                ? ''
                                : formatNumber(a.distanceMeters, ' km', 1000)}
                              <small>{duration(a.durationSeconds)}</small>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">Sem registros no período.</p>
                  )}
                </Card>
                <Card
                  title="Treinos por modalidade"
                  aside={<Link href="/analise-esportiva">Ver análises</Link>}
                >
                  {data.volumes.map((v) => (
                    <div className="sport-count" key={v.sport + v.isSynthetic}>
                      <span>
                        {sports[v.sport]}
                        {v.isSynthetic ? ' · Teste' : ''}
                      </span>
                      <strong>{v.total}</strong>
                      <meter
                        aria-label={sports[v.sport]}
                        value={v.total}
                        max={data.activities.total || 1}
                      />
                    </div>
                  ))}
                  {!data.volumes.length && (
                    <p className="muted">Sem registros no período.</p>
                  )}
                </Card>
              </div>
            </>
          ) : (
            <Card title="Dashboard indisponível">
              <p>
                Não foi possível obter um snapshot dos indicadores. Revise os
                filtros ou tente atualizar novamente.
              </p>
            </Card>
          )}
        </main>
      </div>
    </>
  );
}
