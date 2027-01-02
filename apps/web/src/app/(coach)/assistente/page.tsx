import type { ActivityList } from '../../../features/activities/types';
import { requireCoach, serverApi } from '../../../lib/server-auth';
import { Card } from '../../../components/ui';
import Link from 'next/link';
import { ActivityHistory } from '../../../features/activities/activity-history';
import { AthleteComparison } from '../../../features/activities/athlete-comparison';
import { AthleteHistory } from '../../../features/assistant/athlete-history';
import { AthleteSelector } from '../../../features/assistant/athlete-selector';
import { AssistantButton } from '../../../features/assistant/global-assistant';
import { DateInput } from '../../../components/date-input';
import { Investigation } from '../../../features/assistant/investigation';
import { activeAthletes } from '../../../features/athletes/active-athletes';
import { WellnessHistory } from '../../../features/garmin/wellness-history';

const tabs = {
  geral: 'Visão geral',
  treinos: 'Treinos',
  comparar: 'Comparar',
  conversas: 'Conversas',
};

export default async function Assistant({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireCoach();
  const params: Record<string, string> = Object.create(null);
  for (const [key, value] of Object.entries(await searchParams))
    if (typeof value === 'string') params[key] = value;
  const tab = Object.hasOwn(tabs, params.aba) ? params.aba : 'geral';
  const athletes = await activeAthletes();
  let latest: ActivityList['items'][number] | undefined;
  if (
    tab === 'geral' &&
    athletes.length &&
    params.aluno === undefined &&
    !params.dia
  ) {
    const response = await serverApi('/activities?limit=1');
    if (response.ok)
      latest = ((await response.json()) as ActivityList).items[0];
  }
  const athlete =
    athletes.find((a) => a.id === (params.aluno ?? latest?.athleteId)) ??
    (tab === 'geral' && params.aluno === undefined ? athletes[0] : undefined);
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());
  const day =
    params.dia &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.dia) &&
    Number.isFinite(Date.parse(params.dia)) &&
    new Date(params.dia).toISOString().slice(0, 10) === params.dia
      ? params.dia
      : latest && latest.athleteId === athlete?.id
        ? new Intl.DateTimeFormat('sv-SE', {
            timeZone: 'America/Sao_Paulo',
          }).format(new Date(latest.startedAt))
        : today;
  const wellness = tab === 'geral' && params.historico === 'saude';
  const context = {
    aba: tab,
    aluno: athlete?.id ?? '',
    dia: day,
    ...(params.treino && athlete ? { treino: params.treino } : {}),
  };
  const filters = {
    sport: params.sport,
    from: params.from,
    to: params.to,
    page: params.page,
    limit: params.limit,
  };
  const filterKey = JSON.stringify([context.aluno, filters, params.q]);
  return (
    <main className="main-content assistant-home" id="dashboard" tabIndex={-1}>
      <header className="page-header">
        <h1>Assistente IA</h1>
      </header>
      <nav
        className="athlete-sections assistant-tabs"
        aria-label="Seções do assistente"
      >
        {Object.entries(tabs).map(([aba, title]) => (
          <Link
            key={aba}
            scroll={false}
            aria-current={tab === aba ? 'page' : undefined}
            href={'/assistente?' + new URLSearchParams({ ...context, aba })}
          >
            {title}
          </Link>
        ))}
      </nav>
      <div className="assistant-stack" data-assistant-athlete={athlete?.id}>
        {!athletes.length && tab !== 'treinos' ? (
          <Card title="Alunos ativos">
            <p>Os alunos com vínculo ativo aparecerão aqui.</p>
          </Card>
        ) : (
          <>
            <form
              className="athlete-filters assistant-query"
              action="/assistente"
              key={tab + day + context.aluno}
            >
              <AthleteSelector
                athletes={athletes}
                context={{
                  aba: tab,
                  aluno: context.aluno,
                  dia: day,
                  ...(wellness ? { historico: 'saude' } : {}),
                }}
              />
              {wellness && (
                <Link
                  className="button"
                  href={'/assistente?' + new URLSearchParams(context)}
                >
                  Voltar à semana
                </Link>
              )}
              {tab === 'geral' && !wellness && (
                <>
                  <input type="hidden" name="aluno" value={context.aluno} />
                  <label>
                    Data de referência
                    <DateInput
                      name="dia"
                      aria-label="Dia da semana analisada"
                      defaultValue={day}
                      required
                    />
                  </label>
                  <button className="button primary-button" disabled={!athlete}>
                    Atualizar painel
                  </button>
                </>
              )}
              {athlete && tab === 'comparar' && (
                <AssistantButton athleteId={athlete.id}>
                  Conversar sobre {athlete.name}
                </AssistantButton>
              )}
            </form>
            {params.aluno && !athlete ? (
              <p role="alert">Aluno indisponível. Selecione outro aluno.</p>
            ) : tab === 'treinos' ? (
              <ActivityHistory
                key={filterKey}
                context={context}
                params={{
                  ...filters,
                  q: athlete ? undefined : params.q,
                  athleteId: athlete?.id,
                }}
              />
            ) : !athlete ? (
              <Card title={tabs[tab as keyof typeof tabs]}>
                <p>Selecione um aluno para continuar.</p>
              </Card>
            ) : wellness ? (
              <WellnessHistory
                athleteId={athlete.id}
                context={{ ...context, historico: 'saude' }}
                page={Math.max(
                  1,
                  Math.min(10000, Math.floor(Number(params.page) || 1)),
                )}
                limit={
                  [5, 10, 20, 50, 100].includes(Number(params.limit))
                    ? Number(params.limit)
                    : 5
                }
              />
            ) : tab === 'comparar' ? (
              <AthleteComparison
                key={filterKey}
                athleteId={athlete.id}
                context={context}
                filters={filters}
              />
            ) : tab === 'conversas' ? (
              <AthleteHistory
                athleteId={athlete.id}
                page={Math.max(
                  1,
                  Math.min(10000, Math.floor(Number(params.page) || 1)),
                )}
                context={context}
              />
            ) : (
              <Investigation
                athlete={athlete}
                day={day}
                selected={params.treino}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}
