'use client';
import { notifySuccess, notifyError } from '../../components/toast';
import { CreateAthlete } from '../athletes/create-athlete';
import { Select } from '../../components/select';
import { useState } from 'react';
import Link from 'next/link';
import { Users, Activity, ChartNoAxesCombined, Bell } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Card, MetricCard } from '../../components/ui';
import { sports } from '../activities/types';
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
        <main className="main-content" id="dashboard" tabIndex={-1}>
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
              <p className="subtitle">
                Visão geral dos seus atletas e atividades.
              </p>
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
          {reviewQueue}
          {data?.athletes.total === 0 ? (
            <Card title="Acompanhe seu primeiro aluno">
              <p>
                Cadastre o aluno para iniciar o acompanhamento. Depois que ele
                autorizar a Garmin, os novos treinos aparecerão no histórico.
              </p>
              <CreateAthlete invite={emailInvitations} />
            </Card>
          ) : (
            <section className="panel insights-shortcuts">
              <div className="panel-head">
                <h2>Atalhos rápidos</h2>
              </div>
              <div className="quick-actions">
                {[
                  {
                    href: '/alunos',
                    title: 'Seus atletas',
                    detail: 'Consultar alunos',
                    Icon: Users,
                    tone: 'tan',
                  },
                  {
                    href: '/atividades',
                    title: 'Histórico de atividades',
                    detail: 'Ver treinos realizados',
                    Icon: Activity,
                    tone: 'amber',
                  },
                  {
                    href: '/analise-esportiva',
                    title: 'Análise esportiva',
                    detail: 'Investigar resultados',
                    Icon: ChartNoAxesCombined,
                    tone: 'green',
                  },
                  {
                    href: '/monitoramento',
                    title: 'Monitoramento',
                    detail: 'Consultar pendências',
                    Icon: Bell,
                    tone: 'rose',
                  },
                ].map(({ href, title, detail, Icon, tone }) => (
                  <Link key={href} href={href} className={`qa ${tone}`}>
                    <span className="qa-icon">
                      <Icon />
                    </span>
                    <span className="qa-text">
                      <span className="qa-title">{title}</span>
                      <span className="qa-sub">{detail}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
              {data &&
                ' Abaixo está a última consulta bem-sucedida; os indicadores não foram atualizados.'}
            </p>
          )}
          {data?.athletes.total === 0 ? null : data ? (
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
