import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireCoach, serverApi } from '../../../../lib/server-auth';
import { Card } from '../../../../components/ui';
import { AthleteForm } from '../../../../features/athletes/athlete-form';
import { statusLabel, type Athlete } from '../../../../features/athletes/types';
import {
  garminLabels,
  type GarminSnapshot,
} from '../../../../features/garmin/types';
import { GarminPanel } from '../../../../features/garmin/garmin-panel';
import { InvitationPanel } from '../../../../features/invitations/invitation-panel';
import { ActivityTable } from '../../../../features/activities/activity-table';
import type { ActivityList } from '../../../../features/activities/types';
import { AthleteFeedbackHistory } from '../../../../features/feedback/athlete-history';
import { FitImport } from '../../../../features/activities/fit-import';
export default async function Profile({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; feedbackPage?: string }>;
}) {
  const session = await requireCoach();
  const { id } = await params;
  const search = await searchParams;
  const page =
    search.page && /^[1-9]\d{0,3}$/.test(search.page) ? Number(search.page) : 1;
  const historyPage =
    search.feedbackPage && /^[1-9]\d{0,3}$/.test(search.feedbackPage)
      ? Number(search.feedbackPage)
      : 1;
  const [response, garminResponse, invitationsResponse, activitiesResponse] =
    await Promise.all([
      serverApi(`/athletes/${encodeURIComponent(id)}`),
      serverApi(`/athletes/${encodeURIComponent(id)}/garmin`),
      session.mode === 'demo'
        ? serverApi(`/athletes/${encodeURIComponent(id)}/invitations`)
        : Promise.resolve(null),
      serverApi(`/activities?athleteId=${encodeURIComponent(id)}&page=${page}`),
    ]);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('Não foi possível carregar o aluno.');
  const athlete: Athlete = await response.json();
  const garmin: GarminSnapshot | null = garminResponse.ok
    ? await garminResponse.json()
    : null;
  const invitations = invitationsResponse?.ok
    ? (await invitationsResponse.json()).items
    : null;
  const activities: ActivityList | null = activitiesResponse.ok
    ? await activitiesResponse.json()
    : null;
  const active = athlete.relationship?.status === 'active';
  return (
    <main className="main-content simple-profile" id="dashboard" tabIndex={-1}>
      <header className="page-header">
        <div>
          <Link className="small muted" href="/alunos">
            ← Alunos
          </Link>
          <h1>{athlete.name}</h1>
          <p className="subtitle">{athlete.email}</p>
        </div>
      </header>
      <p className="profile-connection small">
        Vínculo: {statusLabel[athlete.relationship?.status ?? 'pending']} ·
        Garmin: {garmin ? garminLabels[garmin.status] : 'Indisponível'}
      </p>
      <section className="work-section" aria-labelledby="athlete-activities">
        <div className="section-heading">
          <h2 id="athlete-activities">Atividades</h2>
        </div>
        {activities ? (
          <>
            <ActivityTable items={activities.items} />
            <nav className="pagination" aria-label="Atividades do aluno">
              {page > 1 && (
                <Link className="button" href={`?page=${page - 1}`}>
                  Anterior
                </Link>
              )}
              <span className="small muted">Página {page}</span>
              {page * activities.limit < activities.total && (
                <Link className="button" href={`?page=${page + 1}`}>
                  Próxima
                </Link>
              )}
            </nav>
          </>
        ) : (
          <p role="status">
            {active
              ? 'Não foi possível carregar as atividades. Tente novamente.'
              : 'Atividades disponíveis após o aceite do acompanhamento.'}
          </p>
        )}
      </section>
      <div className="profile-stack">
        {session.mode === 'demo' && (
          <Card title="Convidar aluno" collapsible>
            {invitations ? (
              <InvitationPanel
                initialItems={invitations}
                athleteId={id}
                status={athlete.relationship?.status ?? 'pending'}
              />
            ) : (
              <p role="status">
                Convites indisponíveis. Recarregue para tentar novamente.
              </p>
            )}
          </Card>
        )}
        <Card title="Conexão Garmin" collapsible>
          {garmin ? (
            <GarminPanel
              athleteId={id}
              relationshipStatus={athlete.relationship?.status ?? 'pending'}
              initial={garmin}
            />
          ) : (
            <p role="status">
              Conexão indisponível. Recarregue para tentar novamente.
            </p>
          )}
        </Card>
        <Card title="Dados do aluno" collapsible>
          <AthleteForm key={athlete.version} athlete={athlete} />
        </Card>
        <Card
          title="Histórico de avaliações"
          collapsible
          defaultOpen={!!search.feedbackPage}
        >
          <AthleteFeedbackHistory athleteId={id} page={historyPage} />
        </Card>
        {session.mode === 'demo' && active && (
          <Card title="Importar FIT de teste" collapsible>
            <FitImport athleteId={id} />
          </Card>
        )}
      </div>
    </main>
  );
}
